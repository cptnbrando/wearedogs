/**
 * owner-key.js
 * Makes the owner's key, on the owner's own computer. This is the only way a
 * key comes to exist: the site has no set-up page, no password and no PIN.
 *
 *   node scripts/owner-key.js
 *
 * It writes .owner/dogs-admin-key.json (git never sees that folder) and
 * prints the command that registers the key's public half with the API
 * Worker's database, in place of whichever key was there. Run that command
 * yourself: it uses your own Cloudflare login, which is what makes you the
 * only one who can register a key.
 *
 * The key file holds the private half of a P-521 key pair, the strongest a
 * browser and the Worker both sign with. The file is the whole secret: there
 * is nothing to remember, and nothing else opens the owner's part of the
 * site. Whoever holds a copy of it is the owner, so keep it where only you
 * can reach it (your own computer's drive, a USB stick in a drawer), never in
 * a chat, an email or a shared folder. To sign in, hand the file to the page
 * under Settings > Owner; the page uses it once and keeps no copy.
 *
 * Lost or leaked: run this again and register the new key. The old file
 * stops working that moment, and every browser is signed out.
 *
 * The file is small. Its strength is the key inside it, which cannot be
 * guessed, not its length.
 */
import fs from "node:fs";
import path from "node:path";
import { webcrypto } from "node:crypto";

const OUT_DIR = ".owner";
const OUT_FILE = "dogs-admin-key.json";
const FILE_KIND = "dogs-admin-key";
/** Version 1 was locked with a PIN; src/lib/adminKey.js reads this one only. */
const FILE_VERSION = 2;
/** The same curve workers/api/src/lib/admin.js verifies with. */
const KEY_ALGORITHM = { name: "ECDSA", namedCurve: "P-521" };

const { subtle } = webcrypto;
const base64 = (bytes) => Buffer.from(bytes).toString("base64");

const outPath = path.join(OUT_DIR, OUT_FILE);
if (fs.existsSync(outPath)) {
  console.error(`${outPath} already exists. Move it away first: this never overwrites a key.`);
  process.exit(1);
}

const pair = await subtle.generateKey(KEY_ALGORITHM, true, ["sign", "verify"]);
const record = {
  kind: FILE_KIND,
  v: FILE_VERSION,
  privateKey: base64(await subtle.exportKey("pkcs8", pair.privateKey)),
  publicKey: base64(await subtle.exportKey("spki", pair.publicKey)),
};

fs.mkdirSync(OUT_DIR, { recursive: true });
// Only this computer's signed-in user may read the file, where the system honours it
fs.writeFileSync(outPath, JSON.stringify(record, null, 2) + "\n", { flag: "wx", mode: 0o600 });
console.log(`Key file written: ${path.resolve(outPath)}`);
console.log("Register its public half (the key registered before it stops working):");
console.log(
  `npx wrangler d1 execute sql --remote -c workers/api/wrangler.jsonc --command "INSERT INTO admin_keys (id, public_key, created_at) VALUES (1, '${record.publicKey}', ${Date.now()}) ON CONFLICT(id) DO UPDATE SET public_key = excluded.public_key, created_at = excluded.created_at"`,
);
