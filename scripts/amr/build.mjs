/**
 * Builds src/lib/amr/amr.wasm, the AMR codec the Catalytic Converter uses,
 * from the opencore-amr sources. See README.md beside this file.
 *
 *   node scripts/amr/build.mjs                  downloads the sources
 *   node scripts/amr/build.mjs --src <folder>   uses an unpacked copy
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const VERSION = "0.1.6";
const TARBALL_URL = `https://downloads.sourceforge.net/project/opencore-amr/opencore-amr/opencore-amr-${VERSION}.tar.gz`;
const TARBALL_SHA256 = "483eb4061088e2b34b358e47540b5d495a96cd468e361050fae615b1809dc4a1";
const TAR_BLOCK = 512;

const CLANG = process.env.CLANG || "clang";
// "mvp" is WebAssembly as first shipped (Chrome 57, Safari 11, Firefox 52).
// Newer clang turns on later additions by default, which older phones reject.
// -fwrapv: the codec's fixed-point maths counts on integers wrapping around.
// Without it clang assumes they never overflow, and loud passages come out
// different from every other build of this codec.
const TARGET_FLAGS = ["--target=wasm32-unknown-unknown", "-mcpu=mvp", "-O2", "-flto", "-fwrapv"];
// The codec keeps large work arrays on the stack; clang's default is 64 KB.
const STACK_BYTES = 256 * 1024;
const EXPORTS = [
  "malloc",
  "Decoder_Interface_init",
  "Decoder_Interface_Decode",
  "Encoder_Interface_init",
  "Encoder_Interface_Encode",
  "D_IF_init",
  "D_IF_decode",
];

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(HERE, "../../src/lib/amr");
const WORK_DIR = path.join(os.tmpdir(), "wearedogs-amr-build");
const AMR_BASE = "opencore/codecs_v2/audio/gsm_amr";

// The two libraries, as their own Makefile.am files describe them: which
// folder each $(X_SRC_DIR) is, and where their headers are.
const LIBRARIES = [
  {
    name: "amrnb",
    sourceDirs: { DEC: `${AMR_BASE}/amr_nb/dec/src`, ENC: `${AMR_BASE}/amr_nb/enc/src`, COMMON: `${AMR_BASE}/amr_nb/common/src` },
    includes: [
      "oscl",
      `${AMR_BASE}/amr_nb/dec/src`,
      `${AMR_BASE}/amr_nb/common/include`,
      `${AMR_BASE}/amr_nb/dec/include`,
      `${AMR_BASE}/common/dec/include`,
      `${AMR_BASE}/amr_nb/enc/src`,
    ],
  },
  {
    name: "amrwb",
    sourceDirs: { DEC: `${AMR_BASE}/amr_wb/dec/src` },
    includes: ["oscl", `${AMR_BASE}/amr_wb/dec/src`, `${AMR_BASE}/amr_wb/dec/include`, `${AMR_BASE}/common/dec/include`],
  },
];

const slashes = (p) => p.split(path.sep).join("/");

/** Runs clang with its arguments in a response file: 160 paths are too long for a Windows command line. */
function clang(args, cwd) {
  const responseFile = path.join(cwd, "clang-args.rsp");
  fs.writeFileSync(responseFile, args.map((a) => `"${slashes(a)}"`).join("\n"));
  execFileSync(CLANG, [`@${slashes(responseFile)}`], { cwd, stdio: "inherit" });
}

/** Unpacks a .tar (ustar or GNU) into destDir. Only plain files are written. */
function untar(tar, destDir) {
  const root = path.resolve(destDir) + path.sep;
  let longName = "";
  for (let pos = 0; pos + TAR_BLOCK <= tar.length; ) {
    const header = tar.subarray(pos, pos + TAR_BLOCK);
    if (header.every((byte) => byte === 0)) break;
    const field = (start, length) => header.toString("latin1", start, start + length).replace(/\0[\s\S]*$/, "");
    const size = parseInt(field(124, 12).trim() || "0", 8);
    const type = field(156, 1);
    const body = tar.subarray(pos + TAR_BLOCK, pos + TAR_BLOCK + size);
    pos += TAR_BLOCK + Math.ceil(size / TAR_BLOCK) * TAR_BLOCK;

    if (type === "L") {
      longName = body.toString("latin1").replace(/\0[\s\S]*$/, ""); // GNU: the next entry's real name
      continue;
    }
    const prefix = field(257, 6) === "ustar" ? field(345, 155) : "";
    const name = longName || (prefix ? `${prefix}/${field(0, 100)}` : field(0, 100));
    longName = "";
    if (type !== "0" && type !== "") continue; // folders are made as needed; links are not wanted

    const target = path.resolve(destDir, name);
    if (!target.startsWith(root)) throw new Error(`Refusing to unpack outside the folder: ${name}`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body);
  }
}

/** The unpacked sources: --src if given, otherwise downloaded and checked against the known hash. */
async function findSources() {
  const flag = process.argv.indexOf("--src");
  if (flag !== -1) return path.resolve(process.argv[flag + 1]);

  const dir = path.join(WORK_DIR, `opencore-amr-${VERSION}`);
  if (fs.existsSync(path.join(dir, "amrnb", "wrapper.cpp"))) return dir;

  console.log(`Downloading opencore-amr ${VERSION}`);
  const response = await fetch(TARBALL_URL);
  if (!response.ok) throw new Error(`Download failed: HTTP ${response.status}`);
  const tarball = Buffer.from(await response.arrayBuffer());
  const hash = createHash("sha256").update(tarball).digest("hex");
  if (hash !== TARBALL_SHA256) throw new Error(`The download is not opencore-amr ${VERSION}: sha256 ${hash}`);
  untar(gunzipSync(tarball), WORK_DIR);
  return dir;
}

/** Every source file a library's Makefile.am lists (its commented-out exclusions skipped). */
function listSources(srcDir, library) {
  const makefile = fs.readFileSync(path.join(srcDir, library.name, "Makefile.am"), "utf8");
  const sources = [path.join(srcDir, library.name, "wrapper.cpp")];
  for (const line of makefile.split("\n")) {
    const match = line.startsWith("#") ? null : line.match(/\$\((\w+)_SRC_DIR\)\/([\w.]+\.cpp)/);
    if (match) sources.push(path.join(srcDir, library.sourceDirs[match[1]], match[2]));
  }
  return sources;
}

const srcDir = await findSources();
const objects = [];

for (const library of LIBRARIES) {
  const objDir = path.join(WORK_DIR, "obj", library.name);
  fs.rmSync(objDir, { recursive: true, force: true });
  fs.mkdirSync(objDir, { recursive: true });
  const sources = listSources(srcDir, library);
  console.log(`Compiling ${library.name}: ${sources.length} files`);
  clang(
    [
      ...TARGET_FLAGS,
      "-ffreestanding",
      "-xc", // upstream's "compile as C" mode; the .cpp files hold plain C
      "-std=c99",
      "-w", // not our code: its warnings are upstream's to fix
      "-isystem",
      path.join(HERE, "include"),
      ...[library.name, ...library.includes].map((dir) => `-I${path.join(srcDir, dir)}`),
      "-c",
      ...sources,
    ],
    objDir,
  );
  objects.push(...sources.map((source) => path.join(objDir, `${path.basename(source, ".cpp")}.o`)));
}

const libcObject = path.join(WORK_DIR, "obj", "libc.o");
clang([...TARGET_FLAGS, "-ffreestanding", "-std=c99", "-Wall", "-Wextra", "-Werror", "-c", path.join(HERE, "libc.c"), "-o", libcObject], WORK_DIR);

fs.mkdirSync(OUT_DIR, { recursive: true });
const wasmFile = path.join(OUT_DIR, "amr.wasm");
console.log("Linking");
clang(
  [
    ...TARGET_FLAGS,
    "-nostdlib",
    "-Wl,--no-entry",
    "-Wl,--stack-first", // a stack overflow then traps instead of overwriting the codec's tables
    `-Wl,-z,stack-size=${STACK_BYTES}`,
    "-Wl,--strip-all",
    ...EXPORTS.map((name) => `-Wl,--export=${name}`),
    "-o",
    wasmFile,
    ...objects,
    libcObject,
  ],
  WORK_DIR,
);

// Apache 2.0 asks that its licence travels with the compiled code
fs.copyFileSync(path.join(srcDir, "LICENSE"), path.join(OUT_DIR, "OPENCORE-AMR-LICENSE.txt"));

const wasm = fs.readFileSync(wasmFile);
const { instance } = await WebAssembly.instantiate(wasm, {});
const missing = EXPORTS.filter((name) => typeof instance.exports[name] !== "function");
if (missing.length) throw new Error(`amr.wasm is missing: ${missing.join(", ")}`);
console.log(`Wrote ${slashes(path.relative(process.cwd(), wasmFile))}: ${wasm.length} bytes`);
