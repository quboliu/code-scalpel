# 05 交付总结与闭环 — M7 物理下线 templates 后端资产

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 任务级别: P 级（DB 结构变更 + 公共接口删除）
- 日期: 2026-05-19
- 前置任务: 202605191058、202605192257

## 变更说明

### 改了什么

物理下线已被 diagram-sets + doc-collections 取代的 templates 系统后端资产：
删除 3 个 API 包、5 个模型、1 个一次性迁移 bootstrap、workspace 旧绑定、
前端死命名空间，并 DROP 5 张 0 行的 DB 表。

### 为什么这么改

templates 系统经 202605182307 / 202605191058 / 202605192257 三个任务后已无活
业务引用，残留代码与空表是仓库污染。用户明确要求「代码包 + DB 表一次性全删」。

### 改动的文件

**删除**：
- `pkg/api/template/`、`pkg/api/extraction/`、`pkg/api/doclink/`（9 文件）
- `internal/models/{template,template_version,template_extraction,codeset_template,document_link}.go`
- `internal/bootstrap/migrate_doc_templates.go`
- `web/app/src/components/templates/template-list.tsx`（孤儿组件）

**新增**：
- `internal/bootstrap/drop_template_tables.go`（`DropLegacyTemplateTables`）

**编辑**：
- `internal/bootstrap/seed_templates.go`（裁剪为 markdown embed + Registry + ReadDocFrameworkFile）
- `internal/bootstrap/migrate_markdown_templates.go`（迁入 2 个被复用的辅助函数）
- `pkg/api/router.go`（删 3 包接线）
- `pkg/api/workspace/{service,handler}.go`（重写为纯 diagram-set 绑定）
- `cmd/server/main.go`（AutoMigrate 删 5 模型 + 删旧 bootstrap 调用 + 加 DROP 调用）
- `web/app/src/lib/api.ts`（删 3 命名空间 + workspace 旧绑定 + 10 个死类型）

### 是否有配置/接口/数据变更

| 类别 | 详情 |
| --- | --- |
| DB schema | **有**：DROP `templates` / `template_versions` / `template_extractions` / `codeset_templates` / `document_links`（5 表均 0 行）。`template_categories` 保留 |
| 公共 API | **有**：`/templates`、`/template-categories`、`/templates/**`、`/extractions/**`、`/projects/:id/workspace/templates`、`/upload-template` 全部删除（均已挂 Deprecation 头，无活调用方） |
| 配置 | 不动 |
| 数据 | 5 表 0 行，无数据丢失 |

### 回滚预案

5 表 0 行，回滚成本极低：

1. `git revert` 本任务 commit（恢复模型 + 包 + bootstrap + router + workspace + 前端）
2. 模型恢复后，下次 server 启动 AutoMigrate 按模型重建 5 张空表
3. `DropLegacyTemplateTables` 随 revert 一并移除，不再 DROP
4. 因 0 行，重建后与删除前等价

### 已知限制

- 前端 `GenerationRun.template` / `GenerationTemplateSummary` 与 `studio/runs` 页的
  `run.template?.name` 是前置任务 202605191058 的前端类型未收口遗留，非本任务范围
- `template_categories` 表名/`models.TemplateCategory` 类型名是历史命名债，未改名

## 闭环验收

### 需求是否完成

7 项验收 AC1–AC7 全部 ✅，详见 04-verification.md「综合验收」。

### 验证证据

- 编译：`go build ./...` + `go test`（workspace/bootstrap）通过
- 镜像：`docker compose build server frontend` 通过
- DB：server 重启日志含 `DropLegacyTemplateTables`，`psql` 核对 5 表已删、
  `template_categories` + `fk_diagram_sets_category` 完好
- API 症状级：`/diagrams` 143、`/document-collections` 1、paper 卡在、
  旧 `/templates` + `/template-categories` 返回 HTTP 404
- 生成链路：paper 卡 generation run `2c060802` status=success

### P 级附加 — 监控观察点核对

| 观察点 | 结果 |
| --- | --- |
| server 启动无 panic、DROP 迁移完成 | ✅ |
| `diagram_sets` 外键 `fk_diagram_sets_category` 完好 | ✅ |
| paper 卡生成链路冒烟 | ✅ run 2c060802 success |
| 前端图集/文档集页可加载 | ✅（镜像构建通过 + API 数据源正常） |

### 遗留问题

1. 前端 `GenerationRun.template` 类型遗留（202605191058 范围）
2. `template_categories` → `diagram_set_categories` 改名（独立命名债任务）

### 上线建议

**可发布**：5 表 0 行、编译/镜像/DB/API/生成链路全验证通过。
生产部署前按 03-design P 级要求做一次 `pg_dump` 全库备份（DROP 不可逆）。
灰度：dev（已验证）→ staging → prod。

## 提交记录

- `docs(template): M7 ... 需求/现状/设计`（6601c3c，已 push）
- `refactor(template): M7 物理下线 templates 后端资产 + DROP 5 表`（本 commit）
