<p align="center">
  <img src="frontend/public/brand-icon.png" width="112" alt="Code Scalpel logo">
</p>

<h1 align="center">Code Scalpel · 代码手术刀</h1>

<p align="center">
  <a href="README.md">English</a> · <strong>简体中文</strong>
</p>

<p align="center">
  <strong>阅读 · 评估 · 重构每一个代码仓库。</strong><br>
  从多语言源码出发，把静态分析、知识图谱、项目画像、文档与图表创作、AI Agent 和任务观测收进同一个工程工作台。
</p>

<p align="center">
  <a href="#产品导览">产品导览</a> ·
  <a href="#核心能力">核心能力</a> ·
  <a href="#系统设计">系统设计</a> ·
  <a href="#本地运行">本地运行</a> ·
  <a href="#质量门禁">质量门禁</a>
</p>

<p align="center">
  <img alt="Go 1.25" src="https://img.shields.io/badge/Go-1.25-00ADD8?logo=go&logoColor=white">
  <img alt="Gin" src="https://img.shields.io/badge/API-Gin-008ECF">
  <img alt="Next.js 14" src="https://img.shields.io/badge/Next.js-14-111111?logo=nextdotjs&logoColor=white">
  <img alt="React 18" src="https://img.shields.io/badge/React-18-149ECA?logo=react&logoColor=white">
  <img alt="PostgreSQL and Neo4j" src="https://img.shields.io/badge/Data-PostgreSQL_%2B_Neo4j-336791">
  <a href="LICENSE"><img alt="License: AGPL-3.0" src="https://img.shields.io/badge/License-AGPL--3.0-blue"></a>
</p>

## Code Scalpel 解决什么问题

一个成熟代码库的知识通常散落在源码、依赖关系、提交记录、个人笔记、架构图和少数熟悉系统的工程师脑中。传统代码浏览器能打开文件，却很难同时回答：

- 这个仓库在解决什么问题，核心边界与主要模块在哪里；
- 一个符号被谁调用、依赖如何跨包传播、改动可能影响什么；
- 如何把分析结果沉淀成可阅读、可复用、可继续编辑的画像、文档和图表；
- AI 在读取哪些上下文、执行什么工具、产生了哪些任务和产物；
- 多语言分析 Worker、生成任务和支撑服务当前是否健康。

Code Scalpel 以 **Codeset** 作为代码资产边界：源码经过多语言 Worker 分析后形成结构化语义数据与 Neo4j 图谱，再被项目画像、文件浏览、Graph Explorer、Cody、Studio、Articles、Diagrams、Paradigms 和 Agent 工作流共同消费。产品页面不是互不相干的工具集合，而是同一份工程知识在不同任务下的投影。

| 产品原则 | 在 Code Scalpel 中的落点 |
| --- | --- |
| 代码仓库是基本工作单元 | Codeset 统一承载源码、分析任务、文件、图谱、画像、产物与项目空间 |
| 人读与机器读同等重要 | 长文画像、代码视图和图表面向人；OpenAPI、图谱查询与结构化产物面向自动化 |
| 语义优先于文本匹配 | 类型、符号、调用、导入、包、控制流和领域关系进入统一图谱与查询层 |
| 理解与创作形成闭环 | 分析结果可继续进入 Studio、文档集、图集、范式和市场，而不是停在一次性报告 |
| AI 必须可观察 | 会话、步骤、工具、Memory、异步任务和服务健康均有明确入口 |
| 依赖失败必须可见 | 健康检查、任务状态和质量门禁采用 fail-closed，不以静默降级伪装成功 |

## 产品导览

以下画面均来自本地真实运行的 Code Scalpel Web 与 API 服务，不是为 README 手工拼装的静态原型。

### 从一个代码仓库开始

#### Landing：理解、评估与重构的统一入口

首页说明 Code Scalpel 的核心定位：同一份代码知识既要可供工程师阅读，也要能被 Agent、自动化流程和其他系统稳定消费。

![代码手术刀首页](docs/assets/screenshots/readme-zh-CN/landing.png)

#### Codesets：管理与筛选代码资产

Codesets 汇总已接入的代码仓库，并按类型、语言、框架、来源、许可证、可见性和分析状态筛选。项目可以通过 ZIP 上传或 Git 来源进入分析链路；列表同时展示分析进度、规模与更新时间。

![代码手术刀 Codesets 列表、筛选器和仓库卡片](docs/assets/screenshots/readme-zh-CN/codesets.png)

#### Project Profile：把源码转成可导航的项目深度画像

项目画像不只是摘要。它把定位、适用场景、架构、模块、接口、运行链路、风险与阅读路线组织成长文，并保留来源文件导航，让结论能够回到代码依据。

![代码手术刀项目画像、目录、生成分析和源文件](docs/assets/screenshots/readme-zh-CN/project-profile.png)

#### File Browser：在仓库上下文中阅读代码与文档

文件浏览器把目录树、源码/Markdown 阅读、搜索、Outline、分析视图、注释和 Cody 对话放在同一页面。工程师可以从文件进入符号与图谱，也可以把当前上下文带入后续创作。

![代码手术刀文件浏览器、仓库目录树和源码视图](docs/assets/screenshots/readme-zh-CN/file-browser.png)

#### Graph Explorer：从符号关系看见系统结构

Graph Explorer 提供 Graph、Map 与 Card 三种投影，可按实体类型过滤并检查文件、包、类、接口、方法、调用与依赖关系。后端查询层还覆盖邻居、子图、调用路径、影响分析、循环依赖、复杂度、热点、实现关系、字段访问和快照差异等工程问题。

![代码手术刀知识图谱、实体筛选器和关系画布](docs/assets/screenshots/readme-zh-CN/knowledge-graph.png)

### 从理解走向创作

#### Studio：文档、图表与 AI 协作的类型化画布

Studio 在个人空间和 Codeset 项目空间之间切换。Document、Mermaid、D2、Graphviz、PlantUML、Markmap、draw.io 与 Excalidraw 使用各自合适的编辑器和预览器；右侧 AI 面板共享文件上下文、选区引用、快捷修改和任务反馈。

![代码手术刀 Studio、资产树、文档画布和 AI 助手](docs/assets/screenshots/readme-zh-CN/studio.png)

#### Diagram Sets：多引擎图表资产库

图集统一管理多种图表引擎的源文件、渲染结果、标签、版本、可见性与发布状态。图表可以保存 checkpoint、发布到市场、fork、重新索引，也可以继续进入 Studio 编辑或沉淀为 Paradigm。

![代码手术刀图集、多引擎预览和筛选器](docs/assets/screenshots/readme-zh-CN/diagram-sets.png)

#### Articles：把工程材料组织成可检索文档集

Articles 以文档集、主题、标签、来源和可见性组织内容，支持 Markdown 预览、发布、置顶、fork、自动标签与结构提取。文档和 Codeset 笔记共用检索与筛选入口，也能继续提炼为范式。

![代码手术刀文档集、主题、筛选器、文档列表和预览](docs/assets/screenshots/readme-zh-CN/articles.png)

#### Paradigms：把一次成果沉淀成可复用模式

Paradigms 连接 Codeset、Document 与 Diagram。用户可以从已有资产提炼模式、维护版本和关联，也可以把多个范式融合成新的草稿，让项目经验从一次性交付转为可发现、可组合的知识资产。

![代码手术刀范式货架、可复用知识卡片和筛选器](docs/assets/screenshots/readme-zh-CN/paradigms.png)

### 共享、Agent 与运行观测

#### Market：跨资产类型的共享货架

Market 汇集已发布的 Codeset、Diagram、Document 与 Skill，提供统一搜索、类型过滤和排序入口。公开资产可以被查看、复制或 fork，再回到个人工作区继续演进。

![代码手术刀广场中已发布的 Codeset、图表、文档和技能](docs/assets/screenshots/readme-zh-CN/market.png)

#### Tack：Agent 控制台

Tack 是 Agent 运行面的总览，集中展示 Skills、Tools、Memory、Hooks、模型与 Provider 绑定、工具路由和近期变更。它把“Agent 能做什么”和“Agent 实际依赖什么”放在一个可检查的控制面中。

![代码手术刀 Tack 总览中的技能、工具、记忆和 Provider 统计](docs/assets/screenshots/readme-zh-CN/tack-overview.png)

#### Skills：可发现、可复制、可执行的 Agent 能力

Skill 以角色提示、允许工具和行为边界描述一项可复用能力。技能目录支持分类、搜索、详情、复制与执行，并与 Tool、Memory、模型配置及 Agent Session 共同构成运行时。

![代码手术刀技能目录、分类和能力卡片](docs/assets/screenshots/readme-zh-CN/skills.png)

#### Tasks：统一观察分析、生成与 Agent 任务

任务中心聚合 Analysis、Generation、Agent、Profile Card 和 Routine 等任务类型，提供状态、时间、Codeset、语言和 Worker 等筛选维度。失败、排队、运行中和完成不会被压成一个模糊状态。

![代码手术刀任务中心、状态筛选器和任务记录](docs/assets/screenshots/readme-zh-CN/tasks.png)

#### Services：从 API 到 Worker Pool 的健康视图

Services 页面展示 API、PostgreSQL、Redis、Neo4j、MinIO、渲染器、生成 Worker 和多语言分析 Worker 的健康状态，并给出 Prometheus、Grafana、Neo4j Browser 与对象存储等运维入口。

![代码手术刀服务健康页、运行依赖和 Worker Pool](docs/assets/screenshots/readme-zh-CN/services.png)

## 核心能力

| 领域 | 已交付能力 |
| --- | --- |
| Codeset 生命周期 | 创建、ZIP/Git 接入、上传、触发分析、任务查询、可见性与元数据管理 |
| 多语言静态分析 | Go、Java、Rust、TypeScript/JavaScript、C、C++、Python 与多语言 Worker；符号、类型、调用、导入、控制流及扩展分析 |
| 项目理解 | 项目画像、文件树、源码/Markdown 阅读、Outline、代码注释、Cody 问答、生成产物与修订链 |
| 知识图谱 | Graph/Map/Card、搜索、邻居、子图、社区、调用路径、影响、复杂度、耦合、死代码、热点、快照与差异 |
| Studio | 个人/项目空间、文档与图表类型化 Canvas、源文件/Live 视图、AI 修改、批注、协同快照与修订 |
| 图表 | Mermaid、D2、Graphviz、PlantUML、Markmap、draw.io、Excalidraw；版本、缩略图、发布、fork 与检索 |
| 文档 | 文档集、主题与标签、预览、发布、置顶、fork、抽取、自动标签、评论、协作者和修订 |
| Paradigms | 从资产提炼、版本管理、关联、融合草稿、确认与发布 |
| Agent 平台 | Session、步骤、流式输出、取消、Skills、Tools、Memory、Provider、模型绑定、策略和工具路由 |
| Routines | 定时/手动触发、Handler、运行记录、fork 与近期执行 |
| Market | Codeset、Diagram、Document、Skill 的统一发布、发现与复用 |
| 可观测性 | 全局任务中心、服务健康、Worker Pool、Prometheus 指标、Grafana 与结构化日志 |
| API 与 CLI | JWT `/api/v1` API；CLI 覆盖认证、Codeset、上传、分析、图谱与 Job 主链路 |
| 国际化 | 简体中文、繁体中文、英文、日文、韩文与俄文界面资源 |

## 数据、AI 与安全边界

| 数据层 | 存储与用途 | 默认边界 |
| --- | --- | --- |
| 业务与任务状态 | PostgreSQL | 通过 JWT 与领域 API 访问，不由前端直连 |
| 代码与上传对象 | MinIO 或兼容 S3 | 对象存储凭证仅在服务端；浏览器使用受控上传/下载路径 |
| 语义关系 | Neo4j | 由 Graph API 与分析 Worker 写入和查询 |
| 缓存与限流 | Redis | 仅供服务端组件使用；持久任务与事件仍由 PostgreSQL 承载 |
| Agent Memory 与 Session | PostgreSQL + Agent API | Memory、步骤、工具调用和产物可独立检查与删除 |
| LLM Provider | OpenAI-compatible / Claude / Qwen / GLM / MiniMax / custom endpoints | 未配置时 AI 能力明确提示不可用，普通代码与内容模块不依赖 Provider 成功 |
| Web 鉴权 | Bearer JWT | API 前缀统一为 `/api/v1`，不使用跨域 cookie credentials |
| 本地配置 | `.env`（不进入 Git） | 数据库、JWT、对象存储、内部令牌和模型密钥必须由部署者提供 |

## 系统设计

Code Scalpel 是一个 Go + Next.js 的模块化 monorepo。Caddy 或等价 L7 Edge 把 Web、API、SSE 与协同流量分别路由到 Next.js BFF、Gin API 和 Hocuspocus。Gin 负责认证与领域编排；PostgreSQL 同时作为分析与生成 Worker 的持久任务/事件总线。Neo4j 保存语义图谱，MinIO/S3 保存源码与产物，Redis 服务于 API 侧缓存和限流。

![代码手术刀基于源码的系统架构](docs/assets/architecture/system-architecture-zh-CN.png)

### 技术栈

| 层 | 主要技术 |
| --- | --- |
| Web | Next.js 14 App Router、React 18、TypeScript、Tailwind CSS、React Query、Zustand |
| 编辑与渲染 | CodeMirror 6、Monaco、Plate、Excalidraw、Mermaid、D2、Graphviz、PlantUML、Markmap、draw.io |
| 图谱与可视化 | Neo4j、G6、MapLibre、React Flow |
| API | Go 1.25、Gin、GORM、JWT、OpenAPI |
| Worker | Go，以及面向 Java、Rust、TypeScript、C/C++、Python 和多语言分析的独立容器 |
| 数据 | PostgreSQL、Neo4j、Redis、MinIO/S3 |
| 协同与运维 | Hocuspocus/Yjs、Prometheus、Grafana、Docker Compose |

### Monorepo 布局

| 目录 | 职责 |
| --- | --- |
| [`backend/`](backend/) | Gin API、领域服务、分析/生成 Worker、CLI、数据库与部署设施 |
| [`frontend/`](frontend/) | Next.js Web、Studio、Codeset、Graph、Articles、Diagrams、Tack、Tasks 与 Market |
| [`.github/`](.github/) | CI 与仓库自动化 |
| [`scripts/`](scripts/) | monorepo 级维护与校验脚本 |

## 本地运行

### 要求

- Docker Engine + Docker Compose v2；
- Go 1.25.11（本地开发后端时）；
- Node.js 22 与 npm（本地开发前端时）；
- 首次构建完整多语言 Worker 时需要较多磁盘和网络空间。

### 获取代码

```bash
git clone git@github.com:quboliu/code-scalpel.git
cd code-scalpel
make setup
make hooks
```

### 启动后端与依赖

```bash
cp backend/deployments/.env.example backend/deployments/.env
make backend-stack-up
```

后端 API 默认位于 `http://localhost:8080`：

```bash
curl http://localhost:8080/health
curl http://localhost:8080/ready
```

### 启动前端

开发模式：

```bash
make frontend-dev
```

容器模式：

```bash
scripts/compose.sh -f frontend/docker-compose.yml up -d --build
```

前端固定使用 `http://localhost:3000`。开发环境推荐通过 `:8000` 的 Caddy 边缘代理把 Web、API 与协同 WebSocket 收敛到同一 origin。
本地前端命令会把依赖、镜像执行工作区、Next 输出与测试产物保存到 `${HOME}/.local/state/code-scalpel-build/projs/code-scalpel/`；Aranya 源码树不保留兼容软链接。

### 默认本地端口

| 服务 | 端口 |
| --- | --- |
| Web | `3000` |
| API | `8080` |
| Edge proxy | `8000` |
| PostgreSQL | `5433` |
| Neo4j Browser / Bolt | `7474` / `7687` |
| Redis | `6379` |
| MinIO API / Console | `9000` / `9001` |
| Prometheus / Grafana | `9090` / `3001` |

完整部署与配置说明见 [`backend/README.md`](backend/README.md) 和 [`frontend/README.md`](frontend/README.md)。

## 质量门禁

```bash
make check          # 两端快速静态检查与单元测试
make test           # Go 与前端单元测试
make build          # 后端二进制与前端生产构建
make gate           # monorepo 完整推送前门禁
make backend-gate   # Go vet、lint、build、test 与覆盖率门槛
make frontend-gate  # lint、typecheck、OpenAPI 漂移、Vitest、build 与条件式 Studio ST
```

关键约束：

- OpenAPI 路由与生成类型有漂移检测；
- 后端覆盖率有硬门槛；
- 已启用的依赖型测试无法连接真实依赖时必须失败，不得静默跳过；
- Studio 相关改动会触发真实栈 smoke，完整验收可运行 `npm --prefix frontend run test:st`；
- Git pre-push hook 默认执行 monorepo gate。

## 安全与隐私

- 不要提交真实 `.env`、私钥、访问令牌、Provider Key、生产数据库或原始用户 payload；
- 所有外部 API 使用 Bearer token，CORS 不启用 cookie credentials；
- 对外部署前必须替换 compose 示例密码、JWT 密钥、内部令牌和对象存储凭证；
- 发现漏洞时请使用 GitHub Security Advisories 私下报告，不要在公开 Issue 中披露利用细节；
- 第三方组件及素材声明见 [`backend/THIRD_PARTY_NOTICES.md`](backend/THIRD_PARTY_NOTICES.md)。

## 许可证

Code Scalpel 采用 [GNU Affero General Public License v3.0](LICENSE)。如果你修改本项目并通过网络向用户提供服务，需要依照 AGPLv3 向这些用户提供对应版本的完整源代码。第三方依赖与素材仍适用各自许可证。

## 本地 BUILD 路径

所有 Compose 创建/启动操作都通过根 `scripts/compose.sh`，前端通过 `scripts/frontend.sh`。
默认 BUILD 根是 `${XDG_STATE_HOME:-$HOME/.local/state}/code-scalpel-build`，默认项目根是其中的 `projs/code-scalpel`。
可在 Shell 中设置 `export CS_BUILD_ROOT=/绝对路径/BUILD`；所有后续命令继承该设置。
也可指定 `CS_PROJECT_BUILD_ROOT`，但它必须位于 `CS_BUILD_ROOT` 内。
BUILD 与源码工作区必须互不包含；临时文件、持久数据、seed 和密钥仍受项目 BUILD 边界约束。
这些变量必须在调用 wrapper 前导出；不会从 Compose 的 `.env` 改写路径门禁。
已有数据不会自动搬迁。旧环境可显式设置原 BUILD 根继续使用。

源码边界 `CS_WORKSPACE_ROOT` 默认是当前仓库；若有多个相邻 worktree，可显式设为包含它们的工作区。BUILD 必须在该源码边界之外，不能相互包含。后端 `make build` 默认也输出到项目 BUILD 的 `bin/`。

## 图谱项目致谢

- **CodeGraph** 为 Code Scalpel 的符号与关系建模，以及 Agent 先查调用关系、再读源码的检索方式提供了设计参考。图谱由 Code Scalpel 的分析 Worker 构建，Agent 通过 Neo4j 查询。© 2026 Colby Mchenry。[CodeGraph 上游仓库](https://github.com/colbymchenry/codegraph) · [MIT 许可证](https://github.com/colbymchenry/codegraph/blob/main/LICENSE)
- **Understand-Anything** 的部分源码已改编到 Cards 卡片视图，包括主题预设和模糊搜索的字段权重。Cards 将这些仪表盘功能用于展示 Code Scalpel 自己的代码图谱、知识图谱和领域图谱。© 2026 Yuxiang Lin、Infinite Universe, Inc.。[Understand-Anything 上游仓库](https://github.com/Egonex-AI/Understand-Anything) · [MIT 许可证](https://github.com/Egonex-AI/Understand-Anything/blob/main/LICENSE)

<details>
<summary>改编自 Understand-Anything 的代码所适用的 MIT 许可声明</summary>

```text
MIT License

Copyright (c) 2026 Yuxiang Lin
Copyright (c) 2026 Infinite Universe, Inc.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

</details>
