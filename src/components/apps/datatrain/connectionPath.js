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

/**
 * Reads the path now and again whenever the connection's state changes (an ICE restart
 * can move it), calling onPath with each new answer. Returns a function that stops it.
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
        if (stopped || path === last) return;
        last = path;
        onPath(path);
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
