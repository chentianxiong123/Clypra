# 原生工作台实战回归

## 范围

本轮回到剪辑工作台，用 Computer Use 操作真实 macOS Tauri 窗口。
浏览器 Chromium 通过不代表 WKWebView、系统文件选择器或原生导出通过。
不改已有故事线业务改动，不接 MinIO，不重新实现剪辑引擎。

## 最新显示结论

用户在实际屏幕查看已打开的彩条测试草稿，明确确认
“能看到彩条”。因此，下文历次“截图黑色”是采集观察记录，
不是已经证实的实际黑屏；本次暂停预览实际可见。结合原生
读回正常，更可能是单窗截图未包含子窗口，但尚未验证截图
工具内部实现，也没有据此验收所有播放动态、缩放和全屏场景。
不应继续只凭黑色单窗截图更换渲染器、扩权或判断解码失败。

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

## 重开预览：分层诊断

原先仅从工作台单窗截图观察到黑色播放器，不能直接判定解码或恢复失败。
首次导入的素材预览与时间线原生 GPU 预览不是同一个显示出口：
时间线使用独立 native-preview-surface 子窗口，单窗采集可能未合并它。
因此截图黑色、合成帧黑色、窗口不可见必须分开记录。

排查时还发现旧裸进程占用 1422 诊断端口，而桌面 .app 是另一个进程；
旧进程的诊断结果不能代表眼前窗口。停止旧调试进程、重启 .app 后，
恢复 Halcyon Oasis 草稿，从实际应用的合成器读回 570×321 RGBA，
人工查看为正确彩条测试图案。这排除了该次读取时的解码/合成全黑，
不等于证明系统窗口最终可见画面正确，不等于所有重开路径都通过。
没有改媒体权限、白名单或剪辑引擎，也没有以扩权处理截图问题。

新增 debug-only 只读诊断 GET /debug/native_preview_status，包含进程 ID、
最近原生呈现请求的帧号和尺寸、surface probe、子窗口可见性及位置尺寸。
它与既有 capture_preview_frame 一样仅在调试构建的本机 1422 端口提供。
原有 /debug/ping 仍返回 pong。

操作真实窗口打开测试草稿，暂停在有内容的时间，再执行：

```sh
# 先从进程列表确认 PID 属于当前 .app，不要使用旧裸进程的 PID
node scripts/regression/check-native-preview.mjs /tmp/workbench-preview-evidence EXPECTED_PID
node --test scripts/regression/check-native-preview.test.mjs
```

脚本拒绝错误 PID、无呈现请求、隐藏子窗口、不完整 RGBA 和纯色帧；
输出 report.json 和 preview.rgba。只针对已知动态图案，不用于合法纯色项目。
尺寸从实际请求读取，不靠猜测；若采集中尺寸改变会因字节数不符而失败，
应暂停播放、停止调整窗口后重试。
报告 READBACK_PASS 只代表帧读回检查通过，screenPresentation 固定为
UNVERIFIED，不能把它升级为屏幕视觉验收或逐像素复刻通过。

本轮实测：新 .app 进程 3353 与诊断接口返回 PID、lsof 端口归属一致；
正常从首页重开草稿，surface ready / Metal，子窗口 visible=true，
窗口 570×322、请求 570×321，RGBA 为 731880 字节，读回检查通过。
窗口尺寸与请求可因取整差 1 像素，帧校验始终采用请求尺寸。
证据保存在 /tmp/workbench-preview-evidence/；错误 PID=1 的实机检查被拒绝。
Node 定向测试 5 项通过，覆盖纯色、截断、无效尺寸、证据落盘、错误 PID、
无呈现请求、隐藏窗口及 HTTP 错误；cargo build 和开发 .app 打包成功。
系统截图快捷键没有生成可读取的桌面截图文件，因此屏幕合成仍未验收，
不能将黑色单窗截图正式定性为工具漏层，也不能宣称修复了黑屏。

可按 report.json 中的真实宽高把 RGBA 转成 PNG，以便离线人工复核：

```sh
/opt/local/bin/ffmpeg -f rawvideo -pixel_format rgba -video_size 570x321 -i /tmp/workbench-preview-evidence/preview.rgba -frames:v 1 /tmp/workbench-preview-evidence/preview.png
```

后续优先确认截图工具是否覆盖原生子窗口及系统最终呈现，再决定是否需要修显示链路。
不要把素材预览、原生读回、单窗截图和导出文件四种证据混为一谈。

## 后续实战：初始时长订阅竞态

继续操作同一真实桌面草稿时，暂停状态截图能看见彩条，播放后的截图
仍曾出现黑色，时间码推进。显示问题缩小为播放切换/窗口呈现或采集差异，
并非始终无法恢复画面；尚不能单凭这些截图确定根因。
播放后诊断请求推进到第 117 帧，surface ready、子窗口 visible=true，
也不能据此宣称最终屏幕输出通过。

独立确认并修复了页脚初始 0:10、播放后才变为 0:04 的问题：
usePlaybackStatus 在 React render 时取初始快照，但 effect 建立订阅时
只把当前时钟写入比较变量，没有更新 React 状态。草稿 hydrate 如果发生在
两者之间，UI 会一直保留旧快照，直到下一次播放状态改变。

修复仅涉及 usePlaybackClock / usePlaybackStatus 的订阅初始化：
先订阅，再重新读取并同步当前快照；保留原先离散状态去重和卸载取消订阅。
不改 PlaybackClock、Rust 解码/合成器、媒体权限和故事线业务。
测试通过 layout effect 在 render 与 passive effect 之间把时长从 10 改为 4，
验证两个 hook 均捕获更新、后续通知继续生效、卸载后无残留监听器。

```sh
npx vitest run src/hooks/__tests__/usePlaybackClock.test.tsx src/core/playback/__tests__/PlaybackClock.test.ts src/core/playback/__tests__/replayBehavioralContract.test.ts
```

结果：3 文件、62 项测试通过。真实桌面从首页重新打开 Halcyon Oasis，
保持时间码 00:00:00:00、按钮为播放，页脚已直接显示 0:04，
不再需要点击播放触发刷新。当前 Vite 开发应用已加载此修复。

## 后续实战：关闭期间的预览配置竞态

观察到过一次首页上方残留彩条预览子窗口；正常打开草稿再返回首页后
消失。它可能与前端热更新/重载有关，但尚未稳定复现，不能归因已定。
本轮实际截图仍出现编辑器播放器全黑，因此不宣称黑屏或所有残留已修好。

代码层确认了两个独立的状态竞态，均先用测试复现：

- configureNativeSurface 只在入队操作开始时检查版本。probe/resize
  等待期间发生 reset/release，旧响应仍会提交 owner/configured，
  使已关闭项目重新取得前端呈现资格。
- reset 把 revision 清零。旧队列没有清空，新项目再次配置时可能
  获得旧请求相同的版本号，旧请求因而绕过入口检查。

修复保持原串行队列和原生渲染器：revision 重置改为单调递增，
每个异步 hide/probe/resize 返回后重新检查请求是否失效，
失效响应沿既有 superseded 分支退出，不再写入有效配置。
这只阻止旧配置复活，不取消已经发到 Rust 的命令，也不能证明
原生播放线程、系统窗口合成或前端完整重载的生命周期问题全部解决。

新增四项回归：等待中的 probe 被 reset、队列中旧请求遇到 reset
及新项目配置、等待中的 resize 被 release 后重新打开、
旧项目清理不得隐藏新项目。修复前前三项失败，修复后通过。

```sh
npx vitest run src/core/runtime/__tests__/nativeSurfaceLifecycle.test.ts src/hooks/__tests__/usePlaybackClock.test.tsx src/core/playback/__tests__/PlaybackClock.test.ts src/core/playback/__tests__/replayBehavioralContract.test.ts
```

结果：4 文件、71 项测试通过。真实桌面本轮走通 Halcyon Oasis
重开、播放到 4 秒、返回首页，最后截图未见残留预览；
编辑器截图依然黑色，不能把这次正常返回当作黑屏修复证据。
未改 Rust 引擎、媒体权限、故事线或其他未提交文件。

补充验证：runtime 目录全部 6 文件、44 项测试通过，
npm run typecheck 通过。该组与上述 71 项存在重叠，不相加统计。

## 后续实战：原生窗口显示请求的确认与失效

本轮真实操作又观察到：未选中片段的播放器截图为黑色，选中视频片段
后出现带变换边框的彩条；取消选中后截图曾保留旧彩条，而时间码
已经变化。因此画布读回、原生子窗口以及截图采集仍需分别验证，
不能据此认定视频源损坏，也不能证明原生最终呈现正常。

Rust 窗口生命周期中确认了独立缺陷：show_surface 在主线程回调
尚未执行前就把 is_shown 设为 true。实际 window.show() 失败时
后续帧不再重试；hide/reset 也没有使旧的排队显示回调失效。

改为 SurfaceVisibility 小型状态机，用一个原子值同时保存命令代次
和 hidden/pending/shown 状态，避免版本与状态分开更新的竞态：

- pending 仅用于去重，并不表示已显示。主线程 show 成功才确认 shown。
- 调度失败或 show 失败回到 hidden，下次呈现可以重试。
- hide/reset/configure 隐藏操作推进代次，旧 show 回调执行前检查票据。
- 旧 show 的迟到结果不能覆盖新状态，旧 hide 也不能隐藏更新的 show。

窗口操作仍在 Tauri 主线程，未改解码、GPU 合成和预览路径选择；
配置时隐藏原生窗口的原有策略保持不变。状态机不负责停止播放线程，
也不能阻止旧项目在释放后继续发出全新的请求，这仍由会话层管理。

```sh
cd src-tauri
cargo test commands::native_surface --lib
cargo build
```

18 项定向 Rust 测试通过，包括显示去重、失败重试、隐藏使旧回调
失效、迟到回调不能覆盖新请求、8 个并发请求仅产生一次 show、
runtime reset 使已排队票据失效。cargo build 成功。
既有 whisper 预编译绑定和 block 依赖仍有编译警告，本轮未改依赖。
这些测试不执行真实 AppKit 失败注入，不等同于黑屏视觉验收。

开发 .app 打包成功，正常保存退出旧进程后重新启动。核对 ps 和
1422 端口归属均为新 .app PID 4597。实际走通重开、播放、
返回首页、再次重开，返回时截图未见残留；播放截图仍为黑色。

```sh
node scripts/regression/check-native-preview.mjs /tmp/workbench-preview-visibility-evidence 4597
```

重开后请求第 0 帧、570×321，Metal surface ready，子窗口
visible=true，读回 731880 字节、非纯色，结果 READBACK_PASS；
报告仍明确 screenPresentation=UNVERIFIED。本机证据保存在上述
临时目录。不能用读回成功或状态机测试通过替代最终屏幕验收。

## 后续实战：移动与缩放不再重新初始化预览

在用户确认实际屏幕能看到彩条后，停止将黑色单窗截图当作实际
黑屏追修。继续核对代码时发现独立问题：probe 和 resize 原先
完全调用同一个配置流程，每次移动/尺寸同步都会重配交换链、
提交透明预热帧，并隐藏子窗口。这与前端“同项目更新几何时
不主动清空预览”的约定冲突，也给暂停画面增加无谓显示切换。

内部配置增加 Probe/Resize 意图，不改变前端命令参数：

- 首次 probe 或尚无完整 retained surface 时仍初始化、预热并隐藏。
- 同物理尺寸的 resize 只更新位置和 probe 几何，不重配、清帧或隐藏。
- 物理尺寸变化才重配交换链，但不额外提交透明预热帧或强制隐藏，
  保留当前 visible/hidden 意图，由既有重绘请求产生新尺寸画面。
- 已有窗口不在配置时无条件重新 addChildWindow，避免暂停画布
  交互期间将故意隐藏的子窗口重新挂回上层；显示时仍由 show_surface
  负责恢复父子堆叠。相同尺寸不再重复调用系统 set_size。

这不保证真正改变尺寸时系统能保留旧交换链内容或完全无闪烁，
也不改变 native/画布两条预览路径、解码和合成器。

新增四项配置策略测试（位置更新、宽/高/DPI 对应物理尺寸变化、
显式 probe、缺失 retained surface），native_surface 共 22 项
Rust 测试通过；前端生命周期和暂停路径选择共 18 项测试通过。

## 后续实战：父容器变化时同步位置

在同一个彩条测试草稿中收起属性栏，WebView 中的画面框从局部
x=366 移到 x=510，宽高没有变化；修复前原生窗口仍停在屏幕
x=676。这不是画布比例问题，而是位置更新没有被触发。

useNativeSurfaceController 原先只对固定尺寸的画面目标注册
ResizeObserver。居中的目标随父容器变宽而平移时，自身尺寸
不变，不会收到 resize 通知。现在同一个观察器监听目标及祖先
容器，沿用 100ms 防抖、播放时立即同步、几何 key 去重和卸载
清理，不增加持续轮询。不声称覆盖纯 transform 动画等所有
不改变祖先尺寸的位置变化。

新增三项真实 hook 测试：父容器 resize 引发横/纵位移同步；
多级通知合并且相同坐标不重复配置；卸载断开观察并取消待执行
同步。与既有生命周期、暂停路径测试合计 21 项通过，tsc 通过。

同一桌面进程 PID 4936 的实测：

- 属性栏展开：窗口 x=676、y=109、570×322。
- 属性栏收起：窗口 x=820、y=109、570×322；跟随右移 144 像素。
- 恢复展开后回到 x=676，尺寸不变。
- 系统窗口 zoom 后目标变为 622×350，原生窗口同样为 622×350。
- 正常返回首页显示“项目已保存”，该次截图未见预览残留。

zoom 过程中还观察到配置结果的 windowWidthPhysical 等仍为
570×322，而稍后系统窗口实际尺寸已为 622×350。Tao 的即时
inner_size 读数可能滞后；配置策略和交换链宽高改用已验证的
请求物理尺寸，不能用旧读数把真正的 resize 误判为仅移动。
probe 中的 windowWidthPhysical/windowHeightPhysical 仍保留
配置当时的观测值，不能当作持续更新的系统窗口实时尺寸。

本轮另一次热更新后的首次首页截图曾出现旧彩条子窗口残留。
正常返回首页没有复现；热更新不等于正常退出流程，暂不宣称
这一开发态生命周期问题已解决。

读回验收命令：

```sh
node scripts/regression/check-native-preview.mjs /tmp/workbench-preview-layout-evidence 4936
```

622×350 彩条读回通过，仍标注 screenPresentation=UNVERIFIED。
用户此前确认实际屏幕可见彩条，这不等于本轮每种几何状态都
经过人工视觉验收。上述临时证据不提交进仓库。

加入请求尺寸修正后，再次通过 22 项 Rust 测试、cargo build 和
开发 app 打包。正常退出旧进程后，核对新 app PID 6060 与
1422 监听归属一致。新进程放大窗口时原生窗口为 622×350，
属性栏展开/收起时 x 从 649 变为 873，尺寸不变；新一轮读回
同样通过，证据目录为 /tmp/workbench-preview-layout-updated-evidence。
正常返回首页截图无预览残留，测试草稿可再次打开。最后恢复
1300×900 窗口及展开属性栏，保留应用运行。

## 后续实战：WebView 重载前后的原生清理

确认一个独立生命周期缺口：Vite 的整页重载销毁了前端状态，
却不会退出 Rust 进程。旧原生子窗口、播放会话仍可能存在。
原 main.tsx 直接挂载 React，没有在新页面启动时等待原生清理。
这能解释整页重载这一类残留风险，但不是所有 HMR 问题的证明。

新增 bootstrapWorkbench 启动屏障，桌面运行时先 await 既有
resetNativeRuntime，再挂载 React。复用原 reset 命令，不修改
解码器、播放引擎和正常项目保存逻辑；浏览器版直接挂载。
清理失败时输出明确错误并允许首页挂载，不把失败伪装为成功。
启动清理不保存草稿，开发中刷新前仍应先保存编辑内容。

三项新测试覆盖：reset 未完成不得挂载；浏览器不调用桌面命令；
reset 拒绝后报错且仍挂载。连同 surface 生命周期、几何观察和
ProjectStateReset 回归共 20 项测试通过，TypeScript 检查通过。

桌面进程 PID 6060 的实测步骤与结果：

1. 打开彩条测试草稿，诊断确认原生 window.visible=true。
2. 更新 main.tsx 中的入口说明注释，触发 Vite 整页重载。
   /tmp/edit-workbench-vite.log 明确记录 page reload src/main.tsx。
   应用的显示菜单没有刷新命令，尝试的 Command+R 没有触发刷新，
   不能将这个快捷键当作本次复现入口。
3. 同一 PID 的诊断变为 surface=null、window=null，首页截图无
   旧彩条覆盖。lastRequest 仍保留历史诊断，不以它判定窗口存活。
4. 重新打开测试草稿并点击播放，时间码由 0 推进到 4 秒并停止。
5. 点击时间标尺回到首帧，运行既有验收命令，读回通过。

证据命令：

```sh
node scripts/regression/check-native-preview.mjs /tmp/workbench-preview-reload-evidence 6060
```

结果为 570×321 非纯色 RGBA，READBACK_PASS；仍保留
screenPresentation=UNVERIFIED。该轮未重编 Rust，因为只修改
前端启动接线；实际运行的开发 app 从 Vite 加载更新后的前端。

边界：本次覆盖真实整页重载和重开播放，不宣称覆盖所有保留
React 状态的 Fast Refresh、持续播放中途重载、系统崩溃或
原生命令永久挂起。Vite 曾因 NativeProgramPreview 的混合导出
无法 Fast Refresh 而退化为整页重载，这一常见开发路径现在有
明确的启动清理屏障。纯组件热替换的问题仍应单独复现和验收。

## 后续实战：阻止旧渲染会话再次显示全局窗口

代码检查发现，present_native_frame_internal 已在 surface 锁内
检查运行时 epoch 并负责 show_surface，但外层 render_one 在
await 返回后又读取全局 surface，再次 show_surface。这次重复
读取可能碰到重置或项目切换后创建的新窗口，不应由旧任务操作。

删除外层重复 show；保留内部原有 epoch、锁和可见性票据机制。
render_one 进入和 await 返回后都检查会话仍 running，且请求
generation 未过期，避免已停止或被 seek 淘汰的结果继续通知就绪。
暂停不停止 worker，仍允许当前代的显式帧请求，不改变播放引擎。

新增两项确定性单元测试，覆盖 stop 后拒绝当前及未来代结果，
以及 invalidate 后拒绝旧代、暂停仍接受当前代。它们验证接收
策略，不是假造完整异步竞态调度，也不证明所有竞态均已消除。

验证结果：

1. cargo test commands::native_playback --lib：19 项通过。
2. 移除不再使用的 Manager 导入后，执行
   cargo test commands::native_ --lib：74 项通过。
3. cargo build 和开发 app 打包通过；未修改签名或更新器配置，
   仅沿用本地打包命令的 createUpdaterArtifacts=false 参数。
4. 正常退出旧 app，启动新包；1422 诊断端口归属 PID 7698。
5. 测试草稿播放后返回首页，再次打开；随后专门在一次工具调用
   内点击播放、读取到暂停按钮及 00:00:00:08、立即返回首页。
   返回后诊断保留的末次帧为 49，但 surface=null、window=null。
   首页截图无预览残留，返回操作显示项目已保存。
6. 再次打开同一草稿，首帧读回验收通过，原生窗口 visible=true。

```sh
node scripts/regression/check-native-preview.mjs /tmp/workbench-preview-session-guard-evidence 7698
```

读回为 570×321，READBACK_PASS，screenPresentation=UNVERIFIED。
本轮单窗口截图仍不包含原生子窗口画面，不据此断言实际黑屏，
也不将读回通过写成屏幕合成通过。用户此前实际看见彩条的确认
仍是此前状态的证据。本轮未强制注入解码延迟或在重置瞬间替换
项目；上述桌面操作是冒烟验证，不能代替竞态调度测试。
