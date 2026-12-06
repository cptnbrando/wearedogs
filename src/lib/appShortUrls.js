/**
 * One-segment short urls that open an app directly: dogs.red/cc → converter,
 * dogs.red/d → Data Train, dogs.red/captions → Captions, dogs.red/resume → Resume,
 * dogs.red/mp4 → Lyric Video (not /video: the /vid proxy to the data host would take it; not /lv: that is Latvian,
 * and a language's code is read before these).
 *
 * Kept free of imports so both the client router and the build-time share-card
 * plugin (scripts/vite-plugin-share-cards.js) can read the same list.
 */
export const APP_SHORT_URLS = {
  'cc': 'converter',
  'd': 'dataflash',
  'data': 'dataflash',
  'captions': 'captions',
  'mp4': 'lyricvideo',
  'lyricvideo': 'lyricvideo',
  'resume': 'resume',
};
