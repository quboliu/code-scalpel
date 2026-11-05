# MyGo 桌面化评估

用户额外要求评估 egoist/mygo 是否适合把 Code Scalpel 改写为纯 Go 桌面版。本次为只读技术评估，没有启动桌面重写，也没有中断既定部署。

结论：MyGo 适合作为聚焦的桌面版原型候选，目前不建议完整产品一次性纯 Go 重写。MyGo main 快照为 977ea57e0baf78da62698ba7371420d192260466；核对时最新发布为 v0.7.4（2026-11-01），仓库创建于 2026-09-26，近期发行仍含 breaking changes。不能把文档列出的能力或 hello-world 性能当成 Code Scalpel 已通过的兼容性、性能证据。

MyGo 既支持调用系统 WebView 的 Web 界面，也有不用 HTML/JS 的原生 Go UI。原生 ui/editor 已有语法高亮、多光标、折叠、搜索替换、LSP 接入及 diff；ui/richtext 支持格式、输入法、Markdown 和富文本交换，因此不应把它误判为只有简单按钮的工具包。

Code Scalpel 当前有 459 个 TSX 与 415 个 TS 文件，其中包括测试。Studio、图谱与地图、CodeMirror/Monaco、Plate、Excalidraw、draw.io、Mermaid 和各绘图引擎构成大量现有功能。纯 Go 原生路线需要重新实现或替代这些交互；保留 WebView 则可复用一部分，但 Next.js BFF/SSR 仍需要迁移或保留服务。框架的 no-cgo 与单二进制表述不等于本产品无外部依赖。

现有 PostgreSQL、Neo4j、MinIO、Redis、协同服务及 Joern/SootUp 等分析运行时不会因 GUI 改写消失。若目标是完全本地、无 Docker、纯 Go，则还要另行设计 SQLite/本地对象存储、图查询、队列和语言引擎边界；这属于产品架构重构。

建议原型范围为固定 Gin 样例的本地仓库打开、Go 分析、源码阅读、关系图与英文 AI 问答。验收大文件、多万节点图的实际交互、中文输入、缩放/多屏、任务取消、崩溃恢复、钥匙串、签名与更新，再决定迁移范围。复杂 Web 编辑面可先保留，原生文件树、搜索、任务和代码阅读逐步迁移。

一手来源：
- https://github.com/egoist/mygo/blob/main/docs/README.md
- https://github.com/egoist/mygo/blob/main/docs/ui/code-editor.md
- https://github.com/egoist/mygo/blob/main/docs/ui/rich-text-editor.md
- https://github.com/egoist/mygo/blob/main/docs/frontend.md
- https://github.com/egoist/mygo/blob/main/docs/architecture.md
- https://github.com/egoist/mygo/releases
- 本项目根 README、前后端 CONTEXT 与实际源文件清单。

## 全量等价桌面版的技术栈建议

用户追加问题后，按功能等价优先选择 Electron + 现有 React/TypeScript + Go 本地服务与 Worker。首版保留 Next.js standalone/BFF；之后是否迁移 Vite 单独决策。Electron 自带 Chromium 与 Node，复用现有复杂 Web 界面的可行性较高，代价是包体与基础内存。原生窗口、系统文件访问、进程监管和安全边界放在桌面宿主；Go API/分析不整体改写到 Node。

若 Go 桌面宿主是硬约束，第二选择是 Wails 3 + React/TypeScript。核对时官方标明 v3.0.0 为桌面稳定版；系统 WebView 的编辑器、图谱、输入法与图形兼容性需分别验收。Tauri 2 的标准 Next.js 集成要求静态导出，现有 SSR/BFF 要迁移或携带 Node sidecar，故并非当前最省改动的路线。

数据层首版保留 PostgreSQL/Neo4j 的查询与持久化语义，先建立完整桌面运行环境，再逐项减少服务依赖。若必须离线且无 Docker，需为对象存储、队列、图查询、协同、各语言引擎分别建立兼容契约与运行时分发方案，不能把换成 SQLite 当作等价替换。API 凭证使用系统钥匙串并由 Go 调用；发布用 Electron Forge 与平台签名、公证、更新和数据迁移。此为方案建议，未实施桌面迁移。

补充一手来源：
- https://www.electronjs.org/docs/latest/tutorial/process-model
- https://www.electronforge.io/
- https://v3.wails.io/
- https://v2.tauri.app/start/frontend/nextjs/

## 澄清适用性

MyGo 没有被排除。MyGo + 现有 React/TypeScript + Go 服务是可行的候选，需要以本项目实际界面验证；全量原生 Go UI 重写才是主要成本来源。当前仅有文档/源码评估，没有运行兼容性或性能原型，因此不应声称 MyGo 不适合本项目。

用户已明确搁置桌面版开发。本次仅保存评估与技术栈建议，不启动原型、重写或桌面打包。
