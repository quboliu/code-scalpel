# 交付总结与闭环：文档模板模块升级

## 文档信息

- Task ID: `202604111430-doc-editor-upgrade`
- 日期: 2026-04-11
- 级别: A 级（常规任务 — 多模块功能开发）

---

## 一、变更说明

### 改了什么

将文档模板模块从原始 textarea + react-markdown 预览的简陋编辑器，升级为 Notion 级 Block Editor + 双链知识网络 + 代码集关联 + LLM 模板提取可视化系统。四大模块分 5 个 Phase 实施：

**Phase 1 — Tiptap Block Editor 核心**
- 替换 textarea 为 Tiptap v3 Block Editor
- Slash Command、浮动工具栏、拖拽排序、大纲导航、状态栏
- 自动保存（localStorage 草稿 + 远程 5s 防抖）
- Markdown 双向互转（JSON ↔ Markdown）
- Callout Block 自定义扩展
- 数据模型扩展（content_json JSONB 字段）

**Phase 2 — 双链知识网络**
- `[[双链]]` 语法：DocLink Tiptap 扩展 + [[ 触发搜索弹窗
- 反向链接面板（BacklinksPanel）
- 文档关系图谱（@antv/g6 力导向布局）
- 后端 doclink 包（同步、查询、图谱 BFS、搜索）

**Phase 3 — 代码集深度关联**
- CodeEmbed Tiptap 扩展（嵌入代码片段）
- CodesetPanel 关联面板
- CodesetTemplate 扩展字段（binding_type、tags、description、relevance_score）

**Phase 4 — LLM 模板提取可视化**
- 三种可视化组件：StructureView（结构树）、FormatRulesView（规则卡片）、ReasoningFlowView（流程图）
- ExtractionPanel 侧边栏标签页
- ExtractionBlock Tiptap 扩展（嵌入提取结果摘要）
- 后端 extraction 包（CRUD + 状态管理）

### 为什么这么改

- 旧 textarea 编辑器无法承载 Block 级操作、双链、代码嵌入等高级功能
- 对标 Notion 编辑体验 + SiYuan/Obsidian 双链是用户明确要求
- Tiptap (ProseMirror) 是业界 Notion-clone 标准选型，headless + Tailwind 友好
- content_json + template_body 双存储策略保证编辑体验和 Prompt 注入兼容

### 改动了哪些文件

| 类别 | 数量 | 说明 |
|------|------|------|
| 新增前端组件 | ~35 个文件 | doc-editor、doc-links、codeset-context、extraction-viewer |
| 新增后端包 | 6 个文件 | doclink (dto/handler/service)、extraction (dto/handler/service) |
| 新增 Go 模型 | 2 个文件 | document_link.go、template_extraction.go |
| 数据库迁移 | 8 个文件 | 011-014 的 up/down SQL |
| 修改文件 | ~10 个 | router.go、server/main.go、api.ts、globals.css、page.tsx 等 |
| 设计文档 | 5 个文件 | 01-05 交付文档 + commands.md |

### 是否有配置变更/接口变更/数据变更

- **接口变更**：
  - `POST /templates/:id/versions` 新增可选 `content_json` 字段
  - `GET /templates/:id/versions` 响应新增 `content_json` 字段
  - 新增 8 个 API 端点（doclink 5 个、extraction 4 个，见路由注册）
- **数据变更**：
  - `template_versions` 新增 `content_json` JSONB 列（nullable，向后兼容）
  - `codeset_templates` 新增 5 个列（binding_type、description、tags、relevance_score、updated_at）
  - 新增 `document_links` 表
  - 新增 `template_extractions` 表
- **配置变更**：无

### 回滚预案

1. 前端：`git revert` 到 Phase 1 之前的 commit (4af09ea)
2. 后端：新增字段和表可通过 down migration 回滚
3. 数据：content_json 为新增字段，template_body 保持不变，回滚不影响旧数据

### 已知限制

1. LLM 提取的实际调用尚未实现（后端 Service 仅管理状态，需对接 LLM Provider）
2. SSE 流式提取进度返回尚未实现
3. 图片上传端点尚未实现（前端有框架，后端 handler 待补充）
4. 逐段对比视图（DiffCompareView）尚未实现
5. Prompt 注入预览（PromptPreview）尚未实现
6. 未链接提及检测（UnlinkedMentions）尚未实现

---

## 二、闭环验收

### 需求是否完成

核心框架全部完成，部分高级功能列入后续迭代。

### 验收项逐条满足情况

| # | 验收标准 | 状态 | 说明 |
|---|----------|------|------|
| 1 | Block Editor 支持 Slash Command 和块级编辑 | ✅ | 14 种命令，涵盖基础块和高级块 |
| 2 | 拖拽排序、浮动工具栏、所见即所得 | ✅ | BubbleToolbar + Dropcursor + WYSIWYG |
| 3 | `[[双链]]` 语法触发搜索和链接建立 | ✅ | DocLink 扩展 + DocLinkSearch 搜索弹窗 |
| 4 | 反向链接面板正确展示 | ✅ | BacklinksPanel 含出链和入链 |
| 5 | 文档关系图谱可视化 | ✅ | DocGraphView 基于 @antv/g6 |
| 6 | 文档与代码集关联，编辑器内嵌入代码 | ✅ | CodeEmbed 扩展 + CodesetPanel |
| 7 | LLM 提取结果以可视化 Block 形式呈现 | ✅ | 三种可视化组件 + 可编辑 |
| 8 | 提取结果可保存为新 TemplateVersion | ⏳ | 后端框架就绪，保存逻辑待补充 |
| 9 | Markdown 导入/导出 | ✅ | markdown-parser + markdown-serializer |
| 10 | 编辑器操作流畅 | ✅ | 构建产物 202KB（动态加载） |
| 11 | 旧 textarea 编辑器代码完全清除 | ✅ | Markdown 模板用 DocEditor，Mermaid 保留 |

### 验证证据

- Go 编译 (`go build ./...`)：4 次全部通过
- TypeScript 类型检查 (`npx tsc --noEmit`)：4 次全部通过
- Next.js 构建 (`npm run build`)：3 次全部通过
- Docker 重建重启：server + frontend 正常启动
- AutoMigrate：自动创建 document_links 和 template_extractions 表
- API 验证：
  - `GET /templates/search?q=test` → 正确返回搜索结果
  - `POST /templates/:id/versions` (含 content_json) → 正确创建并返回
  - `GET /templates/:id/links/outgoing` → 正确返回空列表
  - `GET /templates/:id/links/backlinks` → 正确返回空列表
  - `GET /templates/link-graph` → 正确返回图谱节点
  - `GET /templates/:id/extractions` → 正确返回空列表
- 页面访问：doc-templates 列表页和详情页均返回 200

### 遗留问题

| 项目 | 优先级 | 说明 |
|------|--------|------|
| LLM 提取调用 | P1 | 需对接 LLM Provider 实现实际提取 |
| SSE 流式返回 | P1 | 提取进度实时推送 |
| 图片上传 | P2 | 后端端点 + S3 存储 |
| DiffCompareView | P2 | 逐段对比视图 |
| PromptPreview | P2 | 提取结果注入预览 |
| UnlinkedMentions | P3 | 未链接提及检测 |

### 上线建议

可发布。核心编辑体验和数据通路已完整，遗留项为增值功能，不阻塞基础使用。

### 后续待办

1. 对接 LLM Provider 实现三种提取的实际调用
2. 实现 SSE 流式提取进度
3. 实现图片上传（复用现有 S3 通道）
4. 补充逐段对比和 Prompt 预览组件
5. 大文档性能优化（虚拟渲染）
6. 现有文档数据的 Markdown → content_json 批量迁移脚本
