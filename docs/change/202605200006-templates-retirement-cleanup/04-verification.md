# 04 部署与验证 — templates 下线收尾清理

## 文档信息

- Task ID: 202605200006-templates-retirement-cleanup
- 日期: 2026-05-20

## 编译验证

```bash
go build ./...                           # PASS（Todo2 后端改名后）
docker compose build server frontend     # 均 PASS
```

前端 Next 严格模式通过 → Todo1 类型改名无悬挂引用、Todo3 路由文件移动后
`../../_components` 相对 import 仍解析正确。

## 残留引用核查

```bash
grep -rn "GenerationTemplateSummary" web/app/src        # 无
grep -rnE "\.template\?\.|\.template_id|\.template_name" web/app/src  # 无 stale 残留
grep -rn "TemplateCategory" pkg/ internal/ cmd/         # 仅 1 处改名说明注释
grep -rn "/studio/" web/app/src                         # 无残留
```

## DB schema 验证（Todo2）

server 重启日志：

```text
RenameTemplateCategoriesTable: template_categories → diagram_set_categories (idempotent)
Database migration completed
```

无 panic。表结构核对：

```bash
psql -tAc "SELECT tablename FROM pg_tables WHERE tablename
  IN ('template_categories','diagram_set_categories');"
# → diagram_set_categories（template_categories 已不存在）

psql -tAc "SELECT conname, confrelid::regclass FROM pg_constraint
  WHERE conname='fk_diagram_sets_category';"
# → fk_diagram_sets_category | diagram_set_categories
```

表已改名；`diagram_sets` 外键 `fk_diagram_sets_category` 自动重指向
`diagram_set_categories`，约束完好。

## API 症状级验证

| 验证项 | 结果 |
| --- | --- |
| 图集列表（依赖 category 外键） | ✅ `GET /diagrams` 返回 143 |
| paper 卡生成链路 | ✅ run `4e45bc58` status=success |
| frontend 容器 | ✅ Up |

generation run 成功证明表改名 + 前端类型收口未影响生成链路。

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| AC1 | 前端 run 类型对齐后端、无 `template_*` | ✅ |
| AC2 | `diagram_set_categories` 存在、`template_categories` 不存在、外键完好 | ✅ |
| AC3 | studio 子路由迁出、`/studio/` 目录删除、链接全改 | ✅ |
| AC4 | `go build` + `docker build` 通过 | ✅ |
| AC5 | 图集/paper 卡链路不回退 | ✅ |
| AC6 | 5 份交付文档 + P 级附加齐全 | ✅ |

## 浏览器症状级验证（建议用户操作）

| 路径 | 期望 |
| --- | --- |
| `http://localhost:3000/codesets/<id>/runs/<runId>` | run 详情页可达（新路径） |
| `http://localhost:3000/codesets/<id>/artifacts/<artifactId>` | 产物详情页可达（新路径） |
| paper 卡产出后点产物 | 跳转新 `/artifacts/` 路径，返回按钮指向 `/agent` |

## 已知限制

- observability `template_name` 字段前后端一致、仅命名旧，本任务按 01 非目标不动
