/**
 * Which way a Data Train connection travels, read from the browser's WebRTC stats:
 * "lan" (both ends on this network), "direct" (straight across the internet) or
 * "relayed" (through a relay server; still end-to-end encrypted). "" while unknown.
 */
export const PATH_LAN = "lan";
export const PATH_DIRECT = "direct";
export const PATH_RELAYED = "relayed";

const RELAY_TYPE = "relay";
const HOST_TYPE = "host";
// Candidates that carry a device's public address: the one a STUN server saw, or the peer.
const PUBLIC_TYPES = ["srflx", "prflx"];
const LOCAL_CANDIDATE = "local-candidate";
const REMOTE_CANDIDATE = "remote-candidate";
const CONNECTED = "connected";
const PATH_EVENTS = ["connectionstatechange", "iceconnectionstatechange"];

/** Every entry of an RTCStatsReport (a Map) or a plain list of stats, as an array. */
function entriesOf(report) {
  const found = [];
  if (!report) return found;
  if (typeof report.forEach === "function") report.forEach((entry) => found.push(entry));
  return found;
}

/** The candidate pair the connection is using now, or null. */
function selectedPair(stats) {
  const byId = {};
  stats.forEach((entry) => { byId[entry.id] = entry; });
  const transport = stats.find((entry) => entry.type === "transport" && entry.selectedCandidatePairId);
  if (transport && byId[transport.selectedCandidatePairId]) return byId[transport.selectedCandidatePairId];
  // Firefox marks the pair itself; older browsers only nominate it.
  return stats.find((entry) => entry.type === "candidate-pair" && entry.selected)
    || stats.find((entry) => entry.type === "candidate-pair" && entry.nominated && entry.state === "succeeded")
    || null;
}

/** The path a stats report shows, or "" when it shows none yet. */
export function pathFromStats(report) {
  const stats = entriesOf(report);
  const pair = selectedPair(stats);
  if (!pair) return "";
  const local = stats.find((entry) => entry.id === pair.localCandidateId);
  const remote = stats.find((entry) => entry.id === pair.remoteCandidateId);
  if (!local || !remote || !local.candidateType || !remote.candidateType) return "";
  if (local.candidateType === RELAY_TYPE || remote.candidateType === RELAY_TYPE) return PATH_RELAYED;
  if (local.candidateType === HOST_TYPE && remote.candidateType === HOST_TYPE) return PATH_LAN;
  return PATH_DIRECT;
}

/** The public addresses one side's candidates show, as keys of an object. */
function publicAddresses(stats, side) {
  const found = {};
  stats.forEach((entry) => {
    if (entry.type !== side || PUBLIC_TYPES.indexOf(entry.candidateType) < 0) return;
    const address = entry.address || entry.ip;
    if (address) found[address] = true;
  });
  return found;
}

/**
 * Whether both devices reach the internet from the same public address, which means they
 * are almost surely on the same network or side by side. Read from this browser's own
 * WebRTC stats: nothing is sent anywhere or kept.
 */
export function nearbyFromStats(report) {
  const stats = entriesOf(report);
  const mine = publicAddresses(stats, LOCAL_CANDIDATE);
  const theirs = publicAddresses(stats, REMOTE_CANDIDATE);
  return Object.keys(mine).some((address) => theirs[address] === true);
}

/**
 * Whether Air Train shows its shared Wi-Fi tip: connected through a relay while both devices
 * share a public address, and the tip not closed. One check, so the rule lives here and not
 * in the markup.
 */
export function nearbyHintShown(state, closed) {
  if (closed || !state || state.status !== CONNECTED) return false;
  return state.path === PATH_RELAYED && state.nearby === true;
}

/**
 * Reads the path now and again whenever the connection's state changes (an ICE restart
 * can move it), calling onPath(path, nearby) with each new answer. nearby says both
 * devices share a public address (nearbyFromStats). Returns a function that stops it.
 */
export function watchPath(peerConnection, onPath) {
  if (!peerConnection || typeof peerConnection.getStats !== "function") return () => {};
  let last = "";
  let stopped = false;
  const read = () => {
    if (stopped) return;
    Promise.resolve()
      .then(() => peerConnection.getStats())
      .then((report) => {
        const path = pathFromStats(report);
        const nearby = nearbyFromStats(report);
        const seen = path + "|" + nearby;
        if (stopped || seen === last) return;
        last = seen;
        onPath(path, nearby);
      })
      .catch(() => {});
  };
  const canListen = typeof peerConnection.addEventListener === "function";
  if (canListen) PATH_EVENTS.forEach((name) => peerConnection.addEventListener(name, read));
  read();
  return () => {
    stopped = true;
    if (canListen) PATH_EVENTS.forEach((name) => peerConnection.removeEventListener(name, read));
  };
}
