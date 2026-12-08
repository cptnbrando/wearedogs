// node --test src/components/apps/datatrain/nearbyShare.test.js
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { supportsFileShare, canShareFile, shareNearby, detectPlatform, detectShareLimit } from "./nearbyShare.js";

const realNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");

/** Stands in for the browser's navigator for one test. */
function useNavigator(fake) {
  Object.defineProperty(globalThis, "navigator", { value: fake, configurable: true, writable: true });
}

afterEach(() => {
  if (realNavigator) Object.defineProperty(globalThis, "navigator", realNavigator);
  else delete globalThis.navigator;
});

const CHROME_WINDOWS = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CHROME_ANDROID = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const SAFARI_IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const FIREFOX_LINUX = "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0";

/** An error shaped like the DOMException a browser rejects share() with. */
const named = (name) => Object.assign(new Error(name), { name });

test("the button stays hidden without the Web Share API", () => {
  useNavigator({ userAgent: FIREFOX_LINUX });
  assert.equal(supportsFileShare(), false, "no share, no canShare");
  useNavigator({ userAgent: FIREFOX_LINUX, share: async () => {} });
  assert.equal(supportsFileShare(), false, "share without canShare cannot be checked first");
  useNavigator({ userAgent: FIREFOX_LINUX, canShare: () => true });
  assert.equal(supportsFileShare(), false, "canShare without share cannot send");
});

test("files are offered only when canShare accepts a file", () => {
  const asked = [];
  useNavigator({ share: async () => {}, canShare: (data) => (asked.push(data), true) });
  assert.equal(supportsFileShare(), true);
  assert.equal(asked.length, 1);
  assert.ok(asked[0].files[0] instanceof File, "the check is made with a real File, not by reading the user agent");

  useNavigator({ share: async () => {}, canShare: () => false });
  assert.equal(supportsFileShare(), false, "a browser that shares text but not files");

  useNavigator({ share: async () => {}, canShare: () => { throw new TypeError("bad data"); } });
  assert.equal(supportsFileShare(), false, "a canShare that throws counts as no");
});

test("each file is checked on its own", () => {
  const file = new File(["hello"], "note.txt", { type: "text/plain" });
  let seen = null;
  useNavigator({ canShare: (data) => ((seen = data), true) });
  assert.equal(canShareFile(file), true);
  assert.deepEqual(seen, { files: [file] });

  useNavigator({ canShare: () => false });
  assert.equal(canShareFile(file), false, "a type the share sheet refuses");
  useNavigator({});
  assert.equal(canShareFile(file), false, "no canShare at all");
  useNavigator({ canShare: () => { throw new Error("nope"); } });
  assert.equal(canShareFile(file), false);
});

test("a finished share says shared and hands over exactly what it was given", async () => {
  let given = null;
  useNavigator({ share: async (payload) => { given = payload; } });
  const payload = { files: [new File(["x"], "a.txt")], text: "from Data Train" };
  assert.equal(await shareNearby(payload), "shared");
  assert.equal(given, payload);
});

test("closing the share sheet is quiet: no error, just closed", async () => {
  useNavigator({ share: async () => { throw named("AbortError"); } });
  assert.equal(await shareNearby({ text: "hi" }), "closed");
});

test("other refusals become a plain message", async () => {
  const cases = {
    NotAllowedError: /blocked the share/,
    InvalidStateError: /already open/,
    DataError: /will not share these files/,
    TypeError: /will not share these files/,
  };
  for (const [name, message] of Object.entries(cases)) {
    useNavigator({ share: async () => { throw named(name); } });
    await assert.rejects(shareNearby({ text: "hi" }), message, name);
  }
  useNavigator({ share: async () => { throw named("SomethingNew"); } });
  await assert.rejects(shareNearby({ text: "hi" }), /could not open/);
  useNavigator({ share: async () => { throw undefined; } });
  await assert.rejects(shareNearby({ text: "hi" }), /could not open/, "a rejection with no error at all");
});

test("desktop Chrome's share limits apply only there", () => {
  useNavigator({ userAgent: CHROME_WINDOWS });
  assert.deepEqual(detectShareLimit(), { files: 10, bytes: 50 * 1024 * 1024 });
  useNavigator({ userAgent: CHROME_ANDROID });
  assert.equal(detectShareLimit(), null);
  useNavigator({ userAgent: SAFARI_IPHONE });
  assert.equal(detectShareLimit(), null);
  useNavigator({ userAgent: FIREFOX_LINUX });
  assert.equal(detectShareLimit(), null);
});

test("the copy names the service the device's share sheet carries", () => {
  useNavigator({ userAgent: SAFARI_IPHONE });
  assert.equal(detectPlatform().service, "AirDrop");
  useNavigator({ userAgent: CHROME_ANDROID });
  assert.equal(detectPlatform().service, "Quick Share");
  useNavigator({ userAgent: CHROME_WINDOWS });
  assert.equal(detectPlatform().id, "windows");
  useNavigator({ userAgent: FIREFOX_LINUX });
  assert.equal(detectPlatform().id, "other");
});
