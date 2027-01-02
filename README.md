# Clypra

本项目基于上游开源视频编辑器 [Clypra](https://github.com/AIEraDev/Clypra)
v1.6.2（作者 Abdulkabir Musa，MIT License）建立，保留原名致敬上游。
这是一个独立开发仓库，不沿用上游历史，从 v1.6.2 快照开始自行迭代。

## 开发目标

- 大改 UI，像素级对标主流视频编辑器交互
- 自建素材库与 effect cloud 后端，替换/补充上游方案
- 本地长期可迭代：dev 编译快、release 运行快

## 快速构建

```bash
cd /Users/a1/Clypra
npm install
cd src-tauri
cargo build
```

本机（Intel macOS）实测：

- 首次全量 `cargo build`：约 7m15s
- 增量 `cargo build`：约 23s
- whisper.cpp 编译时间：0s（使用预编译 xcframework）
- FFmpeg：系统 MacPorts `/opt/local`，不走 static 编译

详细配置、预编译文件恢复方式和计时见 [LOCAL_BUILD.md](LOCAL_BUILD.md)。

## 文档

- [本地音频目录](docs/LOCAL-AUDIO-LIBRARY.md)：启动命令、目录契约、下载落盘及离线导出验收

- [项目交接文档](docs/PROJECT-HANDOFF.md)：项目背景、本机环境、恢复步骤、风险清单
- [本地编译总结与清理记录](docs/BUILD-RECORD.md)：历次编译改动、diff、清理清单
- [本地快速构建说明](LOCAL_BUILD.md)：当前仓库的构建配置与验证数据
- [代码量与改造评估](docs/CODEBASE-AUDIT.md)：前端代码规模、套皮难度与改造顺序

## 许可

上游代码为 MIT License，本仓库保留 [LICENSE](LICENSE) 与
[THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) 用于法律合规。
