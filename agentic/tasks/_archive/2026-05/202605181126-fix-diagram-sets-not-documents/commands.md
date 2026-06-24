# 命令与工具记录 — 修正图源归属

## 文档信息

- Task ID: `202605181126-fix-diagram-sets-not-documents`
- 日期: 2026-05-18

## 命令记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 用户反馈「**图应该在 Diagram Sets 不是 Documents**」 | 触发修正 | — |
| 2 | `AskUserQuestion` × 3 | 对齐归属 + sourceKind + 旧数据处理 | ✅ diagram_sets builtin + 删 137 |
| 3 | `grep DiagramSet models/diagram_set.go` | 看 DiagramSet schema | ✅ Name/Engine/Source/SourceKind/Author/Tags |
| 4 | `Write 01/03` | 简化分析与设计（02 沿用上个任务）| ✅ |
| 5 | `Write migrate_diagram_templates.go`（重写）| 函数改名 + 入 diagram_sets builtin + locked tags | ✅ ~120 行 |
| 6 | `Edit cmd/server/main.go` 调用 | 改函数名 + 不再传 demoUser.ID | ✅ |
| 7 | `go build ./...` | 编译检查 | ✅ 全仓无错 |
| 8 | `docker compose build server` | rebuild | ✅ |
| 9 | `docker compose up -d server` | 重启触发新 bootstrap | ✅ |
| 10 | `docker logs grep "Seeded builtin"` | 验 bootstrap 日志 | ✅ count=137 |
| 11 | `SELECT engine, source_kind, COUNT FROM diagram_sets GROUP BY` | 验 diagram_sets 计数 | ✅ d2=78 graphviz=39 mermaid=21 plantuml=3 +excalidraw=1 +drawio=1 = 143 builtin |
| 12 | `DELETE FROM documents WHERE ... tags LIKE ...` | 删 137 篇 fenced documents | ❌ jsonb 不能直接 LIKE |
| 13 | `DELETE FROM documents WHERE ... tags::text LIKE ...` | 加 ::text cast | ✅ DELETE 137 |
| 14 | `SELECT icon, COUNT FROM documents GROUP BY icon` | 验 documents 残留 | ✅ 📖 10 + 📋 10 = 20 |
| 15 | `node scripts/draw-v3-ui-smoke.mjs` | V3 31 项回归 | ✅ 31/31 |
| 16 | `node scripts/draw-v3-saveas-smoke.mjs` | saveas 8 项回归 | ✅ 8/8 |
| 17 | `node scripts/seed-overhaul-shots.mjs` | 重截 3 张端到端 | ✅ |
| 18 | `cp` 截图到本任务 shots/ | 视觉证据归档 | ✅ |
| 19 | `Read shots/03-diagram-sets-AFTER.png` | 视觉验收 | ✅ 145 条，卡片显示真实文件名 |
| 20 | `Write 04/05/commands` | 收口文档 | ✅ |
| 21 | `git add + commit + push` | 收尾 | ⏳ 下一步 |

## 失败 / 异常

| 项 | 原因 | 处置 |
| --- | --- | --- |
| `tags LIKE '%...%'` SQL | tags 列是 jsonb 类型，不能直接 LIKE | 改 `tags::text LIKE` |

## 教训

把上一任务的代码注释（`seed_templates.go:106-117`）当作设计根因 — 那只是历史占位想法。**写代码前应该问用户「图源应该入哪个表」**而不是基于注释推理。下次类似归属决策必须 AskUserQuestion 确认，避免再走「自作主张 → 用户怒 → 重做」的循环。

## 关联

- 任务工作流：[CLAUDE.md](../../../CLAUDE.md)
- 上个任务（错误源）：[202605181059-deploy-seed-overhaul](../202605181059-deploy-seed-overhaul/)
