# 04 验证记录

## 文档信息

- Task ID: 202606120035-m2-lexicon-project-distillation
- 需求标题: 术语引擎项目级自底向上蒸馏主修
- 日期: 2026-06-12
- 负责人: Codex

## 1. 验证范围

- `pkg/lexicon` 项目级概念蒸馏输入、顺序、evidence 校验和 prompt 约束。
- 全仓 Go 编译与测试。
- 不验证前端页面；本任务无前端改动。

## 2. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/code-scalpel-gocache go build ./...` | 通过 | 全量构建成功 |

## 3. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/lexicon` | 通过 | lexicon 局部单测通过 |
| `GOCACHE=/tmp/code-scalpel-gocache go test ./...` | 通过 | 全量单测通过 |

## 4. 验收项对照

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 项目桶输入包含拓扑摘要与模块概念聚合 | 通过 | `TestEngineBuildDistillsModulesBeforeProjectWithTopologyInput` 检查第二次 LLM 请求包含 `graph_topology`、`module_concept`、`source_readme` |
| 模块桶先于项目桶执行 | 通过 | 同一测试检查第一次请求只有模块图谱事实，第二次才是项目级输入 |
| 项目级 evidence 锚定到模块/包 | 通过 | 同一测试检查落库项目词条 evidence 含 `graph_topology` 与 `module_concept` |
| 输入外实体拒收 | 通过 | `TestProjectNormalizerRejectsReadmeOnlyAndInputExternalEvidence` 覆盖 README 单锚和 `cmd/scalpel` 输入外路径拒收 |
| 模块级/符号册行为零回归 | 通过 | 既有 `pkg/lexicon` 测试和全量 `go test ./...` 均通过 |

## 5. 限制与未覆盖

- 未运行真实 Neo4j 集成栈；用户明确禁止 docker，本任务以单测 fake graph 覆盖拓扑输入契约。
- 未运行 git 命令；用户明确禁止 git。

## 6. 验证结论

验证通过。项目级自底向上蒸馏主修已满足本任务验收标准。
