# 验证记录

## 已执行

- `GOCACHE=/tmp/codex-gocache go test ./pkg/lexicon`：通过。
- `GOCACHE=/tmp/codex-gocache go test ./pkg/artifact`：通过。
- `GOCACHE=/tmp/codex-gocache go test ./pkg/api/artifact`：通过。
- `GOCACHE=/tmp/codex-gocache go build ./...`：通过。
- `GOCACHE=/tmp/codex-gocache go test ./...`：通过。
- `cd web/app && npx tsc --noEmit`：通过。
- `cd web/app && npm run build`：通过。构建输出存在既有 lint warning，未阻断构建，且不来自本次术语页改动。

以上命令在符号候选读取改为「符号阶段不加总量 LIMIT，截断只发生在注解层」后已重新执行。

## 覆盖点

- `entry_kind` 分域替换：新增 store 单测覆盖概念重跑不清符号。
- 两段式成功判定：新增 engine 单测覆盖概念阶段成功后符号阶段失败时整体返回错误。
- 符号截断：新增 annotator 单测覆盖导出符号优先与截断计数。
- 导出分流：新增 export 单测覆盖 `lexicon.md/csv` 与 `symbols.md/csv` 不互相混入。
- API 分流：新增 API service 单测覆盖 `entry_kind=symbol` 与符号导出字段。
- Artifact 登记：新增 handler 单测覆盖四个 Space 文件与 `symbols_*` meta。

## 未执行

- 未跑 `git` / `docker`，遵守用户限制。
- 未做真实 LLM/Neo4j/Space 端到端联调；本轮用单测和构建覆盖契约与 fail-closed 分支。
