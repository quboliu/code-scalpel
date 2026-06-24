# 04-验证：W2 framework

> task-id：202605270000-v1.2-W2-analyzer-framework
> 状态：✅ 本 worktree 已完成代码级验证

| 项 | 状态 |
|---|---|
| 4 个 W1 spike 坑全修 (Dockerfile lock 版本 / arch-aware config / JVM flags 工程化 / glob expand) | ✅ |
| pkg/analyzer/lsp/ 共用 LSP client | ✅ |
| pkg/analyzer/javajdt/ analyzer 框架 + analyzer_test.go | ✅ |
| pkg/analyzer/rustanalyzer/ analyzer 框架 + analyzer_test.go | ✅ |
| pkg/analyzer/router.go feature flag 路由 | ✅ |
| internal/config JavaEngine / RustEngine flag | ✅ |
| pkg/analyzer/spike/ 删 | ✅ |
| Codex spark vs gpt55h 选优 + 合 main | 不适用：本 worktree 只交付 gpt55h 实施结果 |
| docker container 内 init smoke | 未执行：本轮 mandatory verification 未要求 docker；JDT milestone URL 也未在受限网络下联网验证 |
| 全 pkg/analyzer/... go build/test/vet 全过 | ✅ |

## 实际验证命令

| 命令 | 结果 |
|---|---|
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/...` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/lsp/... ./pkg/analyzer/javajdt/... ./pkg/analyzer/rustanalyzer/... -v -count=1` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/...` | ✅ 通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer -v -count=1` | ✅ router 单测通过 |
| `GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./internal/config -v -count=1` | ✅ config flag 单测通过 |

## 覆盖说明

- LSP client 覆盖 initialize、普通 request、乱序 response id matching、shutdown。
- Java JDT 覆盖 launcher jar glob、arch-aware config dir、JVM flags 组合、Analyze stub。
- Rust analyzer 覆盖默认配置、接口元数据、Analyze stub。
- Router 覆盖 Java/Rust engine flag 开关与 fallback。
