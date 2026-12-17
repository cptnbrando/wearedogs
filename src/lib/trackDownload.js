/**
 * Which file the music player's download button saves.
 *
 * Other artists' songs are shared as instrumentals only: their download is the
 * instrumental, and a song of theirs without one has no download at all. DOGS
 * songs are ours to give away whole: their download follows the player's
 * VOX / INS switch. A song in VOCALS_ONLY_TRACK_IDS is the owner's exception:
 * its vocal mix downloads and its instrumental never does.
 */

/** The artist whose vocal mixes can be downloaded. */
const VOCAL_DOWNLOAD_ARTIST = "DOGS";
/** Songs whose download is always the vocal mix, whatever the switch says (Viper, whose instrumental is Polyphia's G.O.A.T., and SLOW ft. DOGS). */
const VOCALS_ONLY_TRACK_IDS = ["viper", "slow"];
const LABEL_INSTRUMENTAL = "Download instrumental";
const LABEL_VOCALS = "Download vocal mix";
const LABEL_TRACK = "Download track";

/**
 * @param {{ id?: string, artist?: string, src?: string, instrumental?: string }} track
 * @param {boolean} instrumentalMode - the player's switch is on INS
 * @returns {{ url: string, label: string }} the file to save ("" when nothing may be saved: hide the button) and its tooltip
 */
export function downloadChoice(track, instrumentalMode) {
  if (!track) return { url: "", label: LABEL_TRACK };
  if (VOCALS_ONLY_TRACK_IDS.indexOf(track.id) !== -1) return { url: track.src || "", label: LABEL_VOCALS };
  const ours = track.artist === VOCAL_DOWNLOAD_ARTIST;
  if (ours && !instrumentalMode && track.src) return { url: track.src, label: LABEL_VOCALS };
  if (track.instrumental) return { url: track.instrumental, label: LABEL_INSTRUMENTAL };
  // Someone else's song with no instrumental: their vocal mix is not ours to hand out
  if (!ours) return { url: "", label: LABEL_TRACK };
  return { url: track.src || "", label: LABEL_TRACK };
}
