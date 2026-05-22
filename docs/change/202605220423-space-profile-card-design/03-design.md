# 详细设计

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22
- 设计主题: 项目 Space 模块与自动生成 `profile-card.md`

## 设计原则

1. `Space` 是项目知识资产空间，不替代源码浏览器。
2. `profile-card.md` 是 Space 中的一份一等文件，不是 Overview 的私有字段。
3. Overview 只读取并渲染 Space 中的 profile 文件，避免内容复制。
4. 生成能力必须通过统一 `skills` 表注册，并在 Agent Workbench 可见。
5. 后台自动触发和用户手动运行共享同一个生成能力。
6. 双语是默认能力，不能作为后续手工补充。
7. 文件预览和编辑必须先保证安全、可回滚、可审计。

## 候选方案对比

| 方案 | 说明 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A. 复用 `documents` 表 | 为每个项目创建 DocumentCollection，Space 文件都存 Document | 改动小，Markdown 编辑可复用 | 图片、CSV、Graphviz 文件语义牵强；项目权限与用户文档集合混杂 | 不采用 |
| B. 复用 `generation_artifacts` | `profile-card.md` 作为 artifact，Overview 读 artifact | 已有版本和报告 | artifact 是生成历史，不适合用户编辑与通用文件空间；Space 文件类型不足 | 不采用 |
| C. 新增项目 Space 文件域 | 新建 project space item/revision 模型，profile 由 skill 生成后写入 Space | 语义清晰，支持多文件类型、编辑、版本、Overview 统一读取 | 需要新增表和 API | 采用 |
| D. 纯对象存储目录 | 所有 Space 文件只存 S3 path，无数据库元数据 | 简单直接 | 权限、索引、版本、Overview 查询、生成状态都难做 | 不采用 |

最终采用方案 C：新增项目 Space 文件域，并让生成 pipeline 把 `profile-card.md` 写入该文件域。

## 总体架构

```text
项目分析成功
  |
  v
Profile Card 触发器
  |
  v
系统 Skill: project_profile_card
  |
  +-- 项目信息 / 最近成功 Job
  +-- 图谱洞察 / 分析快照
  +-- 源码证据检索
  +-- 关键文件与符号抽样
  +-- LLM 生成中英文内容
  +-- 可选图表生成
  |
  v
Space Service 写入 profile-card.md
  |
  +-- Space 页面可见
  +-- Overview 默认渲染
  +-- Agent session 可追溯
```

## 数据模型设计

### `project_space_items`

项目 Space 的当前文件树节点。目录和文件都在这张表中。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid | 主键 |
| `project_id` | uuid | 所属项目 |
| `owner_id` | uuid | 所属用户，便于权限过滤 |
| `parent_id` | uuid nullable | 父目录 |
| `path` | text | 规范化路径，例如 `profile-card.md`、`diagrams/runtime.dot` |
| `name` | text | 文件名或目录名 |
| `item_type` | varchar | `file` / `directory` |
| `file_kind` | varchar | `markdown` / `csv` / `graphviz` / `image` / `svg` / `unknown` |
| `mime_type` | varchar | MIME 类型 |
| `extension` | varchar | 小写扩展名 |
| `storage_backend` | varchar | `inline` / `object` |
| `current_revision_id` | uuid nullable | 当前版本 |
| `source_kind` | varchar | `manual` / `upload` / `generated` / `system` |
| `source_session_id` | uuid nullable | 生成它的 agent session |
| `source_job_id` | uuid nullable | 生成依据的分析 job |
| `source_commit_hash` | varchar nullable | 生成依据的 commit |
| `profile_role` | varchar nullable | `project_profile` 等特殊角色 |
| `metadata` | jsonb | 语言、图表、摘要、标签、生成配置等 |
| `created_by` | uuid | 创建者 |
| `updated_by` | uuid | 最后更新者 |
| `created_at` / `updated_at` / `deleted_at` | timestamp | 审计与软删除 |

建议索引：

- `(project_id, path)` 唯一索引，过滤未删除记录。
- `(project_id, parent_id)` 用于文件树。
- `(project_id, profile_role)` 用于快速获取 `profile-card.md`。
- `(source_session_id)`、`(source_job_id)` 用于追溯。

### `project_space_revisions`

Space 文件版本表。每次保存或生成都创建新 revision。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `id` | uuid | 主键 |
| `item_id` | uuid | 所属文件 |
| `project_id` | uuid | 冗余项目 ID，便于查询 |
| `version_no` | int | 递增版本 |
| `content_text` | text nullable | 小文本内容 |
| `content_variants` | jsonb | 多语言或多表示内容，例如 `{ "zh": "...", "en": "...", "bilingual": "..." }` |
| `object_key` | text nullable | 对象存储路径 |
| `size_bytes` | bigint | 文件大小 |
| `checksum_sha256` | varchar | 内容校验 |
| `encoding` | varchar | `utf-8` / `base64` 等 |
| `change_summary` | text | 保存说明或生成说明 |
| `created_by` | uuid | 创建者 |
| `created_at` | timestamp | 创建时间 |

### `project_space_profile_states`

可选表，用于跟踪每个项目的 profile-card 自动生成状态。也可以放进 `project_space_items.metadata`，但独立表更利于后台调度。

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| `project_id` | uuid | 主键 |
| `profile_item_id` | uuid nullable | 当前 profile 文件 |
| `latest_session_id` | uuid nullable | 最近一次生成 session |
| `latest_source_job_id` | uuid nullable | 最近一次依据的分析 job |
| `latest_commit_hash` | varchar nullable | 最近一次依据的 commit |
| `status` | varchar | `missing` / `queued` / `generating` / `ready` / `failed` |
| `error_message` | text nullable | 失败原因 |
| `generated_at` | timestamp nullable | 最近生成时间 |
| `updated_at` | timestamp | 更新时间 |

## 文件类型矩阵

| 类型 | 扩展名 | 存储 | 预览 | 编辑 | 备注 |
| --- | --- | --- | --- | --- | --- |
| Markdown | `.md`, `.markdown` | inline 优先 | `MarkdownView` | 支持 | fenced 图表沿用现有渲染 |
| CSV | `.csv` | inline 优先 | 表格视图 | 支持 | 使用 RFC 4180 兼容解析，保留原始文本 |
| Graphviz | `.dot`, `.gv` | inline | `GraphRenderer(graphviz)` | 初版只读，可后续编辑 | 可作为独立文件，也可嵌入 Markdown |
| PNG | `.png` | object | 图片预览 | 不支持 | 走签名 URL 或受控下载 |
| JPEG | `.jpg`, `.jpeg` | object | 图片预览 | 不支持 | 走签名 URL 或受控下载 |
| SVG | `.svg` | inline 或 object | 安全图片预览 | 初版不支持 | 禁止直接注入未净化 SVG |

默认限制建议：

- Markdown/CSV/Graphviz/SVG inline 上限：1 MB。
- 图片单文件上限：10 MB。
- 单项目 Space 初始配额：200 MB，可配置。
- 文件名只允许规范相对路径，禁止 `..`、绝对路径、控制字符。

## 后端 API 设计

所有接口沿用项目权限：owner 可读写，public 项目只读可按现有策略开放。

### 文件树与详情

```text
GET /api/v1/projects/:id/space/tree
GET /api/v1/projects/:id/space/items/:itemId
GET /api/v1/projects/:id/space/content?path=profile-card.md&lang=zh
GET /api/v1/projects/:id/space/profile-card?lang=zh
```

`space/profile-card` 是 Overview 的便捷接口，内部仍解析到 `profile-card.md` 的当前 revision。

### 创建、上传、更新

```text
POST /api/v1/projects/:id/space/items
PUT /api/v1/projects/:id/space/content?path=docs/notes.md
POST /api/v1/projects/:id/space/upload-url
POST /api/v1/projects/:id/space/upload-complete
DELETE /api/v1/projects/:id/space/items/:itemId
```

Markdown/CSV 更新请求建议带乐观锁：

```json
{
  "base_revision_id": "uuid",
  "content_text": "...",
  "content_variants": {
    "zh": "...",
    "en": "..."
  },
  "change_summary": "用户编辑"
}
```

若 `base_revision_id` 不是当前版本，返回 409，前端提示用户刷新或另存为新版本。

### 版本与生成状态

```text
GET /api/v1/projects/:id/space/items/:itemId/revisions
POST /api/v1/projects/:id/space/profile-card/regenerate
GET /api/v1/projects/:id/space/profile-card/status
```

`regenerate` 内部调用同一个 `project_profile_card` skill，而不是另起隐藏流程。

## Profile Card 生成能力设计

### Skill 注册

在 `internal/bootstrap/seed_skills.go` 中新增系统 skill：

| 字段 | 建议值 |
| --- | --- |
| `slug` | `project_profile_card` |
| `name` | `项目画像 Profile Card` |
| `category` | `generation` |
| `target_type` | `codeset` |
| `execution_mode` | `strategy` |
| `output_format` | 建议新增 `space_document`；兼容方案为 `artifact` + `persist_space_file` |
| `visibility` | `system` |
| `status` | `active` |
| `icon` | `FileText` 或 `Sparkles` |
| `color` | `emerald` |

该 skill 会通过 `/agent/skills` 出现在 Agent Workbench 的 Skills 或 Workflows 页面。若 Workbench 需要更清晰展示，可在 UI 中将 `output_format = space_document` 的能力标记为“写入 Space”。

### 建议工具步骤

```json
[
  {
    "tool_name": "load_project_profile_inputs",
    "description": "加载项目基本信息、最近成功分析 job、commit hash 和语言信息",
    "args_template": "{\"project_id\":\"{{project_id}}\",\"source_job_id\":\"{{source_job_id}}\"}"
  },
  {
    "tool_name": "load_graph_insights",
    "description": "加载图谱洞察快照",
    "args_template": "{\"project_id\":\"{{project_id}}\",\"source_job_id\":\"{{source_job_id}}\"}"
  },
  {
    "tool_name": "retrieve_evidence",
    "description": "检索关键源码证据与代表性文件",
    "args_template": "{\"project_id\":\"{{project_id}}\",\"source_job_id\":\"{{source_job_id}}\",\"max_files\":12}"
  },
  {
    "tool_name": "generate_profile_card_markdown",
    "description": "生成中英文项目画像 Markdown 内容",
    "args_template": "{\"project_id\":\"{{project_id}}\",\"output_language\":\"bilingual\",\"goal\":\"{{goal}}\"}"
  },
  {
    "tool_name": "persist_space_file",
    "description": "写入或更新 space/profile-card.md",
    "args_template": "{\"project_id\":\"{{project_id}}\",\"path\":\"profile-card.md\",\"profile_role\":\"project_profile\"}"
  },
  {
    "tool_name": "publish_overview_profile",
    "description": "更新项目 profile-card 状态供 Overview 默认展示",
    "args_template": "{\"project_id\":\"{{project_id}}\"}"
  }
]
```

其中 `load_graph_insights`、`retrieve_evidence` 已有相近工具，可优先复用；其余工具需要新增。

### 生成文章结构

`profile-card.md` 的章节骨架固定，具体内容由工具证据和 LLM 填充。建议默认结构：

1. 项目身份卡
   - 项目名称、语言、来源、最近分析时间、commit、分析方式。
2. Executive Summary / 总览摘要
   - 用 3 到 6 段说明项目是什么、解决什么问题、核心能力是什么。
3. On This Page / 本页目录
   - 由 Markdown 标题自动生成或前端生成。
4. 系统分层与模块地图
   - 包/目录层级、核心模块职责、边界说明。
5. 核心运行链路
   - 从入口到关键处理路径，列出调用链和关键文件。
6. 数据与状态流
   - 数据结构、持久化、缓存、外部依赖、对象存储等。
7. 关键接口与工具面
   - HTTP API、CLI、worker、agent tools、后台任务。
8. 架构图与关系图
   - 以内嵌 fenced `graphviz` 或 `mermaid` 形式生成。
9. 复杂度、热点与风险
   - 调用热点、复杂度、耦合、循环依赖、死代码等。
10. 文件与符号索引
    - 关键源码路径、函数、类型、配置文件。
11. 阅读路线
    - 新人从哪些文件开始读，按层级给出顺序。
12. 维护建议与后续问题
    - 可行动的重构建议、验证建议、待确认事项。
13. 生成说明
    - 生成时间、source job、commit、使用工具、AI 生成提示。

### 双语策略

采用“单一逻辑文件，多语言内容变体”的设计：

- Space 中用户看到的文件名仍是 `profile-card.md`。
- 当前 revision 的 `content_variants` 保存：
  - `zh`: 中文 Markdown。
  - `en`: English Markdown。
  - `bilingual`: 双语合并 Markdown，用于下载或无语言偏好时兜底。
- `GET /space/content?path=profile-card.md&lang=zh` 返回中文。
- `GET /space/content?path=profile-card.md&lang=en` 返回英文。
- `GET /space/content?path=profile-card.md&lang=bilingual` 返回双语合并版。
- 前端 Overview 根据 `useI18n().locale` 默认请求 `zh` 或 `en`。

这样既满足“`profile-card.md` 是默认文件”，又避免在一个 Markdown 页面里把中英文混排到难以阅读。

## 自动触发设计

### 触发时机

当项目分析 job 进入 `success` 后：

1. 检查该项目是否已有 `profile-card.md`。
2. 检查最新 profile 的 `source_job_id` 或 `source_commit_hash` 是否等于当前成功 job。
3. 若缺失或过期，则排队运行 `project_profile_card` skill。
4. 生成失败不影响分析 job 成功状态，只更新 profile state 为 `failed`。

### 手动重跑

用户可以从三个入口手动重跑：

- Overview 的 `Regenerate Profile Card` 按钮。
- Space 中 `profile-card.md` 的文件工具栏。
- Agent Workbench 中运行 `project_profile_card` 能力。

三个入口最终都调用同一个 skill，保证审计一致。

## 前端设计

### 项目导航

在 `web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` 新增标签：

```text
Space
路径: /codesets/:id/space
图标: FolderOpen 或 Library
```

注意当前 Files 已使用 `FolderOpen`，Space 可使用 `Library`、`Archive` 或 `NotebookTabs`，避免混淆。

### Space 页面

新增：

```text
web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx
```

布局建议：

- 左侧：文件树、上传按钮、新建文档/CSV。
- 中间：预览/编辑主区域。
- 顶部工具栏：语言切换、预览/编辑切换、保存、历史版本、下载、重命名、删除。
- 右侧可选：文件元数据、生成来源、source job、版本列表。

### 文件预览组件

建议新增统一组件：

```text
web/app/src/components/space/SpaceFileViewer.tsx
web/app/src/components/space/MarkdownSpaceViewer.tsx
web/app/src/components/space/CsvSpaceViewer.tsx
web/app/src/components/space/GraphvizSpaceViewer.tsx
web/app/src/components/space/ImageSpaceViewer.tsx
```

复用：

- Markdown 预览复用 `MarkdownView`。
- Graphviz 预览复用 `GraphRenderer`。
- 图片使用受控 URL，SVG 不直接 `dangerouslySetInnerHTML`。

### Overview 展示

在 `web/app/src/app/(dashboard)/codesets/[id]/page.tsx` 中新增 Profile Card 区域：

- 若 `profile-card.md` ready：渲染当前语言内容。
- 若 generating：显示生成中状态和 session 链接。
- 若 missing 且已有成功分析 job：显示“生成项目画像”按钮。
- 若 failed：显示失败原因、重试按钮、Agent session 链接。
- 若未分析：提示先完成项目分析。

Overview 的 profile 区域应放在统计卡片下方或替代部分当前快速导航，不应被折叠到不可见位置，因为它是默认知识首页。

## API 前端封装

在 `web/app/src/lib/api.ts` 增加：

```ts
space: {
  tree(projectId: string): Promise<SpaceTreeResponse>
  getContent(projectId: string, path: string, lang?: 'zh' | 'en' | 'bilingual'): Promise<SpaceContentResponse>
  getProfileCard(projectId: string, lang?: 'zh' | 'en' | 'bilingual'): Promise<SpaceProfileCardResponse>
  updateContent(projectId: string, path: string, data: UpdateSpaceContentRequest): Promise<SpaceItem>
  createItem(projectId: string, data: CreateSpaceItemRequest): Promise<SpaceItem>
  listRevisions(projectId: string, itemId: string): Promise<SpaceRevision[]>
  regenerateProfileCard(projectId: string, data?: { source_job_id?: string; output_language?: string }): Promise<AgentSessionStart>
  getProfileStatus(projectId: string): Promise<SpaceProfileStatus>
}
```

## 权限与安全

1. 读权限：沿用项目 read 权限；public 项目可读 Space，除非文件 metadata 标记 private。
2. 写权限：仅 owner 或未来协作者角色可写。
3. 路径安全：统一 `CleanSpacePath`，禁止绝对路径、`..`、空段、控制字符。
4. MIME 白名单：服务端依据内容 sniff 与扩展名双重判断。
5. Markdown 安全：继续不启用 raw HTML；如未来启用必须加净化。
6. SVG 安全：禁止 inline 注入未净化 SVG；初版使用 `<img>` 或净化后的安全 SVG。
7. CSV 安全：下载/复制时防公式注入，可对 `=`, `+`, `-`, `@` 开头单元格提示或转义。
8. 对象存储：签名 URL 设置短 TTL，不暴露 bucket 内部路径。

## 与 Agent Workbench 的关系

Agent Workbench 是能力透明入口。实现时必须做到：

1. `project_profile_card` 出现在 `/agent-workbench/skills` 或 `/agent-workbench/workflows`。
2. 卡片说明清楚写明“生成 `space/profile-card.md` 并发布到 Overview”。
3. 详情页展示该能力的工具步骤和输出格式。
4. 运行入口允许用户选择项目、source job、语言模式。
5. 运行后能跳转到 agent session 和生成的 Space 文件。

如果现有 Workbench 只展示 skill 列表，不支持直接选项目运行，则初版至少保证能力可见；后续在 Workbench 增加运行面板。

## 兼容性影响

- 不改变现有 Files 源码浏览接口。
- 不改变现有 Documents 文档集合语义。
- 不改变现有 Artifact 历史页。
- Overview 增加读取 profile-card 的 API；缺失时必须优雅降级。
- 新表通过 AutoMigrate 或明确迁移加入；回滚时需删除新路由和隐藏新 UI。

## 回滚方案

1. 前端隐藏 Space 标签和 Overview Profile Card 区域。
2. 停止分析成功后的 `project_profile_card` 自动触发。
3. 保留 Space 数据表和对象存储数据，不做破坏性删除。
4. 若必须回滚数据库结构，先导出 `project_space_items`、`project_space_revisions`、`project_space_profile_states`，再删除表。
5. 将 `project_profile_card` skill 状态改为 `archived`，Agent Workbench 不再展示。

## 发布与灰度建议

后续实现属于 P 级风险，建议分阶段发布：

1. 阶段 1：只读 Space API + profile-card 手动生成，不自动触发。
2. 阶段 2：Space 页面支持预览，Overview 支持读取 ready 状态。
3. 阶段 3：Markdown/CSV 编辑与版本历史。
4. 阶段 4：分析成功后自动排队生成 profile-card。
5. 阶段 5：Workbench 运行入口与更完整的生成观测。

灰度方式：

- 增加 feature flag：`SPACE_MODULE_ENABLED`、`PROFILE_CARD_AUTOGEN_ENABLED`。
- 先对 demo 用户或指定项目启用。
- 观察 LLM 成本、生成时长、失败率、Overview 加载耗时。

## 监控观察点

- profile-card 生成成功率、失败原因。
- 生成平均耗时、P95 耗时。
- LLM token 消耗与成本。
- Space 文件数量、存储大小、上传失败率。
- Overview profile-card API P95 延迟。
- Markdown 渲染错误、Graphviz 渲染错误。
- CSV 保存冲突次数。

## 验证方案

后续实现必须覆盖：

1. API 单元测试：路径清理、权限、文件类型识别、版本冲突。
2. Service 测试：写入、更新、删除、版本查询、profile 状态切换。
3. Skill 测试：`project_profile_card` 被 seed 到 `skills` 表。
4. 集成测试：分析成功后触发生成并写入 Space。
5. 前端构建：`npm run build`。
6. 浏览器验证：
   - Space 打开 Markdown、CSV、DOT、PNG、JPEG、SVG。
   - Markdown/CSV 编辑保存后刷新仍存在。
   - Overview 默认显示 profile-card。
   - 语言切换后 Overview 内容切换。
   - Agent Workbench 能看到该能力。
7. 症状级证据：
   - Network 中看到 Overview 请求 `/space/profile-card?lang=zh|en`。
   - Space 文件树中有 `profile-card.md`。
   - Agent Workbench skills 列表中有 `project_profile_card`。

## 建议实施顺序

1. 新增 Space 数据模型和 API。
2. 新增前端 API client 与 Space 页面只读预览。
3. 接入 Markdown、CSV、Graphviz、图片预览。
4. 增加 Markdown/CSV 编辑与 revision。
5. 新增 `project_profile_card` 系统 skill 和必要工具。
6. 实现 `persist_space_file` 与 `publish_overview_profile`。
7. Overview 渲染 `profile-card.md`。
8. 分析成功后自动触发 profile-card 生成。
9. 增加 Workbench 运行入口和观测细节。
