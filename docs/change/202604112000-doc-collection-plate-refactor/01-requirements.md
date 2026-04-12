# 需求分析：文档集模块 — 基于 Plate 的 Notion 级编辑体验重构

## 文档信息

- Task ID: `202604112000-doc-collection-plate-refactor`
- 日期: 2026-04-11
- 任务级别: P 级（高风险 — 公共接口变更 + 数据模型变更）
- 原因: 对已交付的 `202604111430-doc-editor-upgrade` 做完全重构

---

## 需求背景

前一轮基于自研 Tiptap 集成的文档编辑器（Task `202604111430-doc-editor-upgrade`）在生产环境出现了页面卡死无法导航的严重问题。根因调查发现是自己手写 Tiptap 插件集成时踩的坑（barrel import / SSR / 扩展初始化顺序 / v3 API 变更等），且修复难度高。

为彻底摆脱这些集成问题并提升产品体验，决定：

1. **完全弃用** 现有的自研 `doc-editor` / `doc-links` / `extraction-viewer` / `codeset-context` 前端组件树
2. **完全弃用** 现有的 `Template` / `TemplateVersion` 作为文档载体的数据模型（保留为图表模板专用）
3. **引入成熟的开源方案** [Plate (udecode)](https://github.com/udecode/plate) 作为新的编辑器基础
4. **重命名** 业务概念 `文档模板` → `文档集`，并参照思源笔记的 `Notebook → Document → Block` 三层结构
5. **保留** 前一轮规划的功能需求（Block 编辑、双链、代码集关联、LLM 模板提取可视化）

### 设计原则

1. **全量重写，不做兼容层** — 旧 `doc-editor` 目录直接删除
2. **尽量用 Plate 官方插件**，只在需求不满足时自定义
3. **使用 Plate UI（基于 shadcn/ui）** — 与项目现有 UI 体系完全一致
4. **React 18 + Next 14 保持不变** — Plate 49 兼容
5. **文档是一等公民** — 文档与模板解耦，文档集内多文档组织

---

## 术语与概念映射

| 旧概念 | 新概念 | 说明 |
|--------|--------|------|
| Template (kind=document) | **DocumentCollection（文档集）** | 顶层容器，类似 SiYuan 的 Notebook |
| TemplateVersion | **Document（文档）** | 文档集内的一篇文档，不再强调版本快照 |
| template_body (Markdown TEXT) | **document.content (Plate JSON)** | Plate 原生 JSON 作为 source of truth |
| (无) | **Document 树形嵌套** | 文档可有父文档（子文档），形成树 |
| Template (kind=diagram) | **保持不变** | Mermaid/Graphviz/D2/PlantUML 模板继续走原路径 |

**重要**：`Template`/`TemplateVersion` 模型本身**保留不删除**，因为它仍然承载图表模板（Mermaid 等）。我们只是新增 `DocumentCollection` / `Document` 两个新模型并让文档类走新路径。

---

## 目标

### 核心目标

1. **Plate-based Block Editor**：基于 Plate 实现 Notion 级编辑体验
   - Slash 命令（Plate `SlashCommand` 插件）
   - 拖拽排序（Plate `DndPlugin` + `BlockSelectionPlugin`）
   - 浮动格式工具栏（Plate `FloatingToolbar`）
   - 块手柄 gutter（Plate `BlockMenuPlugin` / `DragHandle`）
   - 所见即所得渲染
   - 所有基础块类型（段落、H1-H6、列表、任务列表、代码块、表格、引用、分割线、图片、Callout）

2. **文档集与文档层级**
   - 文档集列表页 `/doc-collections`（替代 `/doc-templates`）
   - 文档集详情页：左侧文档树 + 中间编辑区 + 右侧信息面板
   - 文档可嵌套（子文档）
   - 文档集内支持多文档（Tab 化或侧边栏切换，初版用侧边栏）

3. **双链知识网络**
   - `[[文档名]]` 触发搜索弹窗（基于 Plate `MentionPlugin` 配置 `trigger: '[[`'）
   - 反向链接面板
   - 文档关系图谱（继续用 @antv/g6）
   - 链接计数展示

4. **代码集深度关联**
   - 文档与代码集 N:N 绑定（复用现有 `CodesetTemplate` 或新增 `CodesetDocument`）
   - 编辑器内嵌入代码片段（Plate 自定义 element）
   - 侧边栏展示关联代码集

5. **LLM 模板提取可视化**
   - 三种提取类型：结构 / 格式 / 思路
   - 每种提取结果以独立的可视化 React 组件呈现（非编辑器内 block）
   - 提取结果可保存为文档模板（`DocumentTemplate` 新模型，可选）
   - Prompt 预览

### 非目标

- 不做实时多人协同（Plate 支持 Yjs，但本期不启用）
- 不做本地优先 / 离线 / PWA
- 不做版本历史快照（用 Git 风格 diff 复杂度太高，初版省略；后续可加）
- 不做图表模板迁移（Mermaid 等继续走旧路径）
- 不做完整的 SiYuan Protyle 级别（如超级块、嵌入块、属性视图数据库）

---

## 功能需求清单

### 模块一：Block Editor（基于 Plate）

| 能力 | 实现来源 | 优先级 |
|------|---------|--------|
| 段落、H1-H6、粗体/斜体/下划线/删除线/代码 | Plate Core | P0 |
| 无序/有序/任务列表 | Plate List / TodoList | P0 |
| 代码块（语法高亮，lowlight） | Plate CodeBlock | P0 |
| 引用块 Blockquote | Plate Blockquote | P0 |
| 分割线 Hr | Plate Hr | P0 |
| 链接 | Plate Link | P0 |
| 图片（上传 + 粘贴） | Plate Media | P0 |
| 表格（可调整大小） | Plate Table | P0 |
| Slash Command 菜单 | Plate SlashCommand | P0 |
| 拖拽排序 + 块手柄 | Plate Dnd + BlockMenu | P0 |
| 浮动格式工具栏 | Plate FloatingToolbar | P0 |
| 大纲导航（侧边栏） | 自定义（基于 Plate heading 节点） | P1 |
| 字数统计 | 自定义（计算 plain text） | P1 |
| Callout 提示块 | 自定义 Plate element | P1 |
| Toggle 折叠块 | Plate Toggle | P1 |
| 数学公式 | Plate Math | P2 |
| 文字颜色 / 高亮 | Plate Color / Highlight | P2 |
| Markdown 导入/导出 | Plate Markdown | P0（迁移需要） |
| 自动保存 | 自定义 hook | P0 |

### 模块二：文档集管理

| 能力 | 说明 | 优先级 |
|------|------|--------|
| 文档集列表页 | 卡片/列表切换，显示文档数、双链数 | P0 |
| 创建/重命名/删除文档集 | 标准 CRUD | P0 |
| 文档集内多文档 | 侧边栏文档树 | P0 |
| 文档嵌套（子文档） | 拖拽调整层级，面包屑导航 | P1 |
| 文档排序 | 手动拖拽 + 按时间/名称 | P1 |
| 文档图标 emoji | 类似 Notion | P2 |
| 文档集封面图 | 类似 Notion | P2 |

### 模块三：双链知识网络

| 能力 | 实现来源 | 优先级 |
|------|---------|--------|
| `[[` 触发文档搜索 | Plate Mention 自定义 trigger | P0 |
| 双链内联节点渲染 | 自定义 Plate element | P0 |
| 反向链接面板 | 自定义 React 组件 | P0 |
| 出链/入链计数 | 后端 API + 列表页展示 | P0 |
| 链接悬停预览卡片 | 自定义 hover card | P1 |
| 文档关系图谱 | @antv/g6 力导向 | P1 |
| 孤立文档检测 | 后端 API | P2 |
| 未链接提及 | 后端全文匹配 | P2 |
| 链接失效检测 | 后端触发器 | P2 |

### 模块四：代码集深度关联

| 能力 | 说明 | 优先级 |
|------|------|--------|
| 文档-代码集多对多绑定 | 新 `CodesetDocument` 表 | P0 |
| 侧边栏代码集面板 | 复用 `CodesetPanel` 思路重写 | P0 |
| Slash Command 插入代码片段 | 自定义 Plate element + 文件选择器 | P1 |
| 代码嵌入 block 渲染 | 自定义 Plate element，显示文件路径 + 代码 | P1 |
| 双向导航（文档 ↔ 代码集） | UI 链接 | P1 |
| 符号搜索插入 | 后端 context API | P2 |

### 模块五：LLM 模板提取可视化

| 能力 | 说明 | 优先级 |
|------|------|--------|
| 三种提取类型：结构/格式/思路 | 后端 extraction service | P1 |
| 结构提取可视化（可编辑树） | 自定义 React 组件 | P1 |
| 格式提取可视化（规则卡片） | 自定义 React 组件 | P1 |
| 思路提取可视化（流程图） | 自定义 React 组件 | P1 |
| 逐段对比视图 | 自定义 diff 组件 | P2 |
| 保存为文档模板 | 新 `DocumentTemplate` 模型 | P2 |
| Prompt 注入预览 | 自定义 React 组件 | P2 |
| SSE 流式提取进度 | 后端 SSE endpoint | P2 |

---

## 输入输出

### 输入

- 用户在 Plate 编辑器中的编辑操作
- 用户建立的 `[[双链]]` 引用
- 用户选择的关联代码集
- 用户发起的 LLM 提取请求
- LLM 返回的提取结果

### 输出

- 持久化的文档内容（Plate JSON 存 `document.content` + 自动序列化的 Markdown 存 `document.markdown`）
- 文档间的双链关系记录（`document_links` 表）
- 文档-代码集关联记录（`codeset_documents` 表）
- 可视化的 LLM 提取结果（独立 `document_extractions` 表）

---

## 影响范围

### 前端 — 全量新增

- `components/doc-collection/` — 全新目录，替换旧 `doc-editor` / `doc-links` / `codeset-context` / `extraction-viewer`
- `app/(dashboard)/doc-collections/` — 全新路由，替换 `doc-templates`（文档类）
- `lib/api.ts` — 新增 DocumentCollection / Document API 命名空间

### 前端 — 删除

- `components/doc-editor/` — **完全删除**
- `components/doc-links/` — **完全删除**
- `components/codeset-context/` — **完全删除**
- `components/extraction-viewer/` — **完全删除**
- `app/(dashboard)/doc-templates/[templateId]/page.tsx` — 仅保留图表模板分支，重命名到 `doc-templates` 专用

### 后端 — 新增

- `internal/models/document_collection.go`
- `internal/models/document.go`
- `internal/models/codeset_document.go`
- `internal/models/document_extraction.go`
- `internal/models/document_link.go`（重用，source 改指向 document）
- `pkg/api/doccollection/` — 新 package（handler/service/dto）
- `pkg/api/document/` — 新 package
- 数据库迁移 015-019

### 后端 — 修改

- `pkg/api/router.go` — 注册新路由
- `cmd/server/main.go` — AutoMigrate 注册新模型
- `pkg/api/doclink/` — `source_type` 字段从 `template` 改为 `document`（或新表）
- `pkg/api/extraction/` — `source_document_id` 替换 `source_template_id`

### 后端 — 保留

- `Template` / `TemplateVersion` 模型：保留，服务于图表类模板（Mermaid 等）
- `/templates` 路由：保留，但只对图表类 kind 开放
- 图表模板生成链路：完全保留

---

## 约束条件

1. **React 18 + Next 14 不升级**：Plate 49 兼容，但 `plate-template` 官方示例用 Next 16 需要小心适配
2. **shadcn/ui + Tailwind 3 保持**：Plate UI 基于 shadcn，完全对齐
3. **编辑器选型**：**Plate (udecode) 最新稳定版**，基于 Slate.js
4. **SSR 友好**：文档详情页可用 `dynamic import({ ssr: false })` 回避 Slate SSR 问题
5. **双存储**：`document.content`（Plate JSON）为 source of truth；`document.markdown`（序列化 Markdown）用于 Prompt 注入和导出
6. **向后兼容**：旧 `Template` (kind=document) 数据通过脚本迁移到 `DocumentCollection` + `Document`；迁移后旧路径 `/doc-templates/[id]`（文档类）重定向到新路径

---

## 风险点

| 风险 | 影响 | 缓解措施 |
|------|------|----------|
| Plate 与 Next 14 + React 18 的集成坑 | 可能继续遇到 SSR 问题 | 全部编辑器组件用 `dynamic import({ ssr: false })`；小范围先 POC 验证 |
| Slate 学习曲线 | 自定义 element 开发进度慢 | P0 只用官方插件，自定义 element 放 P1+ |
| Plate 依赖体积 | 首屏加载增大 | 动态 import + 只按需引入必要插件 |
| 旧数据迁移 | 文档正文丢失格式 | 用 `plate-markdown` 插件反序列化，迁移脚本先 dry-run |
| 双链 trigger `[[` 冲突 | 可能与 Markdown 表格等冲突 | 通过 `triggerPreviousCharPattern` 精确限定触发时机 |
| 代码嵌入 block 实现复杂 | 进度延迟 | 放 P1，初版只支持静态插入（不跟踪代码变更） |
| 重构期间生产不可用 | 用户无法访问文档 | 新旧路由并存一段时间，数据迁移完成后做开关切换 |

---

## 验收标准

### P0（必须交付）

1. [ ] Plate 编辑器在文档详情页正常加载，**不再出现页面卡死**
2. [ ] Slash 命令、拖拽排序、浮动工具栏、块手柄全部可用
3. [ ] 基础块类型（段落/标题/列表/代码块/引用/分割线/链接/图片/表格）全部可用
4. [ ] 文档集列表页 `/doc-collections` 可访问，可创建/重命名/删除文档集
5. [ ] 文档集详情页左侧文档树可展开、点击切换文档
6. [ ] 支持 `[[` 触发文档搜索弹窗，选择后建立双链
7. [ ] 反向链接面板展示所有引用了当前文档的其他文档
8. [ ] 文档内容自动保存（防抖 + 状态栏指示）
9. [ ] 旧 `Template` (kind=document) 数据迁移脚本可用，迁移后在新路径可查看
10. [ ] **导航不被卡住**：页面渲染失败时（Error Boundary）侧边栏导航仍可用

### P1（争取交付）

11. [ ] 文档树支持嵌套（子文档）
12. [ ] 文档关系图谱（G6）展示文档链接网络
13. [ ] Callout 提示块、Toggle 折叠块
14. [ ] 大纲导航 + 字数统计
15. [ ] 文档-代码集关联 + 侧边栏代码集面板
16. [ ] 三种提取类型的可视化组件（只读版）

### P2（本次不必交付）

17. [ ] LLM 实际调用（对接 Provider）
18. [ ] SSE 流式提取进度
19. [ ] 逐段对比、保存为模板、Prompt 预览
20. [ ] 数学公式、文字颜色、高亮
21. [ ] 孤立文档检测、未链接提及

---

## 与前一轮任务（202604111430）的关系

- **前一轮产出的代码大部分将被删除**（见"前端-删除"清单）
- **前一轮产出的交付文档保留**（作为历史，不删除 `docs/change/202604111430-doc-editor-upgrade/`）
- **前一轮的数据迁移 011-014** 保留（后端表结构可复用：`content_json` 字段、`document_links` 表等均可直接复用或重命名）
- **前一轮的 Phase 5 修复**（AutoMigrate 注册、ErrorBoundary 等）部分思想被继承

本任务结束后：
- `docs/change/202604111430-doc-editor-upgrade/` 将新增一个 `06-superseded-by.md` 指向本任务
- `DocumentCollection` 路径成为文档唯一入口
- `/doc-templates` 路径专用于图表模板
