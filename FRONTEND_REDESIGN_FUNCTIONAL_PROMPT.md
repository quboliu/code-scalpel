# Code Scalpel 前端全量重设计功能复现 Prompt

下面这份文档是给“下一位负责重做 UI 和交互的 Agent”的工作指令。目标不是复刻当前界面，而是在完全重新设计视觉、布局和交互的前提下，保留当前前端已经承载的所有基础功能、数据契约、路由深链、关键状态和业务闭环。

请把这份文档当作产品功能边界和验收清单。你可以自由设计信息架构、页面层级、导航方式、布局、控件形态、动效、视觉风格和交互细节，但不能删减或改变下面列出的业务能力。

## 最高优先级原则

1. UI 和交互可以大改，但功能不可以缩水。
2. 当前项目是一个代码知识工作台，不是纯展示站点。新设计的第一屏应服务真实工作流，而不是营销页。
3. 后端 API 语义不变。前端必须继续使用现有 API 契约、认证方式、SSE 流式协议和对象 ID 深链。
4. 旧链接必须尽量可用，尤其是代码集、文件路径、行号、Agent 会话、生成 run、artifact、文档和图集详情页。
5. 每个异步能力都必须有 loading、error、empty、success、disabled/pending、retry 或等价状态。
6. 所有 destructive 操作必须有确认或清晰撤销/失败处理，包括删除项目、删除文件、删除文档、删除图集、删除 routine、删除 memory、取消任务等。
7. 中英文切换必须保留，至少覆盖现有所有用户可见模块。
8. 登录态、任务流、编辑器脏状态、保存状态、SSE 中断、并发请求、409 冲突和权限只读状态必须作为功能需求处理，不只是视觉提示。
9. 任何组件重写都不能把当前依赖后端生成的数据写死成 mock 数据；必须保留真实数据接入。
10. 对于当前仍是占位的功能，可以继续作为占位存在，但要保持入口和说明，例如 Workbench Code。

## 产品定位

Code Scalpel 是一个面向代码理解、知识图谱、代码问答、Agent 分析、文档生产和图表资产管理的前端应用。用户的核心对象包括：

- Codeset：一个待分析的代码项目或源码包。
- Analysis Job：对 codeset 运行的知识图谱/静态分析任务。
- Knowledge Graph：代码结构、调用、依赖、领域知识和地图化图谱。
- Source Files：源码树、源码内容、声明、引用、调用关系、文件级图。
- Space：codeset 关联的可编辑工作区文件系统，承载 Markdown、CSV、图表、图片等工作文件。
- Lexicon：从代码图谱抽取的概念词典和符号词典。
- QA：基于代码图谱、向量检索、图查询和工具调用的多轮问答。
- Agent Session：围绕代码、文档、图表或全局问题运行的多步骤 Agent。
- Skill/Deck：可复用的 Agent 策略、命令和工作流模板。
- Document：文档资产，可手写、AI 生成、发布、打标签和绑定写作范式。
- Diagram Set：图表资产，可编辑、版本化、发布、绑定 codeset 或图表范式。
- Workbench：统一创作工作台，包括文档工作台和绘图工作台。
- Market：公开或内置资产市场，可浏览、筛选、预览、fork 或 borrow。
- Tack：Agent 能力配置中心，包括工具、技能、LLM、Memory、Hooks、Workflows。
- Tasks：统一任务观察台，包括 Agent、分析、生成、画像卡、QA、routine 等任务。
- Cody：全局助手，可匿名或登录后使用，并支持上下文引用和命令。

## 技术和运行前提

新设计应继续适配当前技术栈：

- Next.js App Router。
- TypeScript。
- React 18。
- Tailwind 或等价样式系统均可，但不要破坏现有构建。
- TanStack React Query 用于请求、缓存和轮询。
- Zustand 用于登录态、全局任务、Cody 等客户端状态。
- Monaco / CodeMirror / Plate / Excalidraw / Draw.io / Mermaid / D2 / Graphviz / PlantUML / MapLibre / React Flow / YJS 等能力可以重包 UI，但底层能力必须保留。
- API Base 来自 `NEXT_PUBLIC_API_URL`，规范化到 `/api/v1`。
- 本地开发默认后端 API 是 `http://localhost:8080`，前端默认 3000，Hocuspocus 默认 1234，PlantUML 默认 8180。

认证约定：

- JWT 存在 `localStorage` 的 `token`。
- Zustand auth store 也会持久化到 `auth-storage`。
- 需要登录的请求使用 `Authorization: Bearer <token>`。
- SSR 或浏览器不可用时不能直接读取 `localStorage`。
- 401/未登录需要回到登录流程或展示可恢复状态。

## 全局路由要求

可以重新设计导航，但这些路由或等价深链必须保留可访问：

- `/`：公开首页/入口页。
- `/login`：登录。
- `/register`：注册。
- `/codesets`：代码集列表。
- `/codesets/new`：新建 codeset。
- `/codesets/[id]`：codeset 概览。
- `/codesets/[id]/upload`：当前应重定向到概览，上传由概览弹窗承载；新设计也要兼容。
- `/codesets/[id]/graph`：图谱视图，支持 `view=map` 和 `view=cards`。
- `/codesets/[id]/files`：源码浏览器，支持 `path`、`line`、`col` 查询参数。
- `/codesets/[id]/space`：Space 工作区。
- `/codesets/[id]/lexicon`：词典。
- `/codesets/[id]/qa`：代码问答。
- `/codesets/[id]/agent`：Agent 卡片、问答卡、自由 Agent、Memory、历史会话。
- `/codesets/[id]/agent/run/[slug]`：运行某个 skill/deck。
- `/codesets/[id]/agent/decks`：项目内 Deck 管理。
- `/codesets/[id]/analysis`：传统分析面板。
- `/codesets/[id]/query`：图数据库查询台。
- `/codesets/[id]/insights`：图谱洞察。
- `/codesets/[id]/explorer`、`/codesets/[id]/catalog`：旧图谱/目录深链，重设计时可以合并但必须兼容跳转。
- `/codesets/[id]/profile`：性能画像。
- `/codesets/[id]/runs/[runId]`：生成 run 详情。
- `/codesets/[id]/artifacts/[artifactId]`：artifact 详情、下载、反馈、修订。
- `/doc-collections`：文档集合和写作范式。
- `/doc-collections/[documentId]`：文档详情。
- `/diagram-sets`：图集和图表范式。
- `/diagram-sets/[id]`：图集详情/版本编辑。
- `/skills`：技能浏览。
- `/market`：市场。
- `/workbench`：创作工作台首页。
- `/workbench/doc`：文档工作台。
- `/workbench/draw`：绘图工作台。
- `/workbench/code`：Code 工作台占位。
- `/tack`：Tack 概览。
- `/tack/tools`：工具目录。
- `/tack/skills`：技能管理。
- `/tack/llm`：LLM 和路由配置。
- `/tack/memory`：全局 Memory。
- `/tack/hooks`：Hooks。
- `/tack/workflows`：Workflows。
- `/tasks`：任务概览。
- `/tasks/all`：全部任务。
- `/tasks/agent`：Agent 任务。
- `/tasks/services`：服务状态。
- `/tasks/routines`：定时例程。
- `/tasks/routines/[id]`：例程详情和运行记录。

## 全局基础功能

### 登录、注册和会话

必须支持：

- 用户注册。
- 用户登录。
- 获取当前用户 `/me`。
- 登出并清理 token。
- 登录后访问 dashboard 路由。
- 未登录访问 dashboard 路由时重定向到 `/login` 或明确提示。
- 登录成功后恢复业务入口。
- 顶部或全局区域可访问用户菜单和登出。
- 认证失败时清理过期态，避免无限请求。

### 国际化

必须支持：

- `zh` 和 `en` 两种语言。
- 全局语言切换。
- 页面标题、按钮、错误、空状态、任务状态、筛选项、表单标签、提示都应可翻译。
- 日期、相对时间和数字展示应尊重语言环境。

### 全局导航

必须能进入以下一级模块：

- Codesets。
- Docs / Doc Collections。
- Diagrams / Diagram Sets。
- Skills。
- Tack。
- Tasks。
- Market。
- Workbench。

可以改变导航形态，例如 sidebar、command palette、dock、workspace switcher，但必须保证模块可发现。

### 全局 Cody 助手

Cody 是全局助手，不能遗漏。

必须支持：

- 匿名访问时使用 public chat 或 public stream。
- 登录后使用 authenticated chat/stream。
- 多轮 conversation。
- 加载 conversation 列表。
- 选择历史 conversation。
- 删除 conversation。
- 取消正在进行的 session。
- 重试上一条消息。
- 复制当前 conversation transcript。
- 展示用户消息、助手消息、streaming 文本、tool use、tool result、错误和重试。
- 支持最小化/展开或等价的全局可达形态。
- 支持页面上下文 `page_context`。
- 支持结构化 references。
- 支持 `/` command。

Composer 能力必须保留：

- 输入框支持 `@` 触发引用选择。
- 输入框支持 `/` 触发命令选择。
- 引用不作为纯文本留在输入中，而是作为结构化 chips/tray 发送。
- 支持移除已选引用。
- 支持“浏览全部”引用选择。
- 支持内置命令和 skill-backed 命令。
- Skill 命令是 arm-the-turn：选择命令后，下一次普通发送携带 command。
- 需要按页面或目标类型查询 skill commands。
- 引用候选类型至少包括 codeset、diagram_set、document、writing_paradigm、diagram_paradigm、symbol、file、skill_command 等当前已支持的类型。

### 全局异步和错误处理

所有模块必须有：

- Skeleton 或等价 loading。
- Empty state。
- Error state。
- Retry。
- Toast 或内联错误反馈。
- Pending/disabled 状态，防止重复提交。
- 对 409 conflict、source unchanged、space conflict、stale proposal 等可恢复错误做特别处理。
- 对 SSE/stream 中断显示错误，并允许重试或取消。

## Codesets 模块

### Codesets 列表 `/codesets`

必须支持：

- 获取项目列表。
- 搜索项目名称、描述、语言。
- 按语言筛选，未知语言要归类。
- 按 visibility 筛选：public/private。
- 按 source type 筛选：git_url/zip_upload。
- 排序：最近更新、最近创建、名称 A-Z、名称 Z-A。
- grid/list 或等价不同密度视图。
- 视图偏好持久化，现有 key 是 `codesets.view`。
- 移动端或窄屏也能访问筛选项。
- 新建 codeset 入口。
- 加载、错误、空结果状态。

### 新建 Codeset `/codesets/new`

必须支持表单字段：

- name，必填。
- description。
- visibility：private/public。
- source_type：zip_upload/git_url。当前 git 可能是 planned，但字段必须存在。
- language：至少 go/java/rust/python/cpp/c。

提交行为：

- 调用创建项目 API。
- 成功后 invalidate project list。
- 跳转到 `/codesets/:id`。
- 支持取消返回。
- 显示 API 错误。

### Codeset 详情外壳

进入某个 codeset 后必须展示或可访问：

- 项目名称。
- 项目描述。
- language。
- visibility。
- source type。
- updated_at。
- project id。
- 面包屑或等价返回路径。
- Tabs 或等价导航：Overview、Graph、Files、Space、Lexicon、Q&A、Agent Cards、Profile。
- 旧路由 `/analysis` 归到 Agent 或分析区域时要保持激活状态合理。
- Graph 相关旧路由 `/graph`、`/explorer`、`/catalog`、`/query`、`/insights` 必须兼容。
- Immersive/fullscreen 模式：进入沉浸时只显示主内容或等价无干扰模式。

### Codeset 概览 `/codesets/[id]`

必须支持：

- 获取 project。
- 获取 analysis jobs，运行中定时轮询。
- 获取 profile card。
- 获取 artifact/product 生成状态，运行中轮询。
- 运行代码分析。
- 分析选项：
  - language。
  - force。
  - algorithm，Go 至少支持 cha/rta/static/vta。
  - filter_stdlib。
- 如果分析 API 返回 source unchanged 409，需要提示并允许用户确认 force analysis。
- 上传源码入口。
- Product status 面板或等价视图，展示 knowledge_graph、profile、lexicon、diagram 等产品状态。
- 能对单个 product 触发 rerun。
- knowledge_graph 的 rerun 走 layout rebuild。
- 其他 artifact track 走 rerun artifact track。
- 已在生成时遇到 409 already generating 要友好提示。
- Profile card 支持 generate/regenerate。
- Profile card 生成成功后能打开 Space 中的 profile card 文件。
- 统计 jobs：success、running、failed、total。
- 活动时间线：job status、progress、error、time。

Profile Card Reader 必须支持：

- 渲染 Markdown。
- 使用与 Space reader 一致或兼容的内容宽度/留白偏好。
- 从标题提取 outline。
- Outline 可折叠。
- 滚动时追踪 active heading。
- URL hash 同步 heading。
- 检测 diagram fenced blocks。
- 提供 diagram index 和跳转。
- 右侧或等价区域提供 inline QA panel。
- 移动端要能收起 outline/右侧内容。

Inline QA 必须支持：

- 使用全局 task store。
- 调用 `/projects/:id/graph/qa` SSE。
- 与 `/qa` 页面共享或兼容历史。
- Source links 指向 `/codesets/:id/files?path=...&line=...`。

### 源码上传

必须支持：

- 只接受 `.zip`。
- 最大 100MB。
- 流程状态：选择、上传中、确认中、成功、错误。
- 通过 upload-url 获取直传 URL。
- 使用 S3/对象存储直传 PUT。
- 调用 upload-complete 确认。
- 上传中/确认中禁止关闭或必须有明确阻止/确认。
- 成功后刷新项目和 jobs。
- 显示进度或等价状态。

## 图谱模块 `/codesets/[id]/graph`

图谱模块至少包含 Map View 和 Cards View。可以换设计，但两种能力都必须保留。

### Map View

必须支持：

- 请求 map GeoJSON。
- MapLibre 渲染地图。
- 空图提示用户 rebuild layout。
- loading/error/empty overlay。
- 地图 resize 后能正确 fit/zoom。
- package/file/symbol 分层。
- runtime kind 图标或等价标识。
- legend。
- fit all。
- clear highlight。
- Esc 清除选中。
- 根据 viewport 或选中项显示 package/file breadcrumb。
- hover 可识别可点击对象。
- 点击 symbol：
  - 选中实体。
  - 高亮 focus network。
  - 高亮 road segments/relations。
  - 淡化背景。
  - 显示 symbol 详情。
- 右键 symbol：
  - 打开关系菜单。
  - 菜单里只能显示实际存在的 relation types/directions。
  - 可切换关系边。
- 点击 file/building：
  - 显示文件 info panel。
  - 加载 file content。
  - 加载 fileGraph。
- 点击 package/district：
  - 显示 package detail。
  - 显示 package island/spread/cohesion 等指标。
- Info panel 需要覆盖 package/file/symbol 三类详情。
- Info panel 支持 metrics、symbol list、完整文件内容、relation paths。
- 支持刷新 AI map insight，带上当前 entity/content/fileGraph 上下文。
- 支持 close 和 pick symbol。

### Cards View

必须支持：

- 优先使用 native UA code graph。
- 无 native 时 fallback 到 map GeoJSON。
- 可接入 native knowledge graph 和 domain graph。
- loading/error/empty 状态。
- 图模式：structural、domain、knowledge。
- Persona 模式：overview、learn、deep dive。
- 当前 project/layer/package 的标题和元信息。
- Map/Cards 视图切换。
- 模式切换 structural/domain/knowledge。
- history back。
- 返回 overview/packages。
- Detail level 切换：packages/files/symbols，symbol 详情里还要支持 function/method 子切换。
- Diff overlay：
  - 输入 changed files。
  - 应用 diff。
  - 展示 changed/affected counts。
  - clear diff。
- Fit view。
- Node kind quick filters：package/file/symbol/portal/container。
- Command palette。
- Filter panel。
- Export menu。
- Path finder。
- Language menu。
- Theme menu。
- Help。
- Info sidebar：
  - structural/domain/knowledge node detail。
  - open code viewer。
  - focus toggle。
  - reveal related nodes。
- Files sidebar：
  - reveal/open code。
- Trail sidebar：
  - visited selections。
  - clear trail。
- Canvas：
  - React Flow 或等价卡片图。
  - project/layer/package navigation。
  - file/container expansion。
  - zoom auto-expand files and layer containers。
  - node/edge selection。
  - neighbor dimming。
  - search/path/diff/tour highlights。
  - focus view。
- Knowledge canvas 和 Domain canvas。
- Source/model/runtime warning banner。
- Search：
  - 全局搜索。
  - source-aware results。
  - reveal selection/node。
  - copy chat context。
- Path finder：
  - 可选择 structural/knowledge/domain source。
  - 计算 shortest path。
  - reveal path nodes。
  - 如有需要自动切换 graph mode。
- Code viewer：
  - desktop dock 或 mobile modal。
  - 可打开 source。
  - 可展开/折叠/关闭。
- Onboarding/help：
  - 帮助层。
  - 快捷键说明。
  - guided tour。
- Keyboard shortcuts：
  - Escape。
  - Ctrl/Cmd+K command palette。
  - `/` search。
  - Shift+? help。
  - ArrowRight/ArrowLeft tour。
  - d diff。
  - f filter。
  - e export。
  - p path finder。
- Mobile：
  - 有等价移动端 shell。
  - graph/info/files 可切换。
  - 搜索和 drawer 可用。

## 源码浏览器 `/codesets/[id]/files`

必须支持 IDE 式源码浏览。

数据能力：

- 获取 project。
- 获取 file tree。
- 获取 selected file content。
- 获取 declarations。
- Analysis mode 获取 file graph。
- Graph file filter 需要知道图谱内文件路径。
- 支持 URL query：
  - `path`。
  - `line`。
  - `col`。
- 能解析相对/绝对路径并定位文件。
- 没有 path 时自动选择第一个可浏览文件。
- 自动展开选中文件祖先目录。

Tabs：

- 单击打开 preview tab。
- 双击或显式动作 pin tab。
- 关闭当前 tab。
- 关闭其他 tabs。
- 关闭右侧 tabs。
- 关闭全部 tabs。
- tab reorder。
- active tab 同步 URL path。
- 文件被删除或失效时要恢复。

Sidebar views：

- Explorer。
- Symbol Outline。
- Search。

Explorer 必须支持：

- 文件树。
- 树内筛选。
- 图谱文件筛选。
- expand/collapse。
- 单击选择文件。
- 双击 pin。

Header/toolbar 必须支持：

- 返回 codeset。
- 显示 project name。
- Code/Analysis view toggle。
- 亮/暗代码主题，当前 key 是 `files.code-theme`。
- Immersive/fullscreen。
- Open Graph。

Editor 必须支持：

- Monaco 或等价代码浏览器。
- 二进制文件提示。
- truncated 文件提示。
- line highlight。
- cursor position。
- Go to definition。
- Find references。

Analysis View 必须支持：

- 文件级 graph。
- internal/external/edges tabs。
- visible node toggles。
- select all / clear all。
- filter。
- reset default。
- node details。
- edge details。
- graph/table split resize。
- collapse graph。
- collapse table。

Symbol Outline 必须支持分组：

- Package。
- Interface。
- Type。
- Struct。
- Function。
- Method。
- Variable。
- Constant。
- Field。

Outline 行为：

- 点击 symbol 跳转对应行。
- 对支持引用的 symbol 提供 find references。

Search panel 必须支持：

- 输入至少 2 字符后 debounce。
- 并行查 catalog kinds：
  - Function。
  - Method。
  - Type。
  - Struct。
  - Interface。
  - Variable。
  - Constant。
  - Field。
  - Package。
- 结果可跳转 file/line。

References panel 必须支持：

- function/method：callers + callees。
- 非函数：impact readers/writers/direct callers。
- 按文件分组。
- 点击引用跳转。

Command Palette 必须支持：

- Ctrl+Shift+P。
- Toggle sidebar。
- Toggle theme。
- Code/Analysis view。
- Close active/all tabs。
- Quick open。
- Ctrl+P quick-open fuzzy files。
- Ctrl+B toggle sidebar。
- Ctrl+W close tab。
- Ctrl+Tab / Ctrl+Shift+Tab next/prev tab。
- Escape 关闭 palette。

Status bar 必须显示或等价提供：

- file name。
- extension。
- size。
- lines。
- cursor line/col。
- project。

## Space `/codesets/[id]/space`

Space 是 codeset 的可编辑工作区文件系统，不是只读源码浏览器。

必须支持：

- 获取 Space tree。
- 获取 Space file content。
- 自动选择 default path。
- 多 tab。
- tab dirty 状态。
- Ctrl/Cmd+S 保存。
- 保存状态：saving、dirty、saved、error。
- expected revision id 冲突处理。
- `space_conflict` 时刷新并允许重试。
- 文件 rename 后更新相关 tab path。
- 文件 delete 后关闭相关 tab。

左侧 tree 必须支持：

- 上传文件。
- 新建文件。
- 新建目录。
- 重命名。
- 删除。
- 移动/拖拽或等价 move 操作。
- 对 delete 有确认。

上传文件类型至少支持：

- `.md`
- `.markdown`
- `.csv`
- `.dot`
- `.gv`
- `.svg`
- `.png`
- `.jpg`
- `.jpeg`
- `.drawio`
- `.excalidraw`
- `.d2`

Toolbar 必须支持：

- path breadcrumb。
- save button。
- outline toggle。
- markdown/csv mode switch。
- markdown collaboration toggle。
- editor padding slider，现有 key 是 `space.editor.padding-x`。

Markdown editor 必须支持：

- live mode。
- split mode。
- read mode。
- Plate WYSIWYG 或等价 Markdown 编辑。
- MarkdownView reader。
- markdown 和编辑器状态 debounce 同步。
- Heading outline。
- active heading tracking。
- heading jump。
- 可选 YJS/Hocuspocus collaboration。
- collaboration status/peers。

CSV editor 必须支持：

- text source 模式。
- grid 模式。

Diagram editor 必须支持：

- drawio。
- excalidraw。
- d2。
- graphviz/dot。
- 默认 canvas/preview。
- source toggle。
- Draw.io XML 校验。
- Excalidraw JSON 解析。
- D2/Graphviz PreviewPanel。
- Fit 和 100%。
- 图表损坏时显示错误并允许切回 source 修复。

Image/SVG viewer 必须支持：

- 图片预览。
- SVG 预览。
- Unknown file fallback 为 pre/text。

## Lexicon `/codesets/[id]/lexicon`

必须支持：

- Concepts tab。
- Symbols tab。
- Scope levels：project/module/file。
- Scope tree。
- scope counts。
- selected scope ref。
- 搜索 query。
- concept domain filter。
- 分页。
- project preview page size 40。
- expanded project page size 200。
- 非 project scope page size 50。
- 导出 Markdown。
- 导出 CSV。
- 导出文件来自 Space export file，然后浏览器下载。
- Term 字段：
  - term。
  - category。
  - definition。
  - usage。
  - aliases。
  - domain。
  - scope。
  - evidence。
- Evidence links 指向源码文件和行号。
- Symbols mode 使用 symbols markdown/csv exports。
- loading/empty/error 状态。

## Q&A `/codesets/[id]/qa`

必须支持代码问答工作流。

请求/状态：

- 使用全局 `useTaskStore` 或等价共享任务层。
- 调用 `/projects/:id/graph/qa` SSE。
- 问题、history、conversation_id 必须发送。
- 后端首次返回 conversation event 后保存 conversation id。
- conversation id 用于后续多轮。
- 支持 Stop 取消当前任务。
- 取消时 abort SSE。

页面能力：

- 展示能力说明或可发现能力：ReAct Agent、tools、vector search、graph query、multi-turn。
- 示例问题。
- Chat messages。
- 输入框。
- Enter 发送。
- Stop 按钮。
- 错误时 retry。

必须处理 SSE events 或等价数据：

- conversation。
- thinking。
- tool_start。
- tool_result。
- answering。
- delta。
- pipeline。
- retrieval sources。
- graph nodes/edges。
- done。
- error。

Assistant bubble 必须支持展示：

- loading/thinking。
- tool calls，可折叠。
- tool name。
- reasoning。
- status。
- output/error。
- duration。
- Markdown answer。
- Cypher query results table。
- relation graph panel。
- execution chain。
- steps 类型包括 vector、keyword、graph、cypher、llm、rerank、context、tool。
- hits/confidence/duration/detail/total。
- source cards。
- source links 到 `/codesets/:id/files?path=&line=`。
- classified errors：network、timeout、generic。
- token usage。
- Save as Deck。
- Pin to Agent Cards。

Pin 行为：

- 当前实现使用 `localStorage` key `pinned-agent-cards-${projectId}`。
- 重设计可以迁移，但必须保留用户可见的 pin/unpin 能力或兼容旧数据。

## Agent `/codesets/[id]/agent`

必须支持项目内 Agent 能力。

内置策略卡：

- architecture_review。
- change_impact。
- onboarding。
- security_scan。
- performance_audit。

策略卡行为：

- 点击运行 `api.agent.analyze`。
- 配置入口跳转 `/codesets/:id/agent/run/:slug`。
- Code analysis cards 可打开 `/analysis?panel=overview|deps|callers|quality|concurrency|snapshots`。

Pinned Q&A：

- 从本地或迁移后存储读取。
- 展示问答卡。
- 支持 remove。
- 支持 re-ask 跳到 QA。

自由问答/Agent Composer：

- 使用 shared Composer。
- 默认隐式 @codeset 当前项目。
- 支持 @ refs。
- 支持 / commands。
- `/clear` 清除 active sessions 或等价行为。
- 使用真实 UUID conversationId。
- New conversation 清空 conversation identity。
- 调用 `api.agent.ask`，携带 query、references、command、conversationId。

多 session：

- 可以同时运行多个 Agent session。
- 每个 session 独立 SSE。
- 每个 session 注册到全局 task store。
- Session card 支持 collapse。
- 支持 cancel。
- 支持 dismiss。
- 展示 memory recall。
- 展示 ExecutionTimeline。
- 支持 planner steps 和 native tool_use events。
- 支持 text_delta。
- 支持 result。
- 支持 error。
- 支持 artifact link。
- 支持 Save as Deck。

Agent stream events 必须处理：

- step_start。
- step_complete。
- session_done。
- error。
- tool_use。
- tool_result。
- text_delta。
- agent_spawn。
- agent_done。
- context_compact。
- memory_recall。

MemoryPanel：

- list project memories。
- create memory。
- delete memory。

Session history：

- list recent sessions。
- load historical steps/result。

## Agent Run `/codesets/[id]/agent/run/[slug]`

必须支持运行某个 skill/deck。

数据：

- 按 slug 获取 skill/deck。
- 解析 steps。
- 获取可用 diagram sets。
- 获取 diagram set versions。
- 获取 doc collections 和 documents。
- 获取 latest successful analysis job，生成类 deck 可能需要。

配置：

- goal/prompt 必填。
- scope notes 可选。
- output language：zh/en。
- 如果 deck 需要 diagram_set_id：
  - 选择 diagram set。
  - 选择 version。
  - 可选择最多 5 个 reference docs。
- 对 generation decks，如果没有 latest successful analysis job，需要阻止运行并提示。

Preview：

- 可预览 selected diagram set/version。
- 支持 mermaid、graphviz、d2、plantuml。
- 不可渲染时显示 raw template。
- 非 generation deck 显示 strategy steps。

运行：

- 调用 `api.agent.runSkill`。
- 展示 streaming steps/result/error。
- 展示 artifact link。

## Deck Manager `/codesets/[id]/agent/decks`

必须支持：

- 列出 skills/decks。
- 列出 tools。
- 创建新 deck。
- 编辑 owner decks。
- 系统 deck 只读。
- 复制任意 deck。
- 删除 owner deck。
- 运行 deck。
- SkillEditor 多视图或等价编辑方式。
- 支持 SKILL.md frontmatter 序列化/解析字段：
  - name。
  - description。
  - allowed_tools。
  - category。
  - icon。
  - color。
  - execution_mode。
  - output_format。
  - target_type。
  - config。
  - model。
  - prompt/body。

## Analysis `/codesets/[id]/analysis`

这是传统分析面板，不能因为有新版图谱而丢失。

必须支持 panels：

- overview。
- dependencies。
- call chain。
- quality。
- concurrency。
- snapshots。

Overview：

- packages count。
- files count。
- types count。
- functions count。
- top call hotspots。
- top package coupling。

Dependencies：

- 选择 package。
- 展示 imports。
- 展示 imported_by。
- 展示 circular dependencies。

Call Chain：

- 输入 function ID。
- toggle callers/callees。
- max depth 5。
- 表格 function/file/depth。

Quality：

- high complexity functions，默认 min 5 limit 30。
- dead code。
- write conflicts。

Concurrency：

- goroutine launch points。
- launcher -> target file。

Snapshots：

- analysis snapshots table。
- version/status/nodes/edges/added/modified/removed/language。

## Graph Query `/codesets/[id]/query`

必须支持：

- Graph module nav 或等价回到图谱相关页面。
- Text2Cypher：
  - 输入自然语言问题。
  - 调用 graph QA。
  - 如果返回 cypher，填入 console。
  - 如果返回 answer，展示 answer/toast。
- Cypher console。
- Ctrl/Cmd+Enter 运行。
- Clear。
- 示例 queries：
  - node types。
  - top functions by calls。
  - cross-package calls。
  - interface implementations。
  - most imported packages。
- Results table。
- columns/rows/total/duration。
- Copy JSON rows。
- Empty no data state。
- Query history last 10。
- 点击 history restore。
- Clear history。

## Graph Insights `/codesets/[id]/insights`

必须支持：

- Summary stats：
  - packages。
  - functions。
  - methods。
  - calls。
  - references。
  - reads。
  - writes。
- Insight cards：
  - hot packages。
  - hot functions。
  - entry functions。
  - hot files。
- Cross-package calls table。
- Cyclic packages warning/list。
- Loading/error/empty。

## Profile `/codesets/[id]/profile`

必须支持：

- 上传 Go pprof 文件。
- 接受 `.prof`、`.pb.gz`、`.pprof`。
- 调用 profile upload。
- 列出 uploaded profiles。
- 选择 profile。
- Hotspots table：
  - function。
  - flat samples。
  - flat percent。
  - cumulative samples。
  - cumulative percent。
  - heat bar 或等价强度标识。
- Empty state。

## Generation Runs 和 Artifacts

这些页面不一定是主导航，但深链必须保留。

### Run detail `/codesets/[id]/runs/[runId]`

必须支持：

- 获取 generation run。
- 获取当前 project 的 artifacts 列表。
- 展示 run mode、status、diagram_set name 或 target_kind。
- 支持 cancel run，当状态允许。
- 支持 retry run，当状态允许。
- 展示 run 元信息、时间、错误和相关 artifacts。
- Artifact 可点击进入详情。

### Artifact detail `/codesets/[id]/artifacts/[artifactId]`

必须支持：

- 获取 artifact metadata。
- 获取 artifact content。
- 获取 artifact report。
- 获取 feedback list。
- 获取 lineage。
- 下载 artifact。
- 下载 report。
- 展示 parent artifact id。
- 展示 lineage position。
- lineage 中标记 root/latest/current。
- 内容 tab。
- Report tab。
- Feedback tab。
- 提交 feedback：
  - feedback_type：useful、inaccurate、incomplete、broken_format、needs_revision。
  - rating。
  - comment。
- 创建 revision：
  - comment。
- 成功后刷新 feedback/revision 状态。
- 显示 API 错误。

## Document Collections `/doc-collections`

这是文档资产列表和写作范式入口。

必须支持：

- 获取 doc collections。
- 获取默认 collection id。
- 获取 documents。
- 获取 tags。
- 获取 Space 中 promoted/可推广 markdown 文件。
- 创建 document。
- 删除 document。
- pin/unpin document。
- archive document。
- publish/unpublish document。
- 将 Space markdown 文件 promote/open 为 document。
- 搜索。
- 标签筛选。
- source filter：
  - all。
  - builtin。
  - codeset。
- sort：
  - updated。
  - created。
  - words。
  - title。
- grid/list 或等价密度切换。
- 视图偏好持久化，当前 key `doc-collections.view`。
- tag manager。
- articles/templates 两个视图或等价入口。
- 文档卡或行必须展示：
  - title。
  - summary/first paragraph。
  - tags。
  - pinned。
  - visibility/public/private。
  - created/updated。
  - word count。
  - 模块数量。
- 对 delete/archive/publish 有明确反馈。

Tag Manager 必须支持：

- 标签按 count 排序。
- rename tag。
- recolor tag。
- delete tag。
- merge tags。
- color presets 或等价颜色选择。

## Document Detail `/doc-collections/[documentId]`

必须支持：

- 获取 document。
- owner 权限判断。
- read mode。
- edit mode。
- title inline edit。
- title blur 保存。
- title Enter 保存。
- Markdown 编辑保存。
- live markdown 本地状态。
- save status。
- tags 编辑。
- auto tag。
- run extraction：
  - structure。
  - format。
  - reasoning。
- side modules：
  - framework。
  - structure。
  - format。
  - reasoning。
- side module 可以 preview/edit。
- side module blur/Cmd+Enter 保存。
- agent module 支持 run extraction。
- module clear。
- owner 才能编辑。

Document Paradigm Binding 必须支持：

- 获取当前 document template binding。
- 列出 writing paradigms。
- 设置绑定 version。
- 解除绑定。
- upgrade binding。
- 展示当前绑定、上游状态、可升级状态。

## Writing Paradigm Workspace

在文档集合的 templates 视图中必须支持写作范式。

Gallery 必须支持：

- list paradigms。
- search。
- create paradigm。
- open paradigm workbench。
- publish/unpublish。
- 展示 draft/published。
- 展示 unpublished changes。

Workbench 必须支持：

- 新建或编辑 paradigm。
- body markdown。
- schema version。
- version 管理。
- default version。
- source documents picker。
- distill 或从来源文档提炼。
- publish/unpublish/archive。
- owner 和 builtin 权限判断。
- 保存错误处理。

## Workbench `/workbench`

Workbench 首页必须支持：

- 启动入口：
  - New Draw -> `/workbench/draw`。
  - New Doc -> `/workbench/doc`。
  - New Code -> `/workbench/code`。
- 最近打开列表。
- 最近打开来自 Studio/Bucket assets。
- 图表 asset 打开到 `/workbench/draw#load-diagram=<id>` 或兼容 hash。
- 文档 asset 打开到 `/workbench/doc?doc=<id>`。
- 加载/空状态。
- Workbench layout 必须保留 MyBucket/BucketExplorer 或等价资产侧栏能力。

Workbench Code：

- 当前是 placeholder。
- 必须保留入口和占位说明。

## Workbench Doc `/workbench/doc`

这是文档创作工作台。

必须支持：

- 读取 query param `doc`。
- 列出 drafts/documents。
- 自动加载指定 doc 或第一个 doc。
- 新建 draft。
- 加载 draft。
- autosave draft markdown。
- debounce 保存。
- flush pending save。
- save status。
- error state。
- public publish state。
- publish document。
- unpublish document。
- has unpublished changes 状态。
- export to Space。

DocWorkbenchShell 必须支持：

- 文档切换器。
- 新建文档。
- version history。
- publish/unpublish。
- export to Space。
- AI rail toggle。
- main canvas。
- context tray。
- revisions drawer。

DocCanvas 必须支持：

- live preview。
- source markdown。
- reading mode。
- diff review mode。
- 选中文本 Add to Chat。
- readOnly。

AI doc creation 必须支持：

- 输入 goal。
- 支持选区 replace_range。
- 支持 rewrite_document。
- 支持 append_section。
- 支持 replace_section。
- 支持 output_language。
- 支持 source project references。
- 支持 writing paradigm template version。
- 支持 diagram set references。
- 支持 skill command。
- createPlan。
- generatePlan。
- proposal preview。
- proposal summary。
- proposal status。
- accept/apply proposal。
- reject proposal。
- stale proposal guard。
- document switched guard。
- 409 conflict 处理。
- pending proposal 下再次细修时先 reject 旧 proposal。
- 整文细修基于上一次 proposal.preview_markdown。
- replace_range 使用 selection_anchor：
  - selected_text。
  - prefix。
  - suffix。
- 提案 diff 展示。
- DLP、web search、project discover、tool trace 等后端 trace 要能在 UI 中体现。

Revision drawer 必须支持：

- list draft revisions。
- sort newest first。
- 展示 change kind。
- 展示 summary。
- recover revision。
- fork revision。
- loading/error/empty。

## Diagram Sets `/diagram-sets`

图集列表必须支持：

- diagrams/paradigms 两个视图或等价入口。
- 获取 diagram sets。
- 搜索 q。
- engine filter：
  - mermaid。
  - plantuml。
  - graphviz。
  - d2。
  - excalidraw。
  - drawio。
- source kind filter：
  - builtin。
  - user。
  - ai_generated。
- tag filter。
- clear filters。
- total count。
- loading/error/empty。
- reindex diagram set。
- open detail drawer。
- 获取 Space 中图表文件：
  - graphviz。
  - drawio。
  - excalidraw。
  - d2。
  - svg。
- Space diagram files 能跳回对应 codeset Space。

Diagram Detail Drawer 必须支持：

- 查看 diagram metadata。
- owner/can_edit 权限判断。
- 编辑 name。
- 编辑 description。
- 编辑 user tags。
- auto tags 展示。
- static preview，至少 mermaid/graphviz/d2/plantuml 可渲染。
- publish。
- unpublish。
- reindex。
- delete。
- published_version_id 和 latest_version_no 处理。

Tag editor 必须支持：

- user tags 添加。
- user tags 删除。
- auto tags 只读。
- tag lower-case/trim 或等价规范化。

## Diagram Set Detail `/diagram-sets/[id]`

必须支持：

- 获取 diagram。
- 获取 versions。
- 获取 projects。
- 绑定 diagram set 到 codeset。
- 只读 builtin 判断。
- can_edit 判断。
- 根据 engine 选择 renderer/editor。
- 编辑 user source。
- param panel。
- params serialize 到 source preamble。
- create new version：
  - name。
  - template_body。
  - template_format。
  - parameters_schema。
- 保存错误展示。
- 保存成功刷新 diagram 和 versions。
- Restore version 到编辑器。
- version history。
- preview rendered source。
- 支持 mermaid、graphviz、d2、plantuml、excalidraw、drawio 的兼容展示。

## Diagram Paradigm Workspace

图表范式能力必须保留。

必须支持：

- list diagram paradigms。
- create。
- edit。
- create version。
- set default version。
- publish。
- unpublish。
- archive。
- distill。
- fork。
- source diagram picker。
- engine mismatch 校验。
- borrow paradigm。
- 将 public paradigm 绑定到某 diagram set。
- binding status：
  - current。
  - upgrade available。
  - upstream withdrawn。
  - unbound。
- upgrade binding。
- unbind。

## Workbench Draw `/workbench/draw`

这是绘图工作台，功能不能被简化成普通文本框。

支持 engines：

- mermaid。
- plantuml。
- graphviz。
- d2。
- markmap。
- excalidraw。
- drawio。

Engine 分类：

- code engines：源代码编辑 + 预览。
- canvas engines：画布交互编辑，例如 excalidraw/drawio。

必须支持：

- engine selector。
- source editor。
- preview。
- split/source/preview 或等价 view modes。
- canvas change 回写 source。
- templates library。
- insert template，必要时切换 engine。
- zoom in。
- zoom out。
- fit。
- reset/100%。
- viewport state。
- floating source panel。
- copy source。
- right panel / AI panel / library panel 可折叠。
- fullscreen。
- theme。
- layout persistence。
- 读取 hash `#diagram=...` 或兼容加载已保存 diagram。
- 兼容 Workbench 首页的 `#load-diagram=...`。

Server diagram draft 必须支持：

- 默认未命名图。
- 自动创建 draft。
- debounce autosave，当前 1000ms。
- saveNow。
- name edit。
- active diagram id。
- URL hash 替换。
- 判断是否有用户内容，避免空白默认图误保存。
- create diagram set。
- update diagram set。
- save status。
- error state。

Draw AI Chat 必须支持：

- Composer 输入。
- @ references。
- / commands。
- conversation list。
- start new conversation。
- load conversation。
- 本地 chat history。
- 调用 `/draw-agent/chat` SSE。
- 请求携带：
  - prompt。
  - engine。
  - source。
  - active project/diagram id。
  - conversation_id。
  - references。
  - command。
  - paradigm_version_id。
- SSE event 至少处理：
  - text delta。
  - tool use。
  - tool result。
  - source.delta。
  - source.final。
  - error。
- source.delta 可实时进入 editor/canvas。
- source.final 替换最终 source。
- 错误时展示 code/reason/hint/snippet。
- 可 regenerate failed message。
- 可复制用户消息。

Export 必须支持：

- SVG。
- PNG。
- PDF。
- PNG/PDF 基于 SVG 渲染。
- Draw.io 因导出机制特殊，可以提示使用画布内置导出。
- 下载 blob。

Save As / Publish 必须支持：

- 保存为 diagram set。
- 设置名称。
- 设置描述或 tags 如当前 API 支持。
- publish/unpublish。
- version history。
- reindex。

Diagram Library 必须支持：

- 浏览已存在 diagram sets。
- 搜索/筛选。
- 插入 diagram source 到当前画布。
- 对可编辑项进入编辑。
- 对可重建项 reindex。
- thumbnail：
  - builtin 可以直接加载。
  - 非 builtin 需要鉴权获取 blob object URL。
  - thumbnail 失败 fallback 到可渲染 preview 或 placeholder。

## Market `/market`

Market 必须支持：

- 资产类型筛选：
  - all。
  - diagram。
  - document。
  - writing_paradigm。
  - diagram_paradigm。
  - skill 或当前 API 返回的资产类型。
- engine filter，仅对图表类相关类型展示：
  - mermaid。
  - plantuml。
  - graphviz。
  - d2。
  - markmap。
  - excalidraw。
  - drawio。
- tag filter。
- sort：
  - updated_at。
  - forks。
  - title。
- search，debounce 300ms。
- page size 24。
- pagination。
- quick look。
- fork：
  - diagram set 使用 diagramSets.fork。
  - document 使用 documents.fork。
  - diagram paradigm 使用 diagramParadigms.fork。
  - 其他类型按现有 API 分流。
- borrow：
  - diagram paradigm 可打开 borrow dialog。
  - writing paradigm 可打开对应 borrow/source dialog，如当前组件支持。
- private badge。
- loading/error/empty。
- retry。

Quick Look 必须展示：

- 标题。
- 描述/summary。
- kind。
- engine。
- tags。
- visibility。
- updated。
- open/fork/borrow 动作。

## Skills `/skills`

Skills 浏览页必须支持：

- 获取 skills。
- 获取 projects，用 project_id 显示项目名。
- 搜索 name、description、slug。
- category filter：
  - analysis。
  - generation。
  - exploration。
  - custom。
- category counts。
- grid/list。
- grid columns 2/3/4 或等价密度。
- 布局偏好持久化：
  - 新 key `skills.layoutPreference.v2`。
  - 兼容旧 key `skills.layoutMode.v1`。
- Manage skills 跳转 `/tack/skills`。
- Skill detail modal。
- 展示字段：
  - name。
  - description/slug。
  - category。
  - target_type。
  - output_format。
  - execution_mode。
  - steps count。
  - allowed tools count。
  - namespace。
  - project。
  - system/custom。
  - updated_at。

## Tack 模块

Tack 是 Agent 能力配置中心。导航至少包括：

- Overview。
- Tools。
- Skills。
- Workflows。
- Memory。
- LLM。
- Hooks。

### Tack Overview `/tack`

必须汇总：

- tools count。
- skills count。
- workflows count。
- memories count。
- runtime config。
- hooks count。
- token stats。
- generation/embedding configured 状态。
- default provider。
- 快速进入各配置页。

### Tools `/tack/tools`

必须支持：

- list tools。
- tool category。
- tool description。
- parameters schema。
- expand/collapse params。
- stats：
  - call_count。
  - avg_duration_ms。
  - error_count/error rate。
- read-only 标识。
- concurrency-safe 标识。
- 搜索/筛选如当前页面支持。
- loading/error/empty。

### Tack Skills `/tack/skills`

必须支持：

- list skills/decks。
- create skill。
- edit skill。
- copy skill。
- delete owner skill。
- system skill read-only。
- SkillEditor 支持 form 和 markdown。
- target_type、category、output_format、execution_mode、allowed_tools、config、model、steps、prompt。
- 与 `/skills` 的 detail 展示一致但偏管理。

### Tack LLM `/tack/llm`

必须支持运行时配置：

- 获取 agent config。
- 获取 tool routes。
- Generation config：
  - provider。
  - model。
  - base_url。
  - api_key，留空保持 masked。
  - max_tokens。
  - temperature。
  - timeout。
  - context_window_size。
- Embedding config：
  - provider。
  - model。
  - base_url。
  - api_key。
  - dimensions。
  - send_dimensions。
- Provider bindings：
  - 按 component 绑定 provider。
  - 只展示 available providers。
- Tool routes：
  - routable_tools。
  - 每个 tool 选择 provider。
- Feature flags：
  - toggle。
- Token stats。
- Config source 和 updated_at。
- 保存成功/失败提示。

### Tack Memory `/tack/memory`

必须支持：

- list all memories。
- search/filter。
- promote memory。
- delete memory。
- 展示 scope/project/source/updated。

### Tack Hooks `/tack/hooks`

必须支持：

- list hooks。
- update hooks。
- enabled/disabled。
- handler 或 workflow 绑定。
- 保存反馈。

### Tack Workflows `/tack/workflows`

必须支持：

- 工作流/strategy deck 列表。
- 查看配置。
- 创建/编辑/复制/删除 owner workflow。
- system workflow 只读。

## Tasks 模块

Tasks 是统一任务观察台。

任务来源必须汇总：

- Observability overview。
- Observability agent。
- Observability profile-cards。
- Active agent sessions。
- Routine recent runs。
- Frontend task store 中运行中的 QA/agent tasks。

轮询：

- observability 三个端点合计受限，当前策略是各 15s。
- active sessions 当前约 3s。
- 新设计要避免高频打爆后端。

任务 kind 至少包括：

- agent。
- analysis。
- generation。
- profile-card。
- qa。
- routine。

状态 normalization：

- running。
- pending。
- completed。
- failed。
- cancelled。
- stalled。

### Tasks Overview `/tasks`

必须支持：

- running tasks。
- stalled tasks。
- failed count。
- total count。
- kind filters。
- clear filters。
- refresh。
- Task type cards。
- recent tasks。
- TaskRow。
- live agent stream snippet。
- live QA snippet。
- stop 支持可停止任务。

### All Tasks `/tasks/all`

必须支持：

- all tasks list。
- filters：
  - kind。
  - status。
  - language。
  - query。
- URL `kind` 初始过滤。
- counts per status/language/kind。
- clear facets。
- clear all。
- refresh。
- TaskRow showLive。

### Services `/tasks/services`

必须支持：

- 调用 observability get。
- 展示服务状态：
  - up。
  - down。
  - degraded。
- 服务 detail。
- quick links。
- metrics。
- build service URL by host/port。
- refresh。
- loading/error。

### Routines `/tasks/routines`

必须支持：

- list routines。
- active count。
- failing count。
- filters：
  - kind：agentic/handler。
  - origin：system/user/cody。
  - state：enabled/paused/completed。
  - query。
- create routine。
- fork public routine。
- trigger routine。
- pause/enable routine。
- delete routine。
- current user owner/visibility 判断。
- confirm delete。

Create Routine form：

- kind：agentic/handler。
- name。
- prompt。
- handler_key，当 kind=handler 必填。
- schedule_kind。
- schedule_expr，默认 `0 9 * * *`。
- timezone，默认 `Asia/Singapore`。
- list routine handlers。
- submit create。
- error display。

Routine Detail `/tasks/routines/[id]`：

- get routine。
- get last 50 runs。
- 展示 kind、origin、state、schedule、timezone、failures、owner。
- run rows 展示 status、trigger、created/started/finished、error。

## Doc/Diagram/Studio/Bucket 资产能力

即使重做 UI，也要保留资产 API 背后的功能：

- Studio/Bucket assets list。
- Labels CRUD。
- attach/detach labels。
- Market assets list。
- Public documents list。
- Fork public documents。
- Fork diagram sets。
- Fork diagram paradigms。
- Document publish/unpublish。
- Diagram publish/unpublish。
- Asset visibility public/private。
- Thumbnail 和 preview。

## API 能力族清单

新 UI 不需要逐字复制当前 `api.ts`，但必须覆盖以下 API 能力族：

Auth：

- register。
- login。
- me。

Projects/Codesets：

- list。
- get。
- create。
- update。
- delete。
- upload-url。
- direct upload。
- upload-complete。

Jobs：

- create analyze。
- list。
- get。

Graph：

- get。
- communities。
- layout rebuild。
- insights/drilldown。
- catalog summary。
- catalog entities。
- entity relations。
- fileGraph。
- mapInsight。
- query。
- qa。
- qaStream。
- explainStream。
- cfg。
- packageGraph。
- packageStructure。

Graph Analysis：

- packages。
- packageContents。
- entityDetail。
- fileDeclarations。
- imports。
- transitiveDeps。
- circularDeps。
- callers。
- callees。
- callPath。
- callHotspots。
- impact。
- implementations。
- interfacesOf。
- fieldAccess。
- writeConflicts。
- complexity。
- deadCode。
- coupling。
- goroutines。
- snapshots。
- snapshotDiff。

Graph Bookmarks：

- list。
- create。
- update。
- delete。

Files：

- tree。
- content。

Space：

- tree。
- content。
- updateContent。
- createItem。
- mkdir。
- upload。
- rename。
- delete。
- profileCard。
- profileStatus。
- listMyFiles。
- promoteFile。

Routines：

- list。
- get。
- create。
- update。
- remove。
- trigger。
- fork。
- runs。
- recentRuns。
- handlers。

Hooks：

- list。
- update。

Observability：

- overview。
- summary。
- agent。
- profile-cards。

Studio/Bucket：

- list assets。
- labels CRUD。
- attach label。
- detach label。

Market：

- list assets with type/q/engine/tag/sort/page/page_size。

Diagram Sets：

- list。
- get。
- publish。
- unpublish。
- versions。
- getVersion。
- createVersion。
- fork。

Doc Collections：

- list。
- get。
- create。
- update。
- delete。
- listDocuments。
- listTags。
- createDocument。
- updateTag。
- deleteTag。
- mergeTags。

Documents：

- get。
- update。
- delete。
- publish。
- unpublish。
- runExtraction。
- listExtractionWorkflows。
- pin。
- runAutoTag。
- listPublic。
- fork。
- get/set/upgrade template binding。

Doc Creation：

- drafts/documents CRUD。
- revisions。
- proposals。
- recover。
- fork。
- createPlan。
- updatePlan。
- confirmPlan。
- generatePlan。
- presets。
- web search。
- snapshots。
- discover projects。
- applyProposal。
- rejectProposal。
- proposal trace。
- save proposal diagram asset。
- publishDraft to Space。
- DLP scan。
- DLP redact。
- collaborators。
- comments。
- paradigms CRUD。
- paradigm publish/unpublish/archive。
- distill。
- paradigmTurn。

Generation：

- create。
- list。
- get。
- cancel。
- retry。

Artifacts：

- list。
- get。
- getLineage。
- getContent。
- download。
- getReport。
- downloadReport。
- listFeedback。
- createFeedback。
- createRevision。
- runs/status。
- rerunTrack。

Lexicon：

- list。
- paging。
- scope。
- domain。
- q。
- export files。

Profile：

- upload。
- list。
- hotspots。

Workspace:

- diagram-set bindings list。
- bind。
- unbind。

Agent：

- analyze。
- ask。
- getSession。
- getSteps。
- cancel。
- listActiveSessions。
- runSkill。
- skills CRUD。
- copy skill。
- tools。
- tool detail。
- agent tree。
- messages。
- compact。
- save session as skill。
- save QA as skill。
- listSessions。
- project memory CRUD。
- runtime config。
- update LLM config。
- update embedding config。
- flags。
- provider bindings。
- tool routes。
- all memories。
- promote memory。
- delete memory。
- stream SSE。

Cody：

- authenticated chat。
- conversations。
- delete conversation。
- cancel。
- stream。
- publicChat。
- publicStream。
- page_context。
- references。
- command。

Diagram Paradigms and Bindings：

- list。
- get。
- create。
- createVersion。
- setDefault。
- publish。
- unpublish。
- archive。
- distill。
- fork。
- diagram binding get/set/upgrade。

Composer Candidates：

- codeset。
- diagram_set。
- document。
- writing_paradigm。
- diagram_paradigm。
- symbol。
- file。
- skill commands。

## 本地持久化和兼容数据

新设计可以重新规划偏好存储，但必须兼容或迁移这些现有 key：

- `token`：JWT。
- `auth-storage`：auth zustand persistence。
- `codesets.view`：codeset grid/list。
- `doc-collections.view`：document grid/list。
- `skills.layoutPreference.v2`：skills layout。
- `skills.layoutMode.v1`：legacy skills layout。
- `files.code-theme`：源码浏览器主题。
- `space.editor.padding-x`：Space/Markdown reader padding。
- `pinned-agent-cards-${projectId}`：项目 Agent 页 pinned Q&A。
- Draw workbench layout 和 chat history 相关 localStorage，如果重构 key，需要兼容读取旧数据或接受可解释迁移。

## Streaming/SSE 验收点

以下流式体验必须保留：

- Graph QA SSE。
- Agent session SSE。
- Cody stream。
- Draw agent chat SSE。
- Tasks live stream for active agent sessions。

每个 SSE 流必须支持：

- AbortController 或等价取消。
- 网络错误展示。
- 非 2xx 错误展示。
- JSON parse fallback。
- partial chunks 处理。
- done 后状态落定。
- error event 后状态落定。
- 组件 unmount 时清理 reader/controller。
- 同一个任务避免重复连接。

## 权限和只读要求

必须正确处理：

- owner_id 判断。
- can_edit 判断。
- builtin/source_kind builtin 只读。
- system skills/decks 只读。
- public/private visibility。
- published/unpublished 状态。
- has_unpublished_changes。
- owner 才能 edit/delete/publish 私有资产。
- 非 owner 可 fork public 资产。
- upstream withdrawn binding 提示。

## 文件和格式要求

代码文件：

- 源码浏览要处理 text、binary、truncated。

源码上传：

- `.zip`，100MB。

Space 文件：

- Markdown。
- CSV。
- Graphviz/dot。
- SVG。
- PNG/JPG/JPEG。
- Draw.io。
- Excalidraw。
- D2。

Profile：

- `.prof`。
- `.pb.gz`。
- `.pprof`。

Diagram engines：

- mermaid。
- plantuml。
- graphviz。
- d2。
- markmap。
- excalidraw。
- drawio。

Artifact downloads：

- artifact blob。
- report blob。

Diagram exports：

- svg。
- png。
- pdf。

## 非功能验收

必须满足：

- Desktop 和 mobile 都可用。
- 输入框、按钮、tabs、cards、tables 中长文本不能溢出或互相遮挡。
- 表格或图谱数据为空时不要崩溃。
- 后端返回 unknown enum 时要有 fallback。
- 大图谱、大文件、大列表需要避免明显卡死。
- 代码编辑器、图谱、地图、Excalidraw、Draw.io 这些浏览器专用组件必须 client-only/dynamic import，避免 SSR 崩溃。
- URL 参数变化要能驱动页面状态，例如 files 的 path/line/col、market type、workbench doc、draw hash。
- 刷新页面后关键深链能恢复到相同对象。
- 切换 project/document/diagram 时要防 stale response 污染当前页面。
- 修改未保存内容时要显示 dirty/saving/saved/error。
- 任何生成、分析、上传、保存动作重复点击都不能产生无意重复请求。

## 设计自由边界

你可以自由改变：

- 整体视觉风格。
- 页面布局。
- 导航方式。
- 信息架构分组。
- 卡片/列表/面板/抽屉/命令面板的具体形态。
- 图谱的视觉编码。
- 文档/图表编辑器周边工具布局。
- 移动端交互。
- 空状态文案。
- 动画。

你不能改变：

- 对象模型。
- 后端 API 语义。
- 必要路由深链。
- 认证方式。
- 文件格式支持。
- SSE 事件处理能力。
- 创建/编辑/删除/发布/fork/bind/upgrade/导出/下载等业务动作。
- 任务观察和取消能力。
- Agent 多 session 能力。
- Q&A source link 到源码的能力。
- 文档 proposal accept/reject 工作流。
- 图表版本化和范式绑定工作流。

## 建议的实施策略

1. 先保留 API 层、store 层和业务 hook，重做页面结构和组件外观。
2. 先确保所有旧路由返回可用页面，再重排导航。
3. 对复杂页面按功能切片重做：
   - Codesets list/create。
   - Codeset overview/upload/jobs。
   - Files browser。
   - Graph map/cards。
   - Space。
   - QA/Agent。
   - Doc workbench。
   - Draw workbench。
   - Market/Tack/Tasks。
4. 每个切片都要用真实 API 或现有 mock-compatible API 验证 loading/error/empty/success。
5. 对图谱、地图、编辑器、Draw.io、Excalidraw、Monaco 做浏览器截图和交互验证，确认非空白。
6. 最后跑全局深链检查，确保旧链接没有断。

## 最终验收清单

重设计完成后，至少手动验证这些路径：

- 未登录进入 `/codesets` 会回到登录。
- 注册、登录、登出可用。
- `/codesets` 搜索、筛选、排序、视图切换可用。
- `/codesets/new` 能创建项目。
- `/codesets/:id` 能上传 zip、运行分析、看到 jobs 和 product 状态。
- `/codesets/:id/files?path=...&line=...` 能定位文件和行。
- `/codesets/:id/graph?view=map` 有地图或空图提示。
- `/codesets/:id/graph?view=cards` 有图卡或空图提示。
- `/codesets/:id/space` 能新建、编辑、保存、重命名、删除文件。
- `/codesets/:id/lexicon` 能查 concept/symbol 并导出。
- `/codesets/:id/qa` 能流式回答、展示工具、sources、停止任务。
- `/codesets/:id/agent` 能运行策略、多 session、取消、保存 deck、管理 memory。
- `/codesets/:id/analysis` 每个 panel 都能访问。
- `/codesets/:id/query` 能运行 Cypher。
- `/codesets/:id/insights` 能展示 summary。
- `/codesets/:id/profile` 能上传 pprof 并看 hotspots。
- `/doc-collections` 能创建、筛选、管理 tags、publish/unpublish 文档。
- `/doc-collections/:documentId` 能读写、auto tag、run extraction、绑定范式。
- `/workbench/doc` 能新建 draft、autosave、AI 生成 proposal、diff、accept/reject、revision recover/fork、publish。
- `/diagram-sets` 能筛选、打开详情、reindex、publish/unpublish、delete owner diagram。
- `/diagram-sets/:id` 能编辑 source、保存版本、恢复版本、绑定 codeset。
- `/workbench/draw` 能切换 engine、编辑 source/canvas、预览、AI 改图、保存、导出。
- `/market` 能筛选、分页、quick look、fork/borrow。
- `/skills` 能搜索、筛选、grid/list、打开 detail。
- `/tack/tools` 能展开工具参数。
- `/tack/skills` 能创建/编辑/copy/delete owner skill。
- `/tack/llm` 能保存 generation/embedding/provider/tool route/flag 配置。
- `/tack/memory` 能删除/promote memory。
- `/tasks` 能看到运行任务并停止可停止任务。
- `/tasks/all?kind=agent` 能按 kind 初始化筛选。
- `/tasks/services` 能展示服务状态。
- `/tasks/routines` 能创建、触发、暂停/启用、fork、删除 routine。
- `/tasks/routines/:id` 能看到 routine 和 runs。
- `/codesets/:id/runs/:runId` 能 cancel/retry run。
- `/codesets/:id/artifacts/:artifactId` 能看 content/report/lineage，下载，提交 feedback，创建 revision。
- 全局 Cody 能匿名/登录流式聊天、引用上下文、取消、重试、复制 conversation。

这份清单全部通过后，才算“UI 和交互可以自由发挥，但基础功能本身不变”的重设计完成。
