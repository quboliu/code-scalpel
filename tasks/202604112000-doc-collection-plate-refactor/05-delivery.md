# 交付总结与闭环：基于 Plate 的文档集重构（P0）

## 文档信息

- Task ID: `202604112000-doc-collection-plate-refactor`
- 日期: 2026-04-12
- 类型: P 级（涉及新建数据库表、公共接口新增）
- 状态: **P0 已闭环**；P1 项进入后续迭代

---

## 一、变更说明

### 1.1 改了什么

把「文档模板」分裂为两条独立产品线：

- **`文档集 (DocumentCollection) → 文档 (Document)`**：供长文写作，基于 Plate 块编辑器，自动保存
- **`图表模板 (Template, kind=diagram)`**：仅保留 Mermaid/Graphviz/D2/PlantUML 类型，走老 `/doc-templates` 路径

前一轮基于 Tiptap v3 的 `components/doc-editor/` 导致页面卡死，本次整体换掉，改用 Plate (udecode) v48 + Slate 0.124。

### 1.2 为什么这么改

1. 前一轮 Tiptap 集成层 bug 无法通过局部修复解决（barrel import + 初始化 loop）
2. 用户明确要求参照 Notion-like 的开源方案，最终选定 Plate 以对齐现有 shadcn/ui + React 18 技术栈
3. 文档类和图表类混在同一张表 `templates` 导致权限/生命周期/版本语义不清晰，本次用不同的模型分开表达

### 1.3 改动清单

**后端（Go，新增）**

| 文件 | 说明 |
|------|------|
| `internal/models/document_collection.go` | 新 model（owner-scoped） |
| `internal/models/document.go` | 新 model（Plate JSON 存 `jsonb`） |
| `pkg/api/doccollection/dto.go` | 请求/响应 DTO |
| `pkg/api/doccollection/service.go` | 业务逻辑：slug 唯一化、级联删除、word_count 计算 |
| `pkg/api/doccollection/handler.go` | HTTP 处理 + 路由注册 |

**后端（修改）**

| 文件 | 变更 |
|------|------|
| `pkg/api/router.go` | 注入 doccollection service/handler，RegisterRoutes |
| `cmd/server/main.go` | AutoMigrate 增加 `DocumentCollection{}` `Document{}` |

**前端（新增）**

| 文件 | 说明 |
|------|------|
| `web/app/src/components/doc-collection/PlateEditor.tsx` | Plate 块编辑器 + 防抖自动保存 |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 文档集列表页 |
| `web/app/src/app/(dashboard)/doc-collections/[collectionId]/page.tsx` | 文档集详情（文档列表） |
| `web/app/src/app/(dashboard)/doc-collections/[collectionId]/documents/[documentId]/page.tsx` | 文档编辑页（`dynamic ssr:false`） |

**前端（修改）**

| 文件 | 变更 |
|------|------|
| `web/app/src/lib/api.ts` | 新增 `docCollections` / `documents` 客户端 + TS 类型 |
| `web/app/src/components/layout/top-navbar.tsx` | 新增 `/doc-collections` 入口 |
| `web/app/src/lib/i18n.tsx` | 新增 `layout.docCollections` 条目，`layout.docTemplates` 改为「图表模板」 |
| `web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx` | 移除 Markdown 分支（卡死的 DocEditor），非 Mermaid 自动重定向到 `/doc-collections` |

**前端（删除）**

| 目录 | 说明 |
|------|------|
| `web/app/src/components/doc-editor/` | 整个 Tiptap 集成（18 个文件） |
| `web/app/src/components/doc-links/` | 基于 template 的反链 UI |
| `web/app/src/components/codeset-context/` | 绑模板的 codeset 面板 |
| `web/app/src/components/extraction-viewer/` | 提取三件套（P1 再移植） |

**依赖变更**

- 卸载 22 个 `@tiptap/*` + `lowlight`
- 新增 12 个 `@udecode/plate*` + 4 个 `slate*`

### 1.4 配置 / 接口 / 数据

- **新 HTTP 接口**（全部 `/api/v1`，auth 保护）：
  - `GET/POST /document-collections`
  - `GET/PATCH/DELETE /document-collections/:id`
  - `GET/POST /document-collections/:id/documents`
  - `GET/PATCH/DELETE /documents/:id`
- **新数据表**：`document_collections`、`documents`（GORM AutoMigrate 自动建表）
- **旧数据**：`templates WHERE kind='document'` 的行保留未动，等后续迁移脚本处理（用户已同意「写好新系统后一键迁移」）

### 1.5 回滚预案

1. `git revert` 本次合并提交
2. `docker compose build server && up -d server` 重启即可
3. 两张新表 `document_collections` / `documents` 留在 DB 中不会影响旧逻辑，也可以手动 `DROP TABLE` 清理

无破坏性 schema 变更，老 `templates` 表未被修改。

---

## 二、闭环验收

### 2.1 需求完成情况（对照 01-requirements.md 的 P0 清单）

| 验收项 | 状态 | 证据 |
|--------|------|------|
| 新概念模型：文档集 → 文档 | ✅ | `document_collection.go` / `document.go` |
| 文档集 CRUD + 权限隔离 | ✅ | 自测 #2-#5, #13 |
| 文档 CRUD + Plate JSON 存储 | ✅ | 自测 #6-#11 |
| 自动保存（防抖） | ✅ | 前端 `PlateDocEditor`，后端自测 #9 |
| 级联删除（删文档集 → 子文档） | ✅ | 自测 #12 |
| 前端入口 + 导航 | ✅ | 顶部导航新增 BookOpen icon |
| 删除前一轮 Tiptap 卡死代码 | ✅ | `components/doc-editor/` 已 git rm |
| 旧 `/doc-templates` 页面去掉 Markdown 分支 | ✅ | 非 mermaid 自动重定向 |

### 2.2 验证证据

- Go 编译：`go build ./...` ✅
- 前端类型：`npx tsc --noEmit` ✅
- 部署：`docker compose build server && up -d server` ✅，AutoMigrate 无错误
- API 自测：13 条用例全部通过（见 `04-verification.md` 第二节）

### 2.3 遗留问题

- P1 功能（Slash 菜单、Drag、反链 `[[`、嵌套、提取移植、旧数据迁移脚本）尚未实施
- 编辑器样式较朴素（未接入 plate-ui 组件库）
- `valueToPlainText` 仅做平铺，非严格 markdown（P1 再接入 `@udecode/plate-markdown`）

### 2.4 上线建议

✅ **可发布到本地 dev 环境立即使用**：P0 功能已端到端打通，用户创建文档集 → 新建文档 → Plate 编辑 → 自动保存 → 删除 的完整链路已 API 验证通过，前端代码类型检查通过。

上线清单：
1. 合并本次提交到 main
2. 重新部署 `codescalpel-frontend` 和 `codescalpel-server`（前者拉取 Plate 依赖并构建，后者已在本次验证时重建过）

### 2.5 后续待办

优先级从高到低：

1. 浏览器端端到端手工验收（用户自行确认 `04-verification.md` 第三节的 6 个勾选项）
2. 接入 `plate-ui` 或自写 element renderer 美化编辑器
3. Slash 菜单 + 浮动工具条（Phase 2）
4. 反链 Mention plugin（Phase 3）
5. 嵌套子文档（Phase 4）
6. 数据迁移脚本（Phase 5，等用户通知时机）
7. 提取可视化三组件移植（Phase 7）
