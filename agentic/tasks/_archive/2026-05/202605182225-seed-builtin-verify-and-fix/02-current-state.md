# 02 现状分析 — 现有 seed 链路与前端入口

## 文档信息

- Task ID: 202605182225-seed-builtin-verify-and-fix
- 日期: 2026-05-18

## seed 调用序列（cmd/server/main.go）

```
1. AutoMigrate（pgvector + 全部 model）
2. EnsureDemoUser              → users（demo/admin）
3. EnsureSystemTemplates        → templates（dead code，注释跳过）
4. MigrateDocTemplatesToCollections    → documents（来自 kind=document templates，目前 templates 空所以 no-op）
5. EnsureBuiltinDiagramSetsFromTemplates → diagram_sets（137 张图：77+38+20+2）
6. MigrateMarkdownTemplatesToCollections → documents（10 对 markdown × 2 = 20 篇）
7. BackfillDocumentFrameworks   → documents（增量 backfill framework 字段）
8. EnsureSystemCardDecks        → card_decks（7 张内置卡组）
9. EnsureSystemDiagrams         → diagram_sets（P1 最小集 6 个，与 #5 去重共存）
```

## 各 seed 函数的现状

### EnsureSystemTemplates（dead code）

- 文件: `internal/bootstrap/seed_templates.go:101-122`
- 行为: 仅做 `_ = mermaidFS` 等 dead reference，**不向 templates 表写任何数据**
- 注释: "Diagram templates (kind='diagram') are no longer seeded; they have been migrated to..."
- 当前 templates 表预期: **0 行**

### MigrateDocTemplatesToCollections

- 文件: `internal/bootstrap/migrate_doc_templates.go`
- 行为: 把 `kind='document'` 的 templates 行迁到 documents 表
- 实际效果: 由于 templates 表本就空，**实质 no-op**

### EnsureBuiltinDiagramSetsFromTemplates

- 文件: `internal/bootstrap/migrate_diagram_templates.go`
- 行为: 从 `templates/{d2,graphviz,mermaid,plantuml}/` 读 fixture，逐文件 INSERT 到 diagram_sets
- 幂等键: `(name, source_kind='builtin')`
- fixture 实测计数:
  - d2: 77
  - graphviz: 38
  - mermaid: 20
  - plantuml: 2
  - **合计 137**
- tag 来源: hard-code 在 fixture 旁的 manifest 或注释（具体看代码）

### MigrateMarkdownTemplatesToCollections

- 文件: `internal/bootstrap/migrate_markdown_templates.go`
- 行为: 配对读 `templates/markdown/*.md`（框架）+ `templates/markdown_examples/*.md`（示例），每对插入 2 篇 documents
- fixture 实测计数:
  - markdown/: 10
  - markdown_examples/: 10
  - **合计 documents 行数 ≈ 20**
- 写入位置: demo admin 用户的默认 document_collections.id

### EnsureSystemCardDecks

- 文件: `internal/bootstrap/seed_card_decks.go`
- 行为: 写入 7 张 builtin card_decks
- visibility: system
- 7 张分类:
  - 分析类 5 张: architecture_review / change_impact / onboarding / security_scan / performance_audit
  - 生成类 2 张: gen-document / gen-diagram

### EnsureSystemDiagrams

- 文件: `internal/bootstrap/seed_diagrams.go`
- 行为: P1 最小集，每引擎手写 1 个最小示例
- 计数: 6 个（mermaid/graphviz/d2/plantuml/excalidraw/drawio 之一组合）
- 与 #5 关系: 通过 `(name, source_kind='builtin')` 幂等键共存，名称不重不互覆

## 前端入口与数据源映射

| 路由 | 前端组件 | 调用 API | 实际查表 | 预期可见 builtin 数 |
| --- | --- | --- | --- | --- |
| `/diagram-sets` | `DiagramSetsPage` + `DiagramCard` | `GET /diagrams` | diagram_sets | ~143（137 + 6） |
| `/doc-collections` | `DocCollectionsPage` | `GET /document-collections/:id/documents` | documents | ~20（含 framework 双写） |
| `/analysis-templates` | `AnalysisTemplatesPage` | `api.agent.listCardDecks()` | card_decks | 7（visibility=system） |
| `/graph-templates` | `GraphTemplatesPage` + `TemplateList` | `GET /templates?kind=diagram` | templates | **0**（与现状一致） |

## 已知缺口

- `/graph-templates` 是空壳，但是 **navbar 入口仍可见**，用户点开是个空列表（非 404）
- `templates` 表 + 周边（`template_versions` / `template_extractions` / `document_links` / `codeset_templates`）模型仍存在，相关 API 仍注册，但无数据可消费
- 本任务**不修复**上述缺口（属于融合方案范畴）

## docker 现状

之前任务已彻底清空：
- 项目容器、镜像、命名卷、网络全部删除
- 基础镜像（pgvector / postgres / neo4j / minio / grafana / prometheus / plantuml / alpine 等）保留可复用
- 工作树脏文件: `.gitignore`（新增 `errors/` 一行未提交）

## 验证策略（执行计划）

1. `cd deployments && docker compose up --build -d`
2. 等 `codescalpel-server` 健康（监控容器日志直到看到 seed 完成行）
3. 进 `codescalpel-postgres` 直查 5 张表的计数与样本
4. 通过浏览器/curl 访问 4 个前端入口
5. 二次 `docker compose restart codescalpel-server` 验证幂等
6. 把每步实际执行命令落到 `commands.md`
