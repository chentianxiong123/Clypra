# Local fast build (macOS Intel)

This repo is a clean v1.6.2 baseline with a local build setup tuned for
fast `cargo build` on this machine. Upstream history is intentionally
not included.

## What is prebuilt

- Whisper.cpp: official `b5454` xcframework dylib, vendored locally.
  `whisper-rs-sys 0.15.0` is patched (see `vendor/whisper-rs-sys/build.rs`)
  so it skips cmake/bindgen and links `-framework whisper` from
  `WHISPER_PREBUILT` instead of compiling whisper.cpp from source.
- FFmpeg: system MacPorts 9.0.2 at `/opt/local` via pkg-config, no static
  FFmpeg build.
- ONNX Runtime: `load-dynamic` on Intel macOS, so no prebuilt binary is
  needed at compile time.
- Dev sidecars: `src-tauri/bin/*-apple-darwin` stay as thin `sh` stubs that
  exec `ffmpeg`/`ffprobe` from PATH (`/opt/local/bin`). Static sidecars are
  downloaded only when you explicitly run `npm run ensure:sidecars` for
  release bundling, never during `npm run dev`.

## Where prebuilt files live

- `src-tauri/.cargo/config.toml` sets:
  `WHISPER_PREBUILT=/Users/a1/Clypra/vendor/whisper-prebuilt/whisper.xcframework/macos-arm64_x86_64/whisper.framework`
- `.cargo/config.toml` sets `PKG_CONFIG_PATH=/opt/local/lib/pkgconfig`
- `src-tauri/build.rs` writes the whisper xcframework LC_RPATH into the
  final binary (dependency link args do not propagate).

`vendor/whisper-prebuilt/` is gitignored because it is a 254MB prebuilt
binary. Re-create it if missing:

```bash
mkdir -p /Users/a1/Clypra/vendor/whisper-prebuilt
gh release download b5454 -R ggml-org/whisper.cpp \
  --pattern 'whisper-b5454-xcframework.zip' --dir /tmp/whisper-xcf-dl --clobber
unzip -oq /tmp/whisper-xcf-dl/whisper-b5454-xcframework.zip \
  -d /Users/a1/Clypra/vendor/whisper-prebuilt
mv /Users/a1/Clypra/vendor/whisper-prebuilt/build-apple/whisper.xcframework \
  /Users/a1/Clypra/vendor/whisper-prebuilt/whisper.xcframework
rmdir /Users/a1/Clypra/vendor/whisper-prebuilt/build-apple
```

If the download is slow, prefix the GitHub URL with:
`https://gh-proxy.com/https://github.com/ggml-org/whisper.cpp/releases/...`

## Build

```bash
cd /Users/a1/Clypra
npm install
cd src-tauri
cargo build
```

Measured on this machine (Intel Xeon 4-core, macOS 15.8.1):

- first full `cargo build`: 7m15s
- incremental build after touching one source file: ~23s
- whisper.cpp compile time: 0s (prebuilt dylib is linked directly)
