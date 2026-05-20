# 03 方案设计 — M7 物理下线 templates 后端资产

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 任务级别: P 级
- 日期: 2026-05-19

## 候选方案对比

| 方案 | 描述 | 取舍 |
| --- | --- | --- |
| A 仅删代码、留 DB 表 | 删 Go 包、保留空表 | 留 DB 垃圾，用户已明确否决 |
| B 代码 + DB 表一次性全删（**选定**） | 删包/模型/旧 bootstrap + DROP 5 表 | 用户选定；5 表 0 行，风险可控 |

## 最终方案（B）

### 删除的 Go 资产

- 包目录：`pkg/api/template`、`pkg/api/extraction`、`pkg/api/doclink`
- 模型：`internal/models/{template,template_version,template_extraction,codeset_template,document_link}.go`
- bootstrap：`internal/bootstrap/migrate_doc_templates.go`

### 裁剪的文件

| 文件 | 改动 |
| --- | --- |
| `internal/bootstrap/seed_templates.go` | 删 `EnsureSystemTemplates`；保留 `ReadDocFrameworkFile` / `DocTemplateRegistry` / embed 变量 |
| `pkg/api/router.go` | 删 template/extraction/doclink 的 import、service、handler、RegisterRoutes |
| `pkg/api/workspace/{service,handler,dto}.go` | 删旧绑定 `ListBindings`/`BindTemplate`/`UnbindTemplate`/`UploadTemplate` + 4 路由 + 相关 DTO/错误 |
| `cmd/server/main.go` | AutoMigrate 删 5 模型（留 `TemplateCategory`）；删 `EnsureSystemTemplates` + `MigrateDocTemplatesToCollections` 调用 |
| `web/app/src/lib/api.ts` | 删 `templates`/`extractions`/doclink/`workspace.*Template*` 命名空间 + 死类型 |

### 删除的前端文件

- `web/app/src/components/templates/template-list.tsx`（孤儿组件）

### 保留（现状分析硬约束）

`template_categories` 表 + `models.TemplateCategory`、`bootstrap/templates/` 目录、
`migrate_diagram_templates.go`、`migrate_markdown_templates.go`、
`migrate_template_to_diagramset_columns.go`、`seed_templates.go` 的活函数。

### DB 变更

新增 bootstrap 迁移 `internal/bootstrap/drop_template_tables.go`，函数
`DropLegacyTemplateTables(db)`，在 `cmd/server/main.go` 的 AutoMigrate **之后**调用
（AutoMigrate 不再含这些模型，不会重建）。idempotent，按外键叶子顺序 DROP：

```sql
DROP TABLE IF EXISTS document_links CASCADE;
DROP TABLE IF EXISTS template_extractions CASCADE;
DROP TABLE IF EXISTS codeset_templates CASCADE;
DROP TABLE IF EXISTS template_versions CASCADE;
DROP TABLE IF EXISTS templates CASCADE;
-- template_categories 不删
```

用 `CASCADE` 兜底外键；5 表 0 行，CASCADE 无数据风险。

## 接口变更

下列 API 端点删除（均已挂 Deprecation 头，Sunset 2026-06-18，无活调用方）：

- `/template-categories`、`/templates`、`/templates/:id/**`
- `/templates/:id/extractions`、`/templates/:id/versions/:vid/extract`
- `/templates/:id/links/**`、`/templates/search`、`/templates/link-graph`
- `GET/POST /projects/:id/workspace/templates`、`DELETE .../templates/:bindingId`、
  `POST .../workspace/upload-template`

## 兼容性影响

- 无外部契约依赖这些端点；前端唯一引用方是孤儿组件
- `diagram_sets` / `documents` / `card_decks` / paper 卡链路完全不受影响

## P 级附加内容

### 风险评估

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| 误删 `template_categories` 致图集崩 | 高 | 现状分析已锁定保留；DROP 脚本显式不含该表 |
| 漏改引用致编译失败 | 中 | `go build ./...` 全量兜底；CI 前本地验证 |
| DROP 顺序错误 | 低 | 用 `CASCADE` + 叶子优先顺序 |
| 前端死命名空间漏删致构建失败 | 中 | `docker compose build frontend` 兜底 |
| bootstrap 误删活种子 | 中 | 现状分析已逐函数判定数据源 |

### 回滚方案

5 表 0 行，回滚成本极低：

1. `git revert` 本任务 commit（恢复模型 + 包 + bootstrap + router + 前端）
2. 模型恢复后，下次 server 启动 AutoMigrate 会按模型重建这 5 张空表
3. `DropLegacyTemplateTables` 随 revert 一并移除，不会再次 DROP
4. 因 0 行，重建后与删除前等价，无数据补偿需求

### 灰度 / 分批发布建议

- 本任务为 dev 环境改动；建议 dev 验证（编译 + 镜像 + API 冒烟）通过后再上 staging
- 生产若有该套接口的历史调用方，先观察 Deprecation 头日志（middleware.Deprecation
  已逐调用 warn）确认无调用方，再发布
- DROP TABLE 不可逆，生产执行前应做一次 `pg_dump` 全库备份

### 监控观察点

- server 启动日志：`DropLegacyTemplateTables` 完成、AutoMigrate 无 panic
- `diagram_sets` 查询正常（外键 `fk_diagram_sets_category` 完好）
- paper 卡生成链路冒烟（建一次 generation run 成功）
- 前端图集/文档集页可正常加载

## 验证方案

1. `go build ./...` 通过
2. `docker compose build server + frontend` 通过
3. 重启 server，看 `DropLegacyTemplateTables` 日志 + `\dt` 确认 5 表已删、
   `template_categories` 仍在
4. `\d diagram_sets` 确认 `fk_diagram_sets_category` 外键完好
5. API 冒烟：`/diagrams`、`/document-collections`、建一次 generation run
