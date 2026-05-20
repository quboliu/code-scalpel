# 04 部署与验证 — M7 物理下线 templates 后端资产

## 文档信息

- Task ID: 202605192312-retire-templates-backend
- 日期: 2026-05-19

## 编译验证

```bash
go build ./...                                          # PASS 整库无错
go test ./pkg/api/workspace/... ./internal/bootstrap/...  # PASS
```

`go build` 通过证明：3 个包删除后，router.go / main.go / workspace 的所有引用
已同步清理；5 个模型删除后无残留 `models.Template*` 引用。

## 镜像构建

```bash
docker compose build server frontend   # 均 PASS
```

前端 Next 严格模式通过 → `api.ts` 删除 templates/extractions/doclinks 命名空间 +
10 个死类型后无悬挂引用；孤儿组件 `template-list.tsx` 删除无影响。

## DB schema 验证

### DROP 迁移执行

server 重启日志：

```text
Database migration completed
DropLegacyTemplateTables: legacy templates tables removed (idempotent)
```

无 panic。

### 表结构核对

```bash
# 5 张待删表 —— 查询结果为空，全部已 DROP
psql -tAc "SELECT tablename FROM pg_tables WHERE tablename IN
  ('templates','template_versions','template_extractions','codeset_templates','document_links');"
# → (空)

# template_categories 保留
psql -tAc "SELECT COUNT(*) FROM template_categories;"          # → 0（表存在）

# diagram_sets 外键完好
psql -tAc "SELECT conname FROM pg_constraint WHERE conname='fk_diagram_sets_category';"
# → fk_diagram_sets_category
```

5 张表已删；`template_categories` 表保留、`diagram_sets` 外键 `fk_diagram_sets_category`
完好 —— 约束 1（不误删 template_categories）验证通过。

## API 症状级验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 图集列表不回退 | `GET /api/v1/diagrams` | ✅ 143 items |
| 文档集列表不回退 | `GET /api/v1/document-collections` | ✅ 1 collection |
| paper 卡仍在 | `GET /api/v1/agent/card-decks` | ✅ paper 存在 |
| 旧 templates 端点已删 | `GET /api/v1/templates` | ✅ HTTP 404 |
| 旧 template-categories 端点已删 | `GET /api/v1/template-categories` | ✅ HTTP 404 |
| paper 卡生成链路冒烟 | `POST /generation/runs` + 轮询 | ✅ run `2c060802` status=success |

generation run 成功证明：删除 templates 资产未影响 diagram-sets → generation →
artifact 的核心生成链路。

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| AC1 | `pkg/api/{template,extraction,doclink}` 已删 | ✅ |
| AC2 | 5 个模型已删，`template_category.go` 保留 | ✅ |
| AC3 | `go build ./...` 通过 | ✅ |
| AC4 | 5 表已 DROP，`template_categories` + 外键完好 | ✅ |
| AC5 | `docker compose build server + frontend` 通过 | ✅ |
| AC6 | 图集/文档集/paper 卡功能不回退 | ✅ |
| AC7 | 5 份交付文档 + P 级附加内容齐全 | ✅ |

## 已知限制

- 前端 `GenerationRun.template` / `GenerationTemplateSummary` 类型与
  `studio/runs` 页 `run.template?.name` 引用是前置任务 202605191058 的前端类型
  未完全收口，非本任务范围，未清理（后端已不返回该字段，运行时为 undefined）
- `template_categories` 表名/`models.TemplateCategory` 类型名是历史命名债，保留未改名
