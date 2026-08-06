# 方案设计

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 日期: 2026-05-20

## 一、用户已拍板的决策

1. **详情页编辑模式**：阅读优先 + 编辑切换 —— 默认渲染全文，顶部「编辑」
   按钮切回 Monaco 源码编辑器。
2. **框架/示例合并**：合并为一篇 —— 示例正文作 `markdown`，框架内容入
   `framework` 字段，删除独立「框架」文档。

## 二、整体方案

分三块：数据迁移 + 种子修正（后端） / 浏览页改造 / 详情页改造（前端）。
后端无表结构、无接口变更。

## 三、数据迁移与种子修正

### 3.1 新增合并迁移 `MergeDocFrameworkExample`

文件：`internal/bootstrap/merge_doc_framework_example.go`

逻辑（按 collection 遍历）：

1. 找出所有标题以 ` (示例)` 结尾的文档，取其基名 `base`。
2. 查找同 collection 下标题为 `base + " (框架)"` 的配对文档。
3. 合并：
   - 示例文档为主体（保留其 `id` / `markdown` / `content` / `tags`）。
   - `framework` ← 框架文档的 `markdown`。
   - `attachments` ← 示例 ∪ 框架（示例优先，补齐框架独有键）。
   - `title` ← `base`（去 ` (示例)` 后缀）。
   - `icon` ← `📄`（统一）。
4. 保存示例文档；删除框架文档。
5. 仅有「框架」无「示例」的孤儿：去后缀、`framework` 留空，正文即原框架。

幂等性：合并后标题无后缀，再次运行匹配不到 ` (示例)`，no-op。

### 3.2 修正种子 `migrate_markdown_templates.go`

`MigrateMarkdownTemplatesToCollections` 改为每主题只建 **1 篇**：

- `title` = `meta.Name`（无后缀），`icon` = `📄`。
- `markdown` = 示例内容；`framework` = 框架内容。
- 无示例文件时：`markdown` = 框架内容，`framework` 留空。
- `upsertMarkdownDoc` 增加 `framework` 入参。

### 3.3 启动序列（`cmd/server/main.go`）

在 `MigrateMarkdownTemplatesToCollections` **之前**插入 `MergeDocFrameworkExample`：

- 既有库：先合并 20→10，种子再发现 10 篇均存在 → 跳过。
- 全新库：合并 no-op，种子直接建 10 篇合并文档。

## 四、浏览页改造（`doc-collections/page.tsx`）

参考 HF Papers：卡片网格。

- 顶部：标题「文档集」+ 副标题 + 搜索框 + 「新建文档」按钮。
- 标签筛选条：沿用现有 tag chips。
- 卡片网格（`sm:2 / xl:3` 列），每张卡片：
  - 顶部全文预览区：渲染 `markdown` 前若干行的纯文本摘要（`line-clamp`），
    灰底，模拟 HF 缩略图。
  - 标题（含 icon）。
  - 元信息行：更新时间 · 字数 · 标签。
  - 角标：有 `framework` / 抽取结果时显示小圆点标识。
  - 整卡 `Link` 到详情页；hover 阴影上浮。
- 搜索：前端按标题 / 正文过滤（数据已全量在手）。
- 空态、加载骨架沿用。

## 五、详情页改造（`doc-collections/[documentId]/page.tsx`）

参考 HF 论文详情页：两栏。

- 顶部：面包屑返回「文档集」+ 右侧「阅读 / 编辑」切换 + 保存状态。
- 标题（可点改）+ `TagInput`。
- 主体两栏（`lg:grid-cols-[1fr_360px]`，窄屏纵向堆叠）：
  - **左栏**：
    - 阅读模式（默认）：`ReactMarkdown` 渲染 `markdown` 全文。
    - 编辑模式：现有 `MarkdownSourceEditor`（源码/分屏/预览）。
  - **右栏（常驻功能模块面板）**：新增组件 `DocSideModules.tsx`，
    堆叠 4 张模块卡片：
    1. 框架（读 `framework` 字段，可编辑）
    2. 结构提取（`attachments.structure`，可运行 agent）
    3. 格式规则（`attachments.format`）
    4. 推理流（`attachments.reasoning`）
    每张卡片可折叠 / 展开；展开后预览 + 编辑 + 「运行 agent」。

## 六、组件变更

- 新增 `components/doc-collection/DocSideModules.tsx`：右栏堆叠模块面板。
  复用 `AttachmentsDrawer` 的「预览/编辑/运行 agent」逻辑，但形态从滑出抽屉
  改为常驻堆叠卡片。
- 删除 `components/doc-collection/AttachmentsDrawer.tsx`（被取代）。
- 保留 `MarkdownSourceEditor.tsx`、`TagInput.tsx`。
- `PlateEditor.tsx` 维持现状（本次不动）。

## 七、变更点清单

| 文件 | 变更 |
| --- | --- |
| `internal/bootstrap/merge_doc_framework_example.go` | 新增合并迁移 |
| `internal/bootstrap/migrate_markdown_templates.go` | 种子改为每主题 1 篇 |
| `cmd/server/main.go` | 新增 `MergeDocFrameworkExample` 调用 |
| `web/.../doc-collections/page.tsx` | 改为 HF 风格卡片网格 |
| `web/.../doc-collections/[documentId]/page.tsx` | 改为两栏阅读优先布局 |
| `web/.../components/doc-collection/DocSideModules.tsx` | 新增右栏模块面板 |
| `web/.../components/doc-collection/AttachmentsDrawer.tsx` | 删除 |

## 八、兼容性影响

- 无表结构变更、无对外接口变更。
- 合并后 `documents` 行数减半；任何按 `(框架)`/`(示例)` 标题硬编码的逻辑会失配 ——
  经检索无此类逻辑。
- 用户自建文档：新布局对空 `framework` / `attachments` 自然降级显示空态。

## 九、回滚方案

- 前端：`git revert` 即恢复旧浏览页 / 详情页 / 抽屉。
- 数据：合并迁移会删除「框架」文档。回滚需要时可由种子文件
  （`templates/markdown/*.md` 仍在仓库）重新生成；或发布前对 `documents`
  表做快照备份。详见 04 验证文档记录的备份命令。

## 十、验证方案

- `go build ./...`、前端 Docker 构建。
- 部署后核对：合并迁移日志、`documents` 表 10 行无后缀、`framework` 已填充。
- 浏览页卡片网格渲染；详情页两栏 + 右栏模块；运行一次结构提取。
