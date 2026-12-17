# The AMR codec

The Catalytic Converter reads and writes AMR, the speech format of old phones'
voice recordings and picture messages. Only Safari can decode AMR by itself, so
the converter carries its own codec: `src/lib/amr/amr.wasm`.

That file is [opencore-amr](https://sourceforge.net/projects/opencore-amr/)
0.1.6 (Apache 2.0, its licence sits beside the `.wasm`), compiled to
WebAssembly. It is the same library ffmpeg and Android use. Nothing in it is
changed. It decodes narrowband (`.amr`, 8 kHz) and wideband (`.awb`, 16 kHz)
and encodes narrowband. opencore-amr has no wideband encoder.

The `.wasm` is committed, so nobody needs a compiler to work on the site. The
page fetches it the first time an AMR file is involved and not before.

## Rebuilding it

Needs Node and clang with the `wasm32` target and `wasm-ld` (the LLVM installer
for Windows has both). No Emscripten, no Python.

```
node scripts/amr/build.mjs
```

It downloads the opencore-amr tarball, checks its SHA-256, compiles the files
the library's own makefiles list, and writes `src/lib/amr/amr.wasm`. Pass
`--src <folder>` to use sources that are already unpacked. `CLANG` picks a
different compiler. The same sources and clang version give the same bytes.

What this folder adds to the library:

- `libc.c`: the five C library functions the codec calls. A bare WebAssembly
  module has no C library.
- `include/`: the two headers those functions are declared in.

Two build settings matter and are explained in `build.mjs`: `-mcpu=mvp` keeps
the module to the first version of WebAssembly, so older phones can run it, and
`-fwrapv` keeps the codec's integer maths the way it was written.

## Checking a build

Compare it with ffmpeg, which can use the same library natively
(`libopencore_amrnb`, `libopencore_amrwb`):

```
ffmpeg -i speech.wav -ar 8000 -ac 1 -c:a libopencore_amrnb -b:a 12.2k ref.amr
ffmpeg -c:a libopencore_amrnb -i ref.amr -f s16le ref.pcm
```

`decodeAmr()` in `src/lib/amr/amrCodec.js` runs in Node. Its samples times
32768 should equal `ref.pcm` exactly, and `encodeAmr()` on the same 8 kHz audio
should give `ref.amr` byte for byte, less the one extra frame ffmpeg adds at
the end. Check a file made with `-dtx 1` as well: it has silence frames, and
loud passages are where a wrong build setting shows up.
