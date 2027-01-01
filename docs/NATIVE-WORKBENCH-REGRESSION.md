# 原生工作台实战回归

## 范围

本轮回到剪辑工作台，用 Computer Use 操作真实 macOS Tauri 窗口。
浏览器 Chromium 通过不代表 WKWebView、系统文件选择器或原生导出通过。
不改已有故事线业务改动，不接 MinIO，不重新实现剪辑引擎。

## 启动

先启动仅本机可访问的 Vite 服务，再从 src-tauri 目录增量编译：

```sh
npm run dev -- --host 127.0.0.1
# 另一个终端，在项目根目录执行
cd src-tauri
cargo build
cd ..
./node_modules/.bin/tauri bundle --debug --bundles app --ci --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

通过桌面自动化打开生成的应用：
src-tauri/target/debug/bundle/macos/剪辑工作台.app。
不要把裸二进制 PID 存在当成窗口已可操作。
禁用 updater artifacts 仅用于本地打包命令，避免要求发布签名私钥；
不更改仓库发布配置或系统安全设置。这仍是依赖 Vite 和本机库的开发包，
不是可以分发给其他电脑的独立成品。

## 实测发现

1. 裸二进制在运行，但应用列表未能绑定；打包成 .app 后可以绑定真实窗口。
2. 原生文件选择器可导入 4 秒测试视频，素材可加入实际轨道，预览有真实画面。
3. 保存并重启后可恢复同名草稿及视频轨道。
4. 导出设置报告引擎不可用，定位到二进制查找器的两项错误：
   macOS 增补 PATH 漏了 /opt/local/bin；原生文件被强制要求至少 1MB。
   本机动态链接 FFmpeg 为 459784 字节，FFprobe 为 255328 字节，均被误拒绝。

修复采用原生格式魔数和 Unix 执行位过滤，仍拒绝 shebang 占位脚本、
其他平台文件以及无执行权限的文件。格式过滤不是完整的加载器验证；
真正的可运行性仍由媒体运行时启动 -version 检查。

## 回归命令

```sh
cd src-tauri
cargo test --lib commands::binary_resolver -- --test-threads=1
```

串行运行可避免现有严格 bundled 模式测试修改环境变量时相互干扰。
新增回归使用真实的小型系统可执行文件，验证不再按体积误拒绝，
并验证移除执行权限后仍拒绝；macOS 的增补 PATH 必须包含 MacPorts。

## 原生验收路径

使用 FFmpeg testsrc2 生成无音轨测试素材，不使用用户视频或受保护音乐：

```sh
/opt/local/bin/ffmpeg -hide_banner -loglevel error -f lavfi -i testsrc2=size=640x360:rate=30 -t 4 -c:v libx264 -pix_fmt yuv420p -an -y /tmp/workbench-native-regression.mp4
```

开始创作 -> 导入素材 -> 系统文件选择器选取文件 -> 素材预览 -> 添加 ->
确认 4 秒轨道和非黑预览 -> 保存 -> 重启恢复 -> 导出 -> 720p H.264 ->
浏览输出路径 -> 导出 -> 检查输出文件、视频参数及实际解码帧。

不要仅以导出按钮启用、进度到 100% 或出现文件判定画面正确。
本轮尚不覆盖音频同步、转场、特效、故事线原生导出或必剪视觉一致性。

## 本轮验收结果

- 查找器定向 Rust 测试：11 通过、0 失败。不是全仓库测试。
- cargo build 成功，本地开发 .app 打包成功；没有重新编译 FFmpeg/Whisper 源码。
- 重启新 .app 后，打开已保存草稿，素材和 4 秒轨道仍在。
- 原生窗口导出引擎显示 v9.0.2，通过系统保存面板选择路径后点击导出。
- 窗口显示导出完成：120 帧、约 2.7 秒、约 45.2 帧/秒。
- 输出 /private/tmp/workbench-native-export-20270101.mp4，2999134 字节。
- 独立 ffprobe：H.264、1280×720、30/1 fps、4.000000 秒、120 个视频帧。
  输出还有一条 AAC 音轨；源素材没有音频，本轮不以此证明音频功能正确。
- 解码第 1 秒画面，人工确认是测试图案，而非黑屏。
- 自动抽样第 1 秒和第 3 秒：帧完整、非纯色、内容不同，验收 PASS。
- 故意指定错误的 640×360 预期时，验收脚本拒绝结果。

可离线复验已导出文件，不依赖页面或运行中的应用：

```sh
node scripts/regression/check-native-video.mjs /tmp/workbench-native-export-20270101.mp4
# 可选参数依次为秒数、宽、高、帧率
node scripts/regression/check-native-video.mjs /tmp/workbench-native-export-20270101.mp4 4 1280 720 30
```

该检查器针对移动测试图案，不适用于合法的纯色、静态画面项目，
不声称逐像素匹配源素材或必剪。/tmp 文件是本地验收产物，系统清理后需重新导出。

后续发现但不在本轮扩展修改：重开后时间线整区页脚显示 0:10，
而播放器和导出都为实际 0:04；需要单独核对它表示的可视范围还是项目时长。
点击播放后该页脚恢复为 0:04，提示有状态同步时序问题。
首页草稿卡片的 AX 点击落点未直接打开，实际双击缩略图可打开，
需要后续检查可访问性动作与嵌套菜单热区。

下一优先项：重开草稿后桌面预览黑屏。第一次导入时预览有图，
重开后的导出文件也有正确动态图案，但点击播放时预览仍黑、时间码正常推进。
因此只证明素材和轨道持久化、导出链路可用，不能声称重开后的预览闭环通过。
需要检查媒体路径重授权、资源 URL、解码器或预览状态恢复，当前尚未确认根因；
不得通过扩大 assetProtocol 白名单来掩盖问题。
