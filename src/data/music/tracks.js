/**
 * The music player's track library. Non-public tracks live in the server's
 * lockup folder and stay hidden until the calculator passcode unlocks them
 * (MusicPanel filters on `public` via musicLock).
 *
 * `hidden: true` tracks belong to another app (e.g. a blog post's soundtrack).
 * They are never listed, shuffled or stepped onto; they only reach the player
 * when that app hands one over (src/lib/hiddenTracks.js). Once there, the
 * player shows, controls and visualizes them like any other. `from` is the
 * page the track lives on.
 */
export const fullLibrary = [
  {
    id: "hollywood",
    title: "HOLLYWOOD",
    artist: "YG",
    album: "THE GENTLEMEN'S CLUB",
    cover: "https://data.wearedogs.net/img/covers/2026/yg.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/yg.jpg",
    src: "https://data.wearedogs.net/music/lockup/hollywood.mp3",
    instrumental: "https://data.wearedogs.net/music/lockup/hollywood-free.mp3",
    dateAdded: "2026-06-24T03:00:00-05:00",
    year: 2026,
    genre: "Hip-Hop",
    attrib: "https://the-gentlemens-club.com/",
    public: false
  },
  {
    id: "chicago",
    title: "Chicago",
    artist: "Michael Jackson",
    album: "Xscape",
    cover: "https://data.wearedogs.net/img/covers/2026/mj.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/mj.jpg",
    src: "https://data.wearedogs.net/music/lockup/chicago.mp3",
    instrumental: "https://data.wearedogs.net/music/lockup/chicago-free.mp3",
    dateAdded: "2026-06-24T03:00:00-05:00",
    year: 2014,
    genre: "Pop",
    public: false
  },
  {
    id: "dangerous",
    title: "Dangerous",
    artist: "Michael Jackson",
    album: "Dangerous",
    cover: "https://data.wearedogs.net/img/covers/2026/dangerous.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/dangerous.png",
    src: "https://data.wearedogs.net/music/2026/dangerous.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/dangerous-free.mp3",
    dateAdded: "2026-10-16T12:00:00-05:00",
    year: 1991,
    genre: "Pop",
    public: true
  },
  {
    id: "rain",
    title: "Pourin Rain (ft. Skratch Bastid)",
    artist: "Zeds Dead",
    album:
      "Return to the Return (of the Spectrum of Intergalactic Happiness)",
    cover: "https://data.wearedogs.net/img/covers/2026/zd.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/zd.jpg",
    src: "https://data.wearedogs.net/music/2026/Pourin.mp3",
    instrumental: "",
    dateAdded: "2026-07-07T018:12:00-05:00",
    year: 2026,
    genre: "Electronic",
    attrib: "https://shop.zedsdead.net/",
    public: true
  },
  {
    id: "denchai",
    title: "Den Chai",
    artist: "The Buddha-Bar Lounge",
    album: "Den Chai",
    cover: "https://data.wearedogs.net/img/covers/2026/buddha.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/buddha.png",
    src: "",
    instrumental: "https://data.wearedogs.net/music/2026/DENCHAI.mp3",
    dateAdded: "2026-07-07T22:34:00-05:00",
    year: 2008,
    genre: "Lounge",
    attrib:
      "https://open.spotify.com/artist/0du3MpnxBOpQEie1IV3u9v?si=2UO722ntTE--Ck_Ji7Go7Q",
    public: true
  },
  {
    id: "rainbow",
    title: "Rainbow in the Dark",
    artist: "Das Racist",
    album: "Shut Up, Dude",
    cover: "https://data.wearedogs.net/img/covers/2026/rainbow.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/rainbow.png",
    src: "https://data.wearedogs.net/music/lockup/rainbow.mp3",
    instrumental: "https://data.wearedogs.net/music/lockup/rainbow-free.mp3",
    dateAdded: "2026-07-08T16:35:00-05:00",
    year: 2010,
    genre: "Hip-Hop",
    attrib: "https://dasracist.bandcamp.com/album/shut-up-dude",
    public: false
  },
  {
    id: "hipsong",
    title: "Hip Song",
    artist: "Toby Fox / Trevor Alan Gomes",
    album: "Deltarune",
    cover: "https://data.wearedogs.net/img/covers/2026/deltarune.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/deltarune.png",
    src: "https://data.wearedogs.net/music/2026/shop.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/shop-free.mp3",
    dateAdded: "2026-07-09T01:22:00-05:00",
    year: 2021,
    genre: "Video Game",
    attrib: "https://deltarune.com/",
    public: true
  },
  {
    id: "sleepless",
    title: "Sleepless",
    artist: "deadmau5",
    album: "> album title goes here <",
    cover: "https://data.wearedogs.net/img/covers/2026/sleepless.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/sleepless.png",
    src: "",
    instrumental: "https://data.wearedogs.net/music/lockup/sleepless.mp3",
    dateAdded: "2026-07-12T04:22:00-05:00",
    year: 2026,
    genre: "Electronic",
    attrib: "https://deadmau5.com/",
    public: false
  },
  {
    id: "skitzo",
    title: "Skitzo (ft. Young Thug)",
    artist: "Travis Scott",
    album: "UTOPIA",
    cover: "https://data.wearedogs.net/img/covers/2026/utopia.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/utopia.png",
    src: "https://data.wearedogs.net/music/lockup/skitzo.mp3",
    instrumental: "https://data.wearedogs.net/music/lockup/skitzo-free.mp3",
    dateAdded: "2026-07-16T01:56:00-05:00",
    year: 2023,
    genre: "Hip-Hop",
    attrib: "https://shop.travisscott.com/",
    public: false
  },
  {
    id: "arigato",
    title: "ARIGATO",
    artist: "Nxnja",
    album: "ARIGATO",
    cover: "https://data.wearedogs.net/img/covers/2026/arigato.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/arigato.png",
    src: "",
    instrumental: "https://data.wearedogs.net/music/lockup/arigato.mp3",
    dateAdded: "2026-07-23T00:39:56-05:00",
    year: 2026,
    genre: "Hip-Hop",
    attrib: "https://nxnjaa.beatstars.com/",
    public: false
  },
  {
    id: "exile",
    title: "What's Beneath the Chicken Coop",
    artist: "Trevor Sensor",
    album: "On Account of Exile, Vol. 2",
    cover: "https://data.wearedogs.net/img/covers/2026/exile.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/exile.png",
    src: "https://data.wearedogs.net/music/2026/exile.mp3",
    instrumental: "",
    dateAdded: "2026-07-23T00:52:43-05:00",
    year: 2021,
    genre: "Indie Rock",
    attrib: "https://trevorsensorofficial.com/",
    public: true
  },
  {
    id: "dolly",
    title: "dolly",
    artist: "DOGS",
    album: "DOGS RUN THE WORLD",
    cover: "https://wearedogs.net/dogs.webp",
    altCover: "",
    src: "https://data.wearedogs.net/music/2026/dolly-vox.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/dolly-ins2.mp3",
    dateAdded: "2026-08-31T18:30:43-05:00",
    year: 2026,
    genre: "Hip-Hop",
    public: true
  },
  {
    id: "slow",
    title: "SLOW FT. DOGS",
    artist: "Sweet Boy Sonnet",
    album: "Where do I put my love?",
    cover: "https://data.wearedogs.net/img/covers/2026/slow.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/slow.png",
    src: "https://data.wearedogs.net/music/2026/SLOW-FT-DOGS.mp3",
    instrumental: "",
    dateAdded: "2026-07-20T02:49:34-05:00",
    year: 2026,
    genre: "Electronic",
    attrib: "https://sweetboysonnet.com/",
    public: true
  },
  {
    id: "howmuchweed",
    title: "How Much Is Weed?",
    artist: "Dominic Fike",
    album: "Sunburn",
    cover: "https://data.wearedogs.net/img/covers/2026/sunburn.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/sunburn.png",
    src: "https://data.wearedogs.net/music/lockup/howmuchweed.mp3",
    instrumental: "https://data.wearedogs.net/music/lockup/howmuchweed-free.mp3",
    dateAdded: "2026-08-31T17:42:43-05:00",
    year: 2026,
    genre: "Pop",
    attrib:"https://dominicfike.com/",
    public: false
  },
  // Over Polyphia's G.O.A.T.: `attrib` credits the band behind the music
  {
    id: "viper",
    title: "Viper",
    artist: "DOGS",
    album: "DOGS RUN THE WORLD",
    cover: "https://data.wearedogs.net/img/covers/2026/viper.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/viper.jpg",
    src: "https://data.wearedogs.net/music/2026/viper.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/viper-ins.mp3",
    dateAdded: "2026-09-15T01:26:33-05:00",
    year: 2026,
    genre: "Hip-Hop",
    attrib: "https://polyphia.com/",
    public: true
  },
  {
    id: "batarang",
    title: "batarang",
    artist: "DOGS",
    album: "DOGS RUN THE WORLD",
    cover: "https://wearedogs.net/dogs.webp",
    altCover: "",
    src: "",
    instrumental: "https://data.wearedogs.net/music/2026/batarang2.mp3",
    dateAdded: "2026-09-29T00:30:00-05:00",
    year: 2026,
    genre: "Hip-Hop",
    public: true
  },
  {
    id: "gta6",
    title: "gta6 freestyle",
    artist: "DOGS",
    album: "DOGS RUN THE WORLD",
    cover: "https://data.wearedogs.net/img/covers/2026/gta6.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/gta6.png",
    src: "https://data.wearedogs.net/music/2026/gta6.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/gta6-ins.mp3",
    dateAdded: "2026-11-25T04:30:00-06:00",
    year: 2026,
    genre: "Hip-Hop",
    attrib: "https://www.maryjblige.com/",
    public: true
  },
  // Also in the catalog on the data host, which is where it is kept up to date:
  // the catalog's entry replaces this one in the player. It is listed here so
  // /music/demons has a share card (the build cannot read the catalog: the
  // data host turns the build machine away).
  {
    id: "demons",
    title: "demons",
    artist: "DOGS",
    album: "DOGS RUN THE WORLD",
    cover: "https://data.wearedogs.net/img/covers/2026/demons.webp",
    altCover: "https://data.wearedogs.net/img/covers/2026/demons.jpg",
    src: "https://data.wearedogs.net/music/2026/demons.mp3",
    instrumental: "https://data.wearedogs.net/music/2026/demons-ins.mp3",
    dateAdded: "2026-11-25T06:03:09-06:00",
    year: 2026,
    genre: "Hip-Hop",
    attrib: "https://glassbeams.bandcamp.com/",
    public: true
  },
  {
    id: "toyota-jazz",
    title: "Toyota Jazz",
    artist: "DOG BLOG",
    album: "Toyota",
    cover: "/img/blog/toyota-cityscape.svg",
    altCover: "",
    src: "https://data.wearedogs.net/music/2026/jazz.mp3",
    instrumental: "",
    dateAdded: "2026-09-18T03:27:57-05:00",
    year: 2026,
    genre: "Jazz",
    public: true,
    hidden: true,
    from: "/apps/blog/080726-toyota",
  },
];

/** Ids that tracks used to have. A /music/<old id> link still opens the song. */
export const RENAMED_TRACK_IDS = { "gta6-freestyle": "gta6", goat: "viper" };

/**
 * @param {string | null} id - a track id from a link
 * @returns {string | null} the id that track has today
 */
export function currentTrackId(id) {
  return (id && RENAMED_TRACK_IDS[id]) || id;
}

/**
 * The library the player runs on: lockup tracks only once unlocked.
 * @param {boolean} unlocked - musicLock.unlocked
 */
export function playerLibrary(unlocked) {
  return unlocked ? fullLibrary : fullLibrary.filter((t) => t.public !== false);
}
