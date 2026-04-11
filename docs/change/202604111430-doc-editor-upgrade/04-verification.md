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

## 四、待 UI 冒烟验证

以下项目需启动 dev 环境后在浏览器中验证：

1. Block Editor 页面加载及基础编辑
2. Slash Command 弹出和执行
3. 浮动工具栏选中文本显示
4. [[ 搜索弹窗触发
5. 大纲面板同步
6. 自动保存状态变化
7. 反向链接面板数据展示

## 五、未执行验证说明

- **集成测试**：需要数据库和前端 dev server 环境
- **冒烟验证**：需要启动 `npm run dev` 在浏览器中操作
- **数据库迁移验证**：需要执行 migrate up 到实际数据库
