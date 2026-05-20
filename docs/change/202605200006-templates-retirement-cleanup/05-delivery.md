# 05 交付总结与闭环 — templates 下线收尾清理

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 任务级别: P 级（含 DB 表改名）
- 日期: 2026-05-20
- 前置任务: 202605191058、202605192257、202605192312

## 变更说明

### 改了什么

清理 templates 物理下线（202605192312）后的 3 项收尾遗留：

| Todo | 内容 |
| --- | --- |
| Todo1 | 前端 `GenerationRun` / `ArtifactRunSummary` 类型对齐后端 `diagram_set_*`；`GenerationTemplateSummary` 重命名 `GenerationDiagramSetSummary` |
| Todo2 | `template_categories` 表 + `models.TemplateCategory` 改名 `diagram_set_categories` / `DiagramSetCategory` |
| Todo3 | `studio/runs`、`studio/artifacts` 子路由迁出 `/studio/` 路径段，`/studio/` 目录删除 |

### 为什么这么改

templates 系统已物理下线，这 3 项是 202605192312 的 05-delivery 列明的收尾遗留：
前端类型与后端不一致、表名是历史命名债、子路由 URL 仍带已废弃的 `studio` 段。

### 改动的文件

**前端**：
- `web/app/src/lib/api.ts`（`GenerationRun`/`ArtifactRunSummary`/Summary 类型）
- `codesets/[id]/_components.tsx`（原 `studio/_components.tsx`，git mv）
- `codesets/[id]/runs/[runId]/page.tsx`（原 `studio/runs/...`，git mv + 类型）
- `codesets/[id]/artifacts/[artifactId]/page.tsx`（原 `studio/artifacts/...`，git mv）
- `agent/page.tsx`、`agent/run/[slug]/page.tsx`、`tasks/generation/page.tsx`（链接）

**后端**：
- `internal/models/diagram_set_category.go`（原 `template_category.go`，git mv + 改名）
- `internal/models/diagram_set.go`（`Category` 关系类型）
- `internal/bootstrap/rename_template_categories_table.go`（新增 RENAME 迁移）
- `internal/bootstrap/drop_template_tables.go`（注释）
- `cmd/server/main.go`（AutoMigrate + RENAME 调用）

### 是否有配置/接口/数据变更

| 类别 | 详情 |
| --- | --- |
| DB schema | **有**：`template_categories` → `diagram_set_categories`（0 行，外键自动保持） |
| 公共 API | 后端 API 契约不变；前端路由 `/codesets/[id]/studio/{runs,artifacts}/**` → `/codesets/[id]/{runs,artifacts}/**` |
| 前端类型 | `GenerationRun`/`ArtifactRunSummary` 字段名修正为与后端一致（修 bug） |
| 数据 | 无丢失（表 0 行） |

### 回滚预案

- Todo1/Todo3 纯前端：`git revert` 即可
- Todo2 表改名：`git revert` 后需手动反向 `ALTER TABLE diagram_set_categories
  RENAME TO template_categories`（0 行，无数据补偿）

### 已知限制

- observability `template_name` 字段前后端一致、仅命名旧，按非目标未动

## 闭环验收

### 需求是否完成

3 个 Todo 全部完成，AC1–AC6 全 ✅，详见 04-verification.md。

### 验证证据

- 编译：`go build ./...` + `docker compose build server frontend` 通过
- 残留核查：`GenerationTemplateSummary` / `.template?.` / `/studio/` 全部 grep 为空
- DB：server 日志含 `RenameTemplateCategoriesTable`，`psql` 核对表已改名、
  `fk_diagram_sets_category` 自动重指向 `diagram_set_categories`
- API：`/diagrams` 143、paper 卡 generation run `4e45bc58` status=success

### P 级监控观察点核对

| 观察点 | 结果 |
| --- | --- |
| server 启动无 panic、RENAME 迁移完成 | ✅ |
| `diagram_sets` 外键完好 | ✅ |
| paper 卡生成链路冒烟 | ✅ run 4e45bc58 |
| frontend 容器正常 | ✅ Up |

### 遗留问题

无。templates 下线相关的全部收尾遗留已清理完毕。

### 上线建议

**可发布**：编译/镜像/DB/API/生成链路全验证通过。表改名 0 行、低风险。
建议用户浏览器确认新 `/runs`、`/artifacts` 路径可达后发布。
灰度：dev（已验证）→ staging → prod。

## 提交记录

- `refactor(cleanup): templates 下线收尾 — 前端类型收口 + 表改名 + 路由迁移`（本 commit）
