# Clypra 本地编译记录（2026-11-07 ~ 11-13）

> 本机：macOS 15.8.1 Intel Xeon x86_64，MacPorts FFmpeg 9.0.2（/opt/local）
> 仓库：AIEraDev/Clypra，clone 到 /Users/a1/Clypra（浅层 `--depth=1`，初始 HEAD = b826585）

## 〇、用户的目的与习惯（决策依据）

- **最终目的**：编译通过只是第一步，后续要**大改 UI（像素级复刻 CapCut 风格）** + **自建素材库后端**，需要可持续开发的环境
- **编译铁律**：whisper 绝不源码编译（用预编译 xcframework，照旧会话已验证做法）；dev 编译快、release 运行快（LTO/opt3）；不在乎体积
- **FFmpeg**：走系统 MacPorts（pkg-config），不 static 编译
- **协作**：零容忍自作主张乱动；动手前先对齐、说人话；改动落文档；清理要彻底验证零残留；外部操作（issue 等）先问
- 详见同目录《Clypra项目交接文档.md》第 1.1~1.3 节

---

## 一、时间线（做了什么、为什么）

### 2026-11-07 会话 1
1. **Clone**：`git clone --depth=1 https://github.com/AIEraDev/Clypra.git` → `/Users/a1/Clypra`
2. **npm install**：81s，445 包（esbuild 等 postinstall 曾有警告，但二进制实际装上了）
3. **目标**：让 `cargo build` 编译通过且快。用户强制要求：
   - whisper **绝不源码编译**（cmake 编 whisper.cpp 要几十分钟）→ 用**预编译 xcframework**
   - FFmpeg 用系统库（MacPorts），不 static 编译
   - 编译快（dev）+ 运行快（release opt-level=3 / LTO）
4. **whisper 预编译方案**（核心工作）：
   - 下载 whisper.cpp b5454 xcframework（65.8MB，经 gh-proxy.com 代理）
   - fork `whisper-rs-sys 0.15.0` → `/Users/a1/Clypra/vendor/whisper-rs-sys`
   - 在 fork 的 `build.rs` 插 `WHISPER_PREBUILT` 分支：跳过 cmake/bindgen，直接连
     xcframework 里的 whisper.framework（动态库）
   - `Cargo.toml` 加 `[patch.crates-io] whisper-rs-sys = { path = "../vendor/whisper-rs-sys" }`
   - 踩过的坑（均已修复）：
     a. whisper-rs 0.16 需要 `DEP_WHISPER_WHISPER_CPP_VERSION` → 预编译分支补发
        `cargo:WHISPER_CPP_VERSION=b5454`
     b. framework 是 **dylib 不是 .a** → 改用 `-F <dir> -framework whisper`
     c. 运行时 `@rpath/whisper.framework` 找不到 → `cargo:rustc-link-arg=-Wl,-rpath,<dir>`
5. **FFmpeg**：移除 `FFMPEG_DIR`/static feature，改 `PKG_CONFIG_PATH=/opt/local/lib/pkgconfig`
6. **构建 profile**：`[profile.dev]` debug=1+incremental；`[profile.release]` opt-level=3+lto="fat"
7. **结果**：`cargo build` 通过（增量约 1m30s~1m50s），whisper.cpp **零源码编译**
8. **发现上游 bug**：master b826585 的前端 `MediaAnimationSection.tsx` 引用了
   仓库里不存在的 `CategoryGrid.tsx` → `vite build` 必失败 → 白屏。
   证据：git ls-tree / GitHub API / 全仓 grep 三处确认缺失，且 master 唯一分支、
   tag 1.4.5 无此 feature。**已提 issue：https://github.com/AIEraDev/Clypra/issues/545**

### 2026-11-13 会话 2
1. 用户问"项目出来了没"——查证：**上游已修复**（补上 CategoryGrid.tsx），最新稳定版 v1.6.2
2. merge 上游 master（恰好 = v1.6.2，c90ac7c），重新套回本地编译配置
3. `cargo build` 通过 v1.6.2（1m50s），whisper 预编译依然生效
4. **遗留问题**：v1.6.2 二进制缺 whisper framework 的运行时 rpath
   （依赖 crate 的 `cargo:rustc-link-arg` 不会传播到最终二进制），
   正确修法：在 `src-tauri/build.rs` 的 macOS 段加一行
   `println!("cargo:rustc-link-arg=-Wl,-rpath,/Users/a1/Clypra/vendor/whisper-prebuilt/whisper.xcframework/macos-arm64_x86_64");`
   —— 未做完，本次会话已清理收工

---

## 二、全部代码改动 diff

```diff
diff --git a/.cargo/config.toml b/.cargo/config.toml
index a432b3f..31014f2 100644
--- a/.cargo/config.toml
+++ b/.cargo/config.toml
@@ -4,5 +4,5 @@
 [env]
 CMAKE_OSX_DEPLOYMENT_TARGET = "11.0"
 MACOSX_DEPLOYMENT_TARGET = "11.0"
-FFMPEG_DIR = { value = "src-tauri/ffmpeg-static", relative = true }
-PKG_CONFIG_PATH = { value = "src-tauri/ffmpeg-static/lib/pkgconfig", relative = true }
+# Use system FFmpeg (MacPorts /opt/local) via pkg-config
+PKG_CONFIG_PATH = "/opt/local/lib/pkgconfig"
diff --git a/src-tauri/.cargo/config.toml b/src-tauri/.cargo/config.toml
index 6e4b1fe..c35f0d0 100644
--- a/src-tauri/.cargo/config.toml
+++ b/src-tauri/.cargo/config.toml
@@ -1,14 +1,4 @@
-# Cargo build configuration
-# Sets macOS deployment target env vars that cargo build scripts and cmake
-# subprocesses inherit. This is the reliable way to ensure whisper-rs-sys
-# (which builds ggml via cmake) compiles with std::filesystem support.
-
 [env]
-# Applied on all platforms — cmake ignores these on non-Apple targets
 CMAKE_OSX_DEPLOYMENT_TARGET = "11.0"
 MACOSX_DEPLOYMENT_TARGET = "11.0"
-# Automatically configure FFMPEG_DIR for local builds using bundled static FFmpeg libraries.
-# Environment variables set in the shell will override this default if specified.
-FFMPEG_DIR = { value = "ffmpeg-static", relative = true }
-PKG_CONFIG_PATH = { value = "ffmpeg-static/lib/pkgconfig", relative = true }
-
+WHISPER_PREBUILT = "/Users/a1/Clypra/vendor/whisper-prebuilt/whisper.xcframework/macos-arm64_x86_64/whisper.framework"
diff --git a/src-tauri/Cargo.lock b/src-tauri/Cargo.lock
index 46e25c5..bd4b6a8 100644
--- a/src-tauri/Cargo.lock
+++ b/src-tauri/Cargo.lock
@@ -955,7 +955,7 @@ checksum = "c8d4a3bb8b1e0c1050499d1815f5ab16d04f0959b233085fb31653fbfc9d98f9"
 [[package]]
 name = "clypra"
-version = "1.6.1"
+version = "1.6.2"
 dependencies = [
  "axum",
  "base64 0.22.1",
@@ -8042,8 +8042,6 @@ dependencies = [
 [[package]]
 name = "whisper-rs-sys"
 version = "0.15.0"
-source = "registry+https://github.com/rust-lang/crates.io-index"
-checksum = "6986c0fe081241d391f09b9a071fbcbb59720c3563628c3c829057cf69f2a56f"
 dependencies = [
  "bindgen 0.72.1",
  "cfg-if 1.0.4",
diff --git a/src-tauri/Cargo.toml b/src-tauri/Cargo.toml
index 8df61bb..55622a3 100644
--- a/src-tauri/Cargo.toml
+++ b/src-tauri/Cargo.toml
@@ -81,9 +81,9 @@ lz4_flex = "0.11"
 
 # Native FFmpeg bindings for fast thumbnail extraction
 # ffmpeg-next "9" / ffmpeg-sys-next "9" target FFmpeg 8.x libraries
-# Statically linked to eliminate external runtime dynamic library dependencies
-ffmpeg-next = { version = "9", features = ["static"] }
-ffmpeg-sys-next = { version = "9", features = ["static"] }
+# Linking against system FFmpeg via pkg-config (no static build)
+ffmpeg-next = "9"
+ffmpeg-sys-next = "9"
 
 # Image encoding for native decoder frame output
 image = { version = "0.25", default-features = false, features = ["webp", "png", "jpeg"] }
@@ -150,3 +150,24 @@ windows = { version = "0.58", features = [
     "Win32_Graphics_Dxgi_Common",
     "Win32_System_Threading",
 ] }
+
+[profile.dev]
+# 编译最快：不优化依赖，增量编译
+debug = 1
+incremental = true
+
+[profile.dev.package."*"]
+opt-level = 0
+debug = 0
+
+[profile.release]
+# 运行最快（你要的速度），LTO 全开，codegen-units 最少
+opt-level = 3
+lto = "fat"
+codegen-units = 1
+panic = "abort"
+
+[patch.crates-io]
+# Prebuilt whisper: link the whisper.cpp xcframework instead of compiling
+# whisper.cpp from source. Set WHISPER_PREBUILT to the whisper.framework dir.
+whisper-rs-sys = { path = "../vendor/whisper-rs-sys" }
```

### vendor/whisper-rs-sys/build.rs 补丁（fork 内）
在 `fn main()` 的 `let target = env::var("TARGET").unwrap();` 之后插入（约 26 行）：
```rust
    // ── Prebuilt-whisper path (macOS) ──────────────────────────────────────
    if let Ok(framework_dir) = env::var("WHISPER_PREBUILT") {
        let out = PathBuf::from(env::var("OUT_DIR").unwrap());
        let lib = PathBuf::from(&framework_dir).join("Versions/A/whisper");
        let headers = PathBuf::from(&framework_dir).join("Versions/A/Headers");
        if !lib.exists() || !headers.join("whisper.h").exists() {
            panic!("WHISPER_PREBUILT points to an invalid whisper.framework: {framework_dir}");
        }
        std::fs::copy("src/bindings.rs", out.join("bindings.rs"))
            .expect("Failed to copy bindings.rs");
        let framework_root = PathBuf::from(&framework_dir).parent().unwrap().to_path_buf();
        println!("cargo:rustc-link-search=framework={}", framework_root.display());
        println!("cargo:rustc-link-lib=framework=whisper");
        println!("cargo:rustc-link-arg=-Wl,-rpath,{}", framework_root.display());
        if let Some(cpp) = get_cpp_link_stdlib(&target) {
            println!("cargo:rustc-link-lib=dylib={cpp}");
        }
        println!("cargo:rustc-link-lib=framework=Accelerate");
        println!("cargo:rustc-link-lib=framework=Foundation");
        println!("cargo:rustc-link-lib=framework=Metal");
        println!("cargo:rustc-link-lib=framework=MetalKit");
        println!("cargo:rerun-if-env-changed=WHISPER_PREBUILT");
        println!("cargo:WHISPER_CPP_VERSION=b5454");
        return;
    }
```

### 配套文件（非 git 路径）
- `/Users/a1/Clypra/vendor/whisper-prebuilt/whisper.xcframework`（255MB，whisper.cpp b5454 官方 xcframework）
- `/Users/a1/Clypra/vendor/whisper-rs-sys`（fork，含 build.rs 补丁）
- download：`https://gh-proxy.com/.../whisper-b5454-xcframework.zip`（65.8MB）

---

## 三、清理清单（本次已删）

| 项 | 路径 | 大小 |
|---|---|---|
| Rust 编译产物+缓存 | /Users/a1/Clypra/src-tauri/target | 4.0G |
| vendor（whisper 预编译） | /Users/a1/Clypra/vendor | 268M |
| 修改的 4 个 git 文件 | .cargo/config.toml、src-tauri/.cargo/config.toml、Cargo.toml、Cargo.lock | — |
| issue body 草稿 | /Users/a1/Clypra/issue-body.md | — |
| 临时下载 | /tmp/whisper-xcf.zip、/tmp/whisper-xcf、/tmp/whisper-rs-sys-0.15.0、备份 .bak | — |

---

## 四、以后要恢复怎么弄（备忘）

1. 重下 xcframework：`https://gh-proxy.com/https://github.com/ggml-org/whisper.cpp/releases/download/b5454/whisper-b5454-xcframework.zip`
2. 重新 fork whisper-rs-sys 0.15.0 + 打 build.rs 补丁（见上文）
3. 重新应用 4 个 git 文件 diff（见上文）
4. `cargo build`（增量约 2 分钟，不编 whisper.cpp）
5. 如二进制运行报 `Library not loaded: @rpath/whisper.framework`：
   在 `src-tauri/build.rs` macOS 段加
   `println!("cargo:rustc-link-arg=-Wl,-rpath,<绝对路径>/whisper.xcframework/macos-arm64_x86_64");`

## 五、外部痕迹（未删，属线上）
- GitHub issue：AIEraDev/Clypra#545（上游 CategoryGrid.tsx 缺失，上游已自行修复）