// node --test src/components/apps/datatrain/connectionPath.test.js
import { test } from "node:test";
import assert from "node:assert/strict";
import { pathFromStats, watchPath, nearbyFromStats, nearbyHintShown, PATH_LAN, PATH_DIRECT, PATH_RELAYED } from "./connectionPath.js";

const TYPES = ["host", "srflx", "prflx", "relay"];

/** A stats report as Chrome gives it: the transport names the pair in use. */
function chromeReport(localType, remoteType) {
  return new Map([
    ["T1", { id: "T1", type: "transport", selectedCandidatePairId: "CP2" }],
    ["CP1", { id: "CP1", type: "candidate-pair", localCandidateId: "L0", remoteCandidateId: "R0", state: "failed" }],
    ["CP2", { id: "CP2", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1", state: "succeeded", nominated: true }],
    ["L0", { id: "L0", type: "local-candidate", candidateType: "relay" }],
    ["R0", { id: "R0", type: "remote-candidate", candidateType: "relay" }],
    ["L1", { id: "L1", type: "local-candidate", candidateType: localType }],
    ["R1", { id: "R1", type: "remote-candidate", candidateType: remoteType }],
  ]);
}

/** As Firefox gives it: no transport entry, the pair itself is marked selected. */
function firefoxReport(localType, remoteType) {
  return new Map([
    ["CP1", { id: "CP1", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1", selected: true, state: "succeeded" }],
    ["L1", { id: "L1", type: "local-candidate", candidateType: localType }],
    ["R1", { id: "R1", type: "remote-candidate", candidateType: remoteType }],
  ]);
}

const expected = (local, remote) => {
  if (local === "relay" || remote === "relay") return PATH_RELAYED;
  if (local === "host" && remote === "host") return PATH_LAN;
  return PATH_DIRECT;
};

test("every pair of candidate types gives its path, in Chrome's and Firefox's shape", () => {
  for (const local of TYPES) {
    for (const remote of TYPES) {
      assert.equal(pathFromStats(chromeReport(local, remote)), expected(local, remote), `chrome ${local}/${remote}`);
      assert.equal(pathFromStats(firefoxReport(local, remote)), expected(local, remote), `firefox ${local}/${remote}`);
    }
  }
});

test("a pair that failed is not the one in use", () => {
  // CP1 (relay/relay, failed) comes first in the report; the transport points at CP2.
  assert.equal(pathFromStats(chromeReport("host", "host")), PATH_LAN);
});

test("an older browser's nominated, succeeded pair is used when nothing else names one", () => {
  const report = new Map([
    ["CP1", { id: "CP1", type: "candidate-pair", localCandidateId: "L1", remoteCandidateId: "R1", nominated: true, state: "succeeded" }],
    ["L1", { id: "L1", type: "local-candidate", candidateType: "srflx" }],
    ["R1", { id: "R1", type: "remote-candidate", candidateType: "host" }],
  ]);
  assert.equal(pathFromStats(report), PATH_DIRECT);
});

test("nothing chosen yet, or missing pieces, is unknown", () => {
  assert.equal(pathFromStats(null), "");
  assert.equal(pathFromStats(new Map()), "");
  assert.equal(pathFromStats(new Map([["CP1", { id: "CP1", type: "candidate-pair", state: "in-progress" }]])), "");
  const noRemote = firefoxReport("host", "host");
  noRemote.delete("R1");
  assert.equal(pathFromStats(noRemote), "");
});

test("the watcher reports each change once, follows state changes, and stops", async () => {
  const listeners = {};
  let report = chromeReport("host", "host");
  const connection = {
    getStats: () => Promise.resolve(report),
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  const seen = [];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const stop = watchPath(connection, (path) => seen.push(path));
  await settle();
  listeners.iceconnectionstatechange();
  await settle();
  assert.deepEqual(seen, [PATH_LAN], "the same path is not reported twice");
  report = chromeReport("relay", "srflx"); // an ICE restart moved it
  listeners.connectionstatechange();
  await settle();
  assert.deepEqual(seen, [PATH_LAN, PATH_RELAYED]);
  stop();
  assert.equal(Object.keys(listeners).length, 0);
});

test("a connection without stats, or whose stats fail, is left alone", async () => {
  assert.equal(typeof watchPath(null, () => assert.fail("no call")), "function");
  const seen = [];
  watchPath({ getStats: () => Promise.reject(new Error("closed")) }, (path) => seen.push(path));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(seen, []);
});

/** A relayed connection whose candidates show these public addresses on each side. */
function relayedWith(mine, theirs, field = "address") {
  const report = chromeReport("relay", "srflx");
  mine.forEach((address, i) => report.set(`LP${i}`, { id: `LP${i}`, type: "local-candidate", candidateType: "srflx", [field]: address }));
  theirs.forEach((address, i) => report.set(`RP${i}`, { id: `RP${i}`, type: "remote-candidate", candidateType: i % 2 ? "prflx" : "srflx", [field]: address }));
  return report;
}

test("two devices behind the same public address are nearby", () => {
  assert.equal(nearbyFromStats(relayedWith(["203.0.113.7"], ["198.51.100.2", "203.0.113.7"])), true);
  assert.equal(nearbyFromStats(relayedWith(["203.0.113.7"], ["203.0.113.7"], "ip")), true, "older browsers name it ip");
});

test("different public addresses, private ones only, or none at all are not nearby", () => {
  assert.equal(nearbyFromStats(relayedWith(["203.0.113.7"], ["198.51.100.2"])), false);
  assert.equal(nearbyFromStats(relayedWith([], [])), false);
  assert.equal(nearbyFromStats(null), false);
  // Host candidates on the same private range say nothing: every home uses 192.168.x.x.
  const report = chromeReport("relay", "srflx");
  report.set("LH", { id: "LH", type: "local-candidate", candidateType: "host", address: "192.168.1.5" });
  report.set("RH", { id: "RH", type: "remote-candidate", candidateType: "host", address: "192.168.1.5" });
  assert.equal(nearbyFromStats(report), false);
});

test("the tip shows only when relayed, together, connected and not closed", () => {
  const relayedTogether = { status: "connected", path: PATH_RELAYED, nearby: true };
  assert.equal(nearbyHintShown(relayedTogether, false), true);
  assert.equal(nearbyHintShown(relayedTogether, true), false, "closed stays closed");
  assert.equal(nearbyHintShown({ ...relayedTogether, nearby: false }, false), false, "apart: a shared Wi-Fi is no help");
  assert.equal(nearbyHintShown({ ...relayedTogether, path: PATH_LAN }, false), false, "already local");
  assert.equal(nearbyHintShown({ ...relayedTogether, path: PATH_DIRECT }, false), false, "already direct");
  assert.equal(nearbyHintShown({ ...relayedTogether, status: "waiting" }, false), false, "not connected");
  assert.equal(nearbyHintShown(null, false), false);
});

test("the watcher reports nearby with the path, and again when only nearby changes", async () => {
  const listeners = {};
  let report = relayedWith(["203.0.113.7"], ["198.51.100.2"]);
  const connection = {
    getStats: () => Promise.resolve(report),
    addEventListener: (name, fn) => { listeners[name] = fn; },
    removeEventListener: (name) => { delete listeners[name]; },
  };
  const seen = [];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const stop = watchPath(connection, (path, nearby) => seen.push([path, nearby]));
  await settle();
  report = relayedWith(["203.0.113.7"], ["203.0.113.7"]);
  listeners.iceconnectionstatechange();
  await settle();
  listeners.connectionstatechange();
  await settle();
  assert.deepEqual(seen, [[PATH_RELAYED, false], [PATH_RELAYED, true]]);
  stop();
});
