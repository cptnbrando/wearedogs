/**
 * appGallery.js
 * The DOGS apps shown in the gallery on the landing's second page (src/components/AppGallery.svelte).
 *
 * Every capture comes from the app's public demo with its sample data. Media lives in public/media/apps/
 * for now; moving it to the data host later only means changing MEDIA_BASE.
 *
 * Each app's slides are its features: the slide picker doubles as the feature list, so a phone shows one
 * feature at a time and a desktop shows them all beside the picture.
 *
 * "etc." is the mixed one: client projects first, then tools built into this website. A slide can carry its
 * own address, button and labels (a client project does), and where it doesn't the app's are used. A slide with
 * `open` is a tool: it opens in place over the page (lib/openDogsPage.js) instead of in a new tab.
 * To add a client project, add a slide beside Rings with its url, demo, demoLabel, status and captureLabel.
 */

const MEDIA_BASE = "/media/apps/";

/**
 * @typedef {{ panel?: string, app?: string }} GalleryTarget A panel ("map", "toolbox") or a toolbox app id
 * @typedef {{
 *   title: string, text: string, image: string, open?: GalleryTarget,
 *   url?: string, demo?: string, demoLabel?: string, status?: string, captureLabel?: string
 * }} GallerySlide
 * @typedef {{
 *   id: string, name: string, tagline: string, summary: string, status: string,
 *   url: string, demo: string, demoLabel: string, video: string, poster: string,
 *   slides: GallerySlide[],
 *   platforms: import("./platforms.js").PlatformId[], logo?: string, urlLabel?: string, captureLabel?: string
 * }} GalleryApp
 *   platforms: what it is built for, shown as badges at the end of its title line.
 *   logo: a square tile for the app's tab; without one the tab reads its name.
 *   urlLabel: what the address link reads when it isn't the url itself. captureLabel: replaces "sample data".
 */

/** @type {GalleryApp[]} */
export const APP_GALLERY = [
  {
    id: "castle",
    name: "Castle",
    logo: `${MEDIA_BASE}castle-logo.svg`,
    tagline: "Your cloud, in your house.",
    summary: "One expandable, modular box for the whole family's files. Your network, your rules.",
    status: "Interactive demo · in development",
    platforms: ["web", "windows", "linux", "apple", "android"],
    url: "https://castle.dogs.red/",
    demo: "https://castle.dogs.red/",
    demoLabel: "Try the demo",
    video: `${MEDIA_BASE}castle.mp4`,
    poster: `${MEDIA_BASE}castle-home.webp`,
    slides: [
      { title: "Storage", text: "A drive like the big clouds, on your own disks. Each person in the house gets their own private space. Encrypted and locked, or shareable. Searchable with AI.", image: `${MEDIA_BASE}castle-storage.webp` },
      { title: "Security", text: "Monitor security cam / dashcam footage, standardize firewall deployments, scan for vulnerabilities with AI.", image: `${MEDIA_BASE}castle-security.webp` },
      { title: "Devices", text: "Automated backups of Windows, iOS, or Android devices, including phone calls, texts, emails, pictures, videos, and more.", image: `${MEDIA_BASE}castle-network.webp` },
      { title: "Automation", text: "Run VMs, containers, and emulators, with automations that drive them. Automate data entry work, or spin up secure, ethereal boxes for dev instantly.", image: `${MEDIA_BASE}castle-home.webp` },
    ],
  },
  {
    id: "wordsmith",
    name: "Wordsmith",
    logo: `${MEDIA_BASE}wordsmith-logo.svg`,
    tagline: "Make it happen.",
    summary: "Project management for the agentic AI world. SCRUM with an MCP server.",
    status: "Available today",
    platforms: ["web", "windows", "linux", "apple", "android"],
    url: "https://wordsmith.dogs.red/",
    demo: "https://wordsmith.dogs.red/",
    demoLabel: "Free to start",
    video: `${MEDIA_BASE}wordsmith.mp4`,
    poster: `${MEDIA_BASE}wordsmith.webp`,
    slides: [
      { title: "Capture", text: "Type a note or say it out loud. Labels and projects keep it findable.", image: `${MEDIA_BASE}wordsmith.webp` },
      { title: "Plan", text: "A scrum board for your user stories and tickets. Think Jira, Azure DevOps, or Notion, without the bloat.", image: `${MEDIA_BASE}wordsmith-board.webp` },
      { title: "Design", text: "Draw how the system fits together: clients, services, databases, and the clouds they run in. Or have an agent draw it.", image: `${MEDIA_BASE}wordsmith-design.webp` },
      { title: "AI", text: "Connect your AIs via MCP. Now Claude has a scrum board, and you can update it together.", image: `${MEDIA_BASE}wordsmith-ai.webp` },
    ],
  },
  {
    id: "money24",
    name: "Money 24",
    logo: `${MEDIA_BASE}money24-logo.webp`,
    tagline: "Make your AI make your money make money.",
    summary: "Hands off algorithmic quant trading across 6 markets, driven by AI.",
    status: "Interactive demo · in development",
    platforms: ["web", "apple", "android"],
    url: "https://money24.dogs.red/",
    demo: "https://money24.dogs.red/",
    demoLabel: "Open the demo",
    video: "",
    poster: `${MEDIA_BASE}money24-markets.webp`,
    slides: [
      { title: "Markets", text: "Trade Stocks, Options, Crypto, FOREX, Futures, and Prediction Markets in one place, with AI.", image: `${MEDIA_BASE}money24-markets.webp` },
      { title: "Customize", text: "Customize trading rules (stop losses, exit ladders, MA or volume requirements, etc.) and integrate with all your AI subscriptions", image: `${MEDIA_BASE}money24-strats.webp` },
      { title: "News", text: "Stories gathered from many outlets, tagged by topic and mood, and matched to the tickers they move.", image: `${MEDIA_BASE}money24-stories.webp` },
      { title: "Plays", text: "Organize trades as Plays, and monitor progress as your AI determines the best contracts, positions, constraints, and makes the trades for you automatically, tuned to strategies that work.", image: `${MEDIA_BASE}money24-plays.webp` },
    ],
  },
  {
    id: "midnight",
    name: "Midnight",
    logo: `${MEDIA_BASE}midnight-logo.svg`,
    tagline: "The dating app for tonight.",
    summary: "Local-first dating and spontaneous anonymous chat for consenting adults.",
    status: "Interactive demo",
    platforms: ["web", "apple", "android"],
    url: "https://midnight.dogs.red/",
    demo: "https://midnight.dogs.red/",
    demoLabel: "Launch the demo",
    video: "",
    poster: `${MEDIA_BASE}midnight-dating.webp`,
    slides: [
      { title: "Dating", text: "See who's awake tonight, and the songs and habits you share. Pass, like, or send a Spark.", image: `${MEDIA_BASE}midnight-dating.webp` },
      { title: "Chat Roulette", text: "Random chats by text, voice, or video. Anonymous until you both choose to reveal.", image: `${MEDIA_BASE}midnight-roulette.webp` },
      { title: "Messages", text: "Matches and kept chats in one place, with voice notes, calls, and a locked album.", image: `${MEDIA_BASE}midnight-messages.webp` },
    ],
  },
  {
    id: "etc",
    name: "etc.",
    tagline: "Client projects and free tools.",
    summary: "",
    status: "Free · built into this site",
    platforms: ["web"],
    url: "/apps",
    urlLabel: "/util",
    demo: "/apps",
    demoLabel: "Open the toolbox",
    video: "",
    poster: `${MEDIA_BASE}etc-rings.webp`,
    captureLabel: "live capture · this site",
    slides: [
      // Client projects first: each one is a slide with its own address
      {
        title: "Rings", text: "A ring designer made for Rings by Blake: pick the metal, inlay, size, and engraving, spin it in 3D, or try it on with your camera.", image: `${MEDIA_BASE}etc-rings.webp`,
        url: "https://rings-demo.dogs.red/", demo: "https://rings-demo.dogs.red/", demoLabel: "Open the demo", status: "Interactive demo · client project", captureLabel: "demo capture · client project",
      },
      { title: "Converter", text: "Turn images, audio, video, documents and data files into the format you need. In browser local conversions, so nothing leaves your device.", image: `${MEDIA_BASE}home-converter.webp`, open: { app: "converter" } },
      { title: "Data Train", text: "Send files and text between your devices: pair with a QR code, or use AirDrop and Quick Share.", image: `${MEDIA_BASE}home-datatrain.webp`, open: { app: "dataflash" } },
      { title: "QR Codes", text: "Resizable QR codes with an optional logo in the middle, ready to copy or download. Direct links embedded, forever. Never get blindsided by a paid QR middleware website again. Use this instead.", image: `${MEDIA_BASE}home-qr.webp`, open: { app: "qrgenerator" } },
    ],
  },
];
