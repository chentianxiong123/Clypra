# Clypra 项目交接文档

> 撰写：2026-11-13 · 状态：**项目已从本机完全移除，本机零残留**
> 对应代码 diff 详录见同目录《Clypra本地编译总结与清理记录.md》

---

## 1. 项目概况

- **仓库**：`https://github.com/AIEraDev/Clypra`（作者 Abdulkabir Musa，MIT，单分支 master）
- **技术栈**：Rust + Tauri v2 + React 19 + TypeScript，硬件加速视频编辑器
- **关键依赖链**：
  - `whisper-rs 0.16.0` → `whisper-rs-sys 0.15.0`（默认走 cmake 源码编译 whisper.cpp，巨慢）
  - `ffmpeg-next 9` / `ffmpeg-sys-next 9`（默认 `static` feature，需要 ffmpeg-static 捆绑）
  - `ort`（ONNX runtime，Intel Mac 用 `load-dynamic`）
- **用户目标**（原话要点）：编译通过 + 编译快（dev）+ 运行快（release），不在乎体积，whisper 绝不源码编译

## 1.1 用户的目的（为什么做这个项目）

- 编译通过只是**第一步**。后续计划：
  1. **大改 UI**——像素级复刻某大厂视频编辑器（CapCut 风格）
  2. **自建素材库后端**（替换/补充上游的 effect cloud）
- 所以需要的是**能长期开发迭代的本地环境**（dev 编译快 + 运行流畅），不是一次性跑通

## 1.2 用户的编译偏好（铁律，不可违背）

1. **whisper 绝不能源码编译**（cmake 编 whisper.cpp 要几十分钟）→ 必须用预编译 xcframework，**照旧 omp 会话的已验证做法**（fork whisper-rs-sys + WHISPER_PREBUILT + patch）
2. **编译快（dev）**：debug=1 + incremental + 依赖 opt-level=0
3. **运行快（release）**：opt-level=3 + lto="fat" + codegen-units=1 + panic=abort
4. **不在乎体积**：体积优化一律不做
5. **系统 FFmpeg（MacPorts /opt/local）**，**不要 static 编译 FFmpeg**；不走 ffmpeg-static 捆绑
6. profile **不要写在 package 覆盖里**（`[profile.release.package."*"]` 会报 `lto may not be specified in a package profile`，只能顶层写）
7. 项目放**持久位置**（/Users/a1 而非 /tmp，防重启丢失）

## 1.3 用户的协作习惯（本次深刻教训，务必遵守）

- **零容忍自作主张乱动**：动手前先说明白、先对齐，用户说停就立即停，绝不边干边解释
- **要人话不要废话**：不耐烦，简短直接；但每步决策要说清"在干什么、为什么"
- **改动要留文档**：做完的总结 + 代码 diff 都要落文档（本次桌面两篇即为此）
- **清理要彻底**：产物、缓存、应用、数据文件一个不留，验证零残留才算完
- 上传 issue / 外部操作前先问；本地操作按用户指令执行

## 2. 本机环境

- macOS 15.8.1，Intel Xeon E3-1235L v5，x86_64，4 核 16GB
- Rust/cargo 已装；Xcode 命令行工具可用；`gh` CLI 已认证（账号 chentianxiong123）
- **MacPorts FFmpeg 9.0.2 于 `/opt/local`**，pkg-config 可用（libavcodec 63.1.102 等）
- npm 11 + node；`/opt/local/lib/node_modules/bun`（omp 运行时）
- GitHub 直连受限（500s 超时）；可用代理：`gh-proxy.com`（实测快）、ghproxy.net（时好时坏）、ghfast.top（403）

## 3. 已完成并验证的事（2026-11-07 会话）

编译方案全部打通，`cargo build` 增量约 1m30s~1m50s 通过，**whisper.cpp 零源码编译**：

1. **whisper 预编译 xcframework**
   - 下载 whisper.cpp **b5454** 官方 xcframework（65.8MB；直连超时，走 gh-proxy.com 续传完成）
   - 结构：`whisper.xcframework/macos-arm64_x86_64/whisper.framework/`（**dylib**，15MB，非 .a）
   - fork `whisper-rs-sys 0.15.0` 到 `vendor/whisper-rs-sys`，build.rs 插 `WHISPER_PREBUILT` 分支（跳过 cmake/bindgen，用 crate 自带 src/bindings.rs）
   - `Cargo.toml` 加 `[patch.crates-io] whisper-rs-sys = { path = "../vendor/whisper-rs-sys" }`
2. **FFmpeg 走系统库**：移除 `FFMPEG_DIR`（指向不存在的 ffmpeg-static）与 `static` feature，改 `PKG_CONFIG_PATH=/opt/local/lib/pkgconfig`
3. **profile**：dev = debug1+incremental+依赖 opt0；release = opt3+lto fat+codegen 1+panic abort
4. **踩坑记录**（都验证解决了）：
   - 依赖 crate 的 `cargo:rustc-link-arg` **不传播**到最终二进制 → 运行时 rpath 缺失 → dyld 崩。
     已有验证方案：改 `src-tauri/build.rs` macOS 段加 rpath（见下）
   - whisper-rs 0.16 需要 `DEP_WHISPER_WHISPER_CPP_VERSION` → 预编译分支补发 `cargo:WHISPER_CPP_VERSION=b5454`
   - framework 是 dylib → 用 `-F <xcf_dir> -framework whisper`，别复制成 .a
5. **GitHub issue #545 已提交**（CategoryGrid.tsx 缺失，上游 master b826585 白屏根因）——**上游 2026-11-13 前已自行修复**（最新稳定版 v1.6.2 = c90ac7c，CategoryGrid.tsx 已在）

## 4. 当前状态（2026-11-13 清理后）

- **本机已完全清空**：项目目录、/Applications/Clypra.app、全部 Library 应用数据（caches/webkit/app support）、cargo whisper 缓存、/tmp 临时文件、Trash 残留——全盘复查零残留
- git 文件改动已还原，无遗留 patch
- **保留**：桌面《Clypra本地编译总结与清理记录.md》（含全部 diff）+ 本交接文档
- **在线**：GitHub issue #545（上游已修，可留着可关，未动）

## 5. 用户要重来时的恢复步骤（验证过的路径）

```bash
# 1. clone（浅层即可，本机 GitHub 直连 GitHub.com 会超时，用代理）
git clone --depth=1 https://gh-proxy.com/https://github.com/AIEraDev/Clypra.git /Users/a1/Clypra

# 2. 下载 whisper xcframework（b5454，62MB；先测速：curl -o /dev/null -w '%{speed_download}'，选快的代理续传）
curl -sL --continue-at - -o /tmp/whisper-xcf.zip \
  "https://gh-proxy.com/https://github.com/ggml-org/whisper.cpp/releases/download/b5454/whisper-b5454-xcframework.zip"
unzip -oq /tmp/whisper-xcf.zip -d /tmp/whisper-xcf
mkdir -p /Users/a1/Clypra/vendor/whisper-prebuilt
cp -R /tmp/whisper-xcf/build-apple/whisper.xcframework /Users/a1/Clypra/vendor/whisper-prebuilt/

# 3. fork whisper-rs-sys 0.15.0（crates.io 下载 2.7s）+ 打 build.rs 补丁（代码见总结文档第二节）
mkdir -p /Users/a1/Clypra/vendor && cp -R <解压的 whisper-rs-sys-0.15.0> /Users/a1/Clypra/vendor/whisper-rs-sys

# 4. 应用 4 个文件 diff（见总结文档：.cargo/config.toml、src-tauri/.cargo/config.toml、Cargo.toml 的 ffmpeg+profile+patch）

# 5. 编译
cd /Users/a1/Clypra/src-tauri && cargo build   # ≈2min，不编 whisper.cpp

# 6. 若运行报 dyld: Library not loaded: @rpath/whisper.framework —— 在 src-tauri/build.rs macOS 段加：
#    println!("cargo:rustc-link-arg=-Wl,-rpath,{绝对路径}/whisper.xcframework/macos-arm64_x86_64");
#    然后 cargo build（rpath 持久化到二进制）
```

## 6. 风险与注意

- **rpath 那步是遗留未做**：11-13 在 v1.6.2 上编译通过，但二进制缺 rpath 会 dyld 崩（手动 `install_name_tool -add_rpath` 可临时验证；持久方案 = 改 src-tauri/build.rs）。这是**重启项目后的第一个必做项**。
- 官方 xcframework 下载源会变：b5454 是当时最新；上游若发新版本，release URL 找 `ggml-org/whisper.cpp/releases` 里 `*-xcframework.zip`
- 用户对"自作主张乱改"零容忍：改动前先对齐，宁可问也别动
- 前端构建（vite build）曾是白屏根因（上游缺 CategoryGrid.tsx），**上游已修复**，但 npm postinstall 的 esbuild 若被跳过需 `npm install-scripts approve esbuild` 或检查 `node_modules/@esbuild/<平台>/bin/esbuild`
- GitHub API 未认证直连会 403 rate-limit；认证后（gh CLI）无碍