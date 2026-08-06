# 04 验证记录

## 文档信息

- Task ID: 202606111208-m2-p2-artifact-ui-wiring
- 需求标题: M2 P2 产物导出、API、前端术语册与文表轨接线
- 日期: 2026-06-11
- 负责人: Codex

## 1. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/cs-gocache go build ./...` | 通过 | 全量 Go 构建通过 |
| `cd web/app && npx tsc --noEmit` | 通过 | 安装依赖后零类型错误 |
| `cd web/app && npm run build` | 通过 | Next build 成功；仅有既有 lint warnings |

## 2. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/cs-gocache go test ./pkg/lexicon ./pkg/api/artifact ./pkg/artifact` | 通过 | 覆盖导出格式、API 查询、四轨状态派生、processor 既有行为 |
| `GOCACHE=/tmp/cs-gocache go test ./...` | 通过 | 全量 Go 测试通过 |

## 3. 失败与修复记录

- 首次 `pkg/api/artifact` API 测试使用 sqlite `AutoMigrate` 时触发 `gen_random_uuid()` 语法错误；原因是模型关联迁移到 `users` 表并使用 Postgres 默认函数。已改为测试最小 DDL，避免 sqlite 误跑 Postgres 专属默认值。
- 首次 `npx tsc --noEmit` 在缺 `node_modules` 时尝试访问 npm registry 并因 DNS `EAI_AGAIN` 失败。随后按要求执行 `npm ci --no-audit --no-fund` 成功，再次 `npx tsc --noEmit` 通过。

## 4. 双形态登记自查

| 轨道 | 结构化形态 | Space/文件形态 | fail-closed |
| --- | --- | --- | --- |
| lexicon | `lexicon_terms` + API 查询 | `lexicon.md`、`lexicon.csv` | handler 要求术语读回、md/csv 生成、两个 Space item ID 齐备后才 succeeded |
| readme | `artifact_runs.artifact_meta.structured.kind=project_readme` | `project-readme.md` | LLM provider、项目信息、Space item ID 缺失即返回错误 |
| diagram | `diagram_sets` + `diagram_set_versions` + `codeset_diagram_sets` | `architecture-overview.mmd` | provider、Diagram Set、版本、项目绑定、Space item ID 缺失即返回错误 |
| enrich | embedding 写回图谱 | 不适用 P2 文件导出 | 保持 P1 行为 |

## 5. 冒烟验证

本趟按用户要求不执行 S6 live dogfooding；已在 `/tmp/m2-p2-report.md` 写入验收人实跑指引。

## 6. 验证结论

本地构建、全量 Go 测试、前端类型检查与 Next build 均已通过。P2 功能具备进入 S6 live 验收的条件。
