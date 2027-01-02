# 本地音频目录与客户端接线

## 边界

这是本地开发和端到端验收用的只读目录服务，不是另建云剪辑平台，也不代替 mybilibili 的 Studio 私有素材接口。Studio 的分页用户素材需要登录；本目录只分发显式清单内、允许使用的本地文件。未来后端可实现相同契约，存储换 MinIO 不影响编辑器。

音频单独配置 `VITE_AUDIO_LIBRARY_API_BASE_URL`，不改动贴纸、滤镜、特效等 API 地址。未配置时保留既有音频 API。配置独立地址时不发送上游 API key 或客户端专属请求头；需要身份的正式后端仍需独立设计登录接入，不能把私有分页接口直接填到这里。

## 启动

仅依赖 Node；生成诊断夹具还需 FFmpeg。准备命令仅接受不存在的新目录，避免覆盖已有素材。诊断信号不是音乐，不下载第三方内容。

```sh
node scripts/regression/prepare-audio-library.mjs /private/tmp/workbench-audio-demo
npm run serve:audio-library -- /private/tmp/workbench-audio-demo 8099
```

在本机 `.env.local` 中设置以下配置，Vite 会重新加载环境；运行中的生产客户端需要重新构建，不能靠修改环境文件生效。验收本机已配置 8099。

```dotenv
VITE_AUDIO_LIBRARY_API_BASE_URL=http://127.0.0.1:8099
```

开发页面：`http://127.0.0.1:1420/`。打开测试草稿，音频 → 音效 → 分段测试信号 → 添加。继续使用原音频缓存、时间线命令、保存和原生导出引擎，不另造编辑模型。

## 清单契约

根目录必须包含 `catalog.json`，内容为数组。每个条目为 `AudioLibraryItem` 元数据，另加相对 `file` 字段；服务生成 `audioUrl`，不把服务器文件路径返回客户端。例如：

```json
[{
  "id": "diagnostic-direction-v1",
  "name": "分段测试信号（非音乐）",
  "category": "sound-effects",
  "author": "本地功能验收",
  "duration": 7,
  "file": "direction.wav",
  "license": { "type": "public-domain", "attributionRequired": false },
  "source": { "provider": "local-diagnostic", "url": "" }
}]
```

- 分类：`music`、`sound-effects`、`transitions`、`ambient`、`ui-interface`。空分类返回空数组，不填假素材。
- `GET /audio/:category` 返回目录；`GET /audio/:category/:id` 返回单条。前端同时支持相对媒体 URL，按配置的目录根地址解析。
- `GET/HEAD /files/:id.:ext` 下载或试听，支持单段 HTTP Range；错误范围返回 416。
- 仅绑定 `127.0.0.1`；CORS 只允许本机 1420 页面及既有 Tauri origins，不允许任意网站读取。无写入、上传、目录遍历或私有素材鉴权旁路。
- 只服务清单列出的 WAV、MP3、OGG、M4A、FLAC；禁止绝对路径、越界路径和指向根目录外的软链接。目录视为可信本地开发数据，不面向敌对用户提供托管。
- 清单启动时读取，修改后重启服务；不做鉴权、分页、动态扫描、转码、许可证真实性判定或数据库写入。仅放置有使用授权的文件。

## 验收与复验

```sh
node --test scripts/regression/local-audio-library.test.mjs
npx vitest run src/features/audio-library/__tests__
npm run typecheck
```

真实桌面已完成：本地目录加载 → 下载 → 时间线加入 7 秒音频 → 保存 → 停止目录服务 → 重开草稿 → 原生导出。草稿中的 `audioPath` 指向应用缓存，672078 字节，SHA-256 与源 WAV 相同；不是保存远端下载 URL。

导出 `/private/tmp/workbench-audit-catalog-offline.mp4`：210 帧，耗时 7.1 秒，29.6fps；解码 H.264 1280x720、30fps、7 秒通过，11 个窗口确认 330Hz 2 秒、660Hz 3 秒、990Hz 2 秒的顺序，非静音。仅验证此合成夹具，未覆盖所有格式或长素材。

```sh
node scripts/regression/check-native-video.mjs /private/tmp/workbench-audit-catalog-offline.mp4 7 1280 720 30
node scripts/regression/check-test-tone.mjs /private/tmp/workbench-audit-catalog-offline.mp4 7 '330@2,660@3,990@2'
```

验收只操作“功能验收-主流程”；完成后移除临时片段、恢复原音轨并保存。应用缓存保留已下载的测试文件，临时目录与成片可能被系统清理。MinIO、正式鉴权目录、真实长音频和清理缓存后的草稿找回仍待后续，不计为本轮完成。
