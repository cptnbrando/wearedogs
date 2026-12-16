/**
 * platforms.js
 * The platform badges beside an app's name in the landing's gallery (src/components/PlatformBadges.svelte).
 * Each is a single path on a 24 x 24 grid: `line` ones are drawn as an outline, the rest are filled.
 * An app lists the ids it is built for under `platforms` in src/data/appGallery.js.
 */

/** @typedef {"web" | "windows" | "mac" | "android" | "iphone"} PlatformId */

/** @type {Record<PlatformId, { label: string, path: string, line?: boolean }>} */
export const PLATFORMS = {
  web: {
    label: "Web",
    line: true,
    path: "M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20M2 12h20M12 2c5.4 5.6 5.4 14.4 0 20M12 2c-5.4 5.6-5.4 14.4 0 20",
  },
  windows: { label: "Windows", path: "M2 2h9.4v9.4H2zM12.6 2H22v9.4h-9.4zM2 12.6h9.4V22H2zM12.6 12.6H22V22h-9.4z" },
  mac: {
    label: "Mac",
    path: "M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701",
  },
  android: {
    label: "Android",
    path: "M5.1 4.3l1.5-.9 2.1 3.7a11 11 0 0 1 6.6 0l2.1-3.7 1.5.9-2 3.6A11 11 0 0 1 23 18.5H1A11 11 0 0 1 7.1 7.9zM7.2 12.3a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8zM16.8 12.3a1.4 1.4 0 1 0 0 2.8a1.4 1.4 0 1 0 0-2.8z",
  },
  iphone: { label: "iPhone", line: true, path: "M8.5 1.5h7a2.5 2.5 0 0 1 2.5 2.5v16a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 20V4a2.5 2.5 0 0 1 2.5-2.5zM10.5 5h3" },
};
