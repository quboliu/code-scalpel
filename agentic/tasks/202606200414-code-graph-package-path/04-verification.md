# 04 验证说明

不部署（主持做 live 验收）。本任务做构建 + 单测层验证。

## 后端

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 构建 | `go build ./pkg/api/...` | 通过 |
| 目标测试 | `go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode' -v` | 4 PASS（含新增 `TestBuildCardsUaCodeGraphNormalizesPackageIds`） |
| 全包回归 | `go test ./pkg/api/graph` | ok（0.098s，无回归） |
| 格式 | `gofmt -l ...` | 无输出（已格式化） |
| 静态 | `go vet ./pkg/api/graph` | 通过 |

新增 go 单测 `TestBuildCardsUaCodeGraphNormalizesPackageIds` 覆盖真实数据形态：

- 内部包 `pkg:github.com/quboliu/code-scalpel/backend/pkg/agent` + 文件
  `/tmp/job-7/source/pkg/agent/agent.go` → packageId `pkg/agent`（剥提取根取目录）。
- 模块根文件 `/tmp/job-7/source/main.go` → packageId `(root)`。
- 外部包 `pkg:go/ast`、`pkg:sync/atomic`（无文件、仅 IMPORTS 目标）→ packageId `External`，
  且二者合并进同一 `External` 层。
- 断言 `node.ID` 全程不变（边端点不断），且任何 packageId 都不再以 `pkg:` 泄漏原始 import id。

更新旧断言 `TestBuildCardsUaCodeGraphDerivesPackageFileSymbolRoles`：file/symbol/package 的
packageId 由旧的原始 id `pkg:internal/rag` 改为规范化值 `internal/rag`（旧断言编码的正是 bug 行为）。

## 前端（worktree web/app，已 `npm ci` 装依赖）

| 项 | 命令 | 结果 |
| --- | --- | --- |
| 单测 | `npm test -- ua-cards` | 58 文件 / 261 测试全 PASS（含 2 新增用例） |
| 构建 | `npm run build` | 通过（完整路由清单产出，无编译错误） |

新增 vitest 用例：

- `groups districts by the normalized codeMeta.packageId, not the raw package node id`：
  package 节点 id 仍为 `pkg:github.com/org/repo/pkg/agent`，但 codeMeta.packageId=`pkg/agent`；
  断言 district 与其文件 building 合并为单个 `pkg/agent` 包（证明 district 改用 meta.packageId）。
- `collapses external packages (no files) into a single "External" package`：
  两个外部 package 节点（codeMeta.packageId=`External`）合并为唯一 `External` 包。

## 未覆盖 / 交给主持的 live 验收

- 真实 Neo4j 上 dogfood / zod 的层数是否由 39 / 136 降到少量（Pkg / Internal / Cmd / External）—— 需 live 部署，主持执行。
- 本任务以"真实代码 + 录制数据 + 单测"锁定算法正确性与格式假设，不声称替代 live 症状级验收。
