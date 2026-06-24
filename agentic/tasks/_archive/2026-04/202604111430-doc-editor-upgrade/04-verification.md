# 部署与验证：文档模板模块升级 Phase 1-4

## 文档信息

- Task ID: `202604111430-doc-editor-upgrade`
- 日期: 2026-04-11

---

## 一、构建/编译检查

| 检查项 | 状态 | 说明 |
|--------|------|------|
| Go 编译 (`go build ./...`) | ✅ | 全部 4 个 Phase 编译通过 |
| TypeScript 类型检查 (`npx tsc --noEmit`) | ✅ | 零错误（Phase 1 修复了 Tiptap v3 API 变更） |
| Next.js 构建 (`npm run build`) | ✅ | 所有页面构建通过 |

## 二、变更清单验证

### Phase 1: Tiptap Block Editor 核心

| 验证项 | 状态 |
|--------|------|
| Tiptap 23 个扩展包安装 | ✅ |
| 数据库迁移 011: content_json 字段 | ✅ |
| Go model ContentJSON 字段 | ✅ |
| DTO request/response 支持 content_json | ✅ |
| Service CreateVersion 处理 content_json | ✅ |
| TiptapEditor 核心封装 | ✅ |
| BubbleToolbar 浮动格式工具栏 | ✅ |
| SlashCommand / 命令面板 | ✅ |
| EditorToolbar 顶部工具栏 | ✅ |
| OutlinePanel 大纲导航 | ✅ |
| StatusBar 底部状态栏 | ✅ |
| CalloutBlock + callout.ts 扩展 | ✅ |
| useAutoSave 自动保存 hook | ✅ |
| Markdown serializer/parser | ✅ |
| 详情页重写为 DocEditor | ✅ |
| Tiptap CSS 样式 | ✅ |

### Phase 2: 双链知识网络

| 验证项 | 状态 |
|--------|------|
| 数据库迁移 012: document_links 表 | ✅ |
| DocumentLink Go 模型 | ✅ |
| doclink Service (sync/query/graph) | ✅ |
| doclink Handler + 路由注册 | ✅ |
| DocLink Tiptap 扩展 | ✅ |
| DocLinkSearch [[ 搜索弹窗 | ✅ |
| BacklinksPanel 反向链接面板 | ✅ |
| DocGraphView G6 关系图谱 | ✅ |
| 前端 doclinks API | ✅ |

### Phase 3: 代码集深度关联

| 验证项 | 状态 |
|--------|------|
| 数据库迁移 013: codeset_templates 扩展 | ✅ |
| CodesetTemplate model 更新 | ✅ |
| CodeEmbed Tiptap 扩展 | ✅ |
| CodesetPanel 关联面板 | ✅ |

### Phase 4: LLM 模板提取可视化

| 验证项 | 状态 |
|--------|------|
| 数据库迁移 014: template_extractions 表 | ✅ |
| TemplateExtraction Go 模型 | ✅ |
| extraction Service + Handler + 路由 | ✅ |
| StructureView 结构树可视化 | ✅ |
| FormatRulesView 规则卡片可视化 | ✅ |
| ReasoningFlowView 流程图可视化 | ✅ |
| ExtractionPanel 侧边栏 | ✅ |
| ExtractionBlock Tiptap 扩展 | ✅ |
| 前端 extractions API | ✅ |

## 三、回归影响

- Mermaid 图表模板编辑器保持不变（page.tsx 中 isMermaid 分支未改动）
- 现有 API 端点未修改（新增字段 content_json 为可选 nullable）
- 旧数据兼容：无 content_json 时从 template_body 自动 parse Markdown

## 四、实际运行验证（Phase 5）

### Docker 环境验证

| 检查项 | 状态 | 说明 |
|--------|------|------|
| Docker 镜像重建 (server) | ✅ | `docker compose build server` 成功 |
| Docker 镜像重建 (frontend) | ✅ | `docker compose build frontend` 成功 |
| 容器重启 | ✅ | `docker compose up -d server frontend` 无报错 |
| Server 启动 | ✅ | 无 AutoMigrate 错误，正常监听 :8080 |
| Frontend 启动 | ✅ | Next.js Ready in 149ms |

### AutoMigrate 自动建表验证

| 表 | 状态 | 说明 |
|----|------|------|
| document_links | ✅ | 自动创建含 4 个索引 |
| template_extractions | ✅ | 自动创建含 2 个索引 |
| template_versions.content_json | ✅ | GORM 自动添加列 |
| codeset_templates 扩展字段 | ✅ | GORM 自动添加列 |

### API 端点验证

| 端点 | 方法 | 状态 | 验证结果 |
|------|------|------|----------|
| `/templates/search?q=test` | GET | ✅ | 返回匹配模板列表 |
| `/templates/:id/links/outgoing` | GET | ✅ | 返回空列表（预期） |
| `/templates/:id/links/backlinks` | GET | ✅ | 返回空列表（预期） |
| `/templates/link-graph?center_id=...` | GET | ✅ | 返回中心节点 + 空边 |
| `/templates/:id/extractions` | GET | ✅ | 返回空列表（预期） |
| `/templates/:id/versions` (含 content_json) | POST | ✅ | 正确存储并返回 JSON |

### 页面访问验证

| 页面 | 状态 | HTTP 状态码 |
|------|------|-------------|
| `/doc-templates` | ✅ | 200 |
| `/doc-templates/:id` (新建模板) | ✅ | 200 |
| `/doc-templates/:id` (系统模板) | ✅ | 200 |

### content_json 读写验证

- 创建版本时传入 `content_json` (Tiptap JSON) → **成功存储**
- 查询版本时 `content_json` 字段 → **正确返回 489 chars 的 JSON**
- 旧版本（无 content_json）→ **返回 null，前端自动 parseMarkdownToJSON**
