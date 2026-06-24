# commands.md：W3 MVP gate prep

> task-id：202605260820-v1.1-sprint-W3-MVP-gate-prep

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design（W2 codex 跑时提前准备）| ✅ |
| 2 | （W2 闭环后）真正启动 W3 | 4 子目标实施 | ⏳ |
| 3 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...` | 主仓构建（主流程） | ✅ |
| 4 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./tests/e2e/... 2>&1 | head -10` | e2e 打包验证（默认不含 mvp_gate） | ✅ |
| 5 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./tests/e2e/...` | e2e vet | ✅ |
| 6 | `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test -tags=mvp_gate -run X ./tests/e2e/... 2>&1 | head -5` | mvp_gate 编译通过（按 tag 仅编译不真跑） | ✅ |
