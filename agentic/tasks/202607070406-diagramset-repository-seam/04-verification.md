# 04 部署与验证

## 文档信息

- Task ID: 202607070406-diagramset-repository-seam
- 需求标题: diagramset 引入 Repository seam
- 日期: 2026-07-07
- 执行人: Codex
- 部署环境: 本地工作树

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| server 构建 | `GOCACHE=/tmp/code-scalpel-gocache GOMODCACHE=/tmp/code-scalpel-gomodcache GOPROXY=file:///home/quboliu/go/pkg/mod/cache/download GOSUMDB=off go build ./cmd/server` | 通过 | 退出码 0，输出为空 |
| 全量构建 | `GOCACHE=/tmp/code-scalpel-gocache GOMODCACHE=/tmp/code-scalpel-gomodcache GOPROXY=file:///home/quboliu/go/pkg/mod/cache/download GOSUMDB=off go build ./...` | 通过 | 退出码 0，输出为空 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| diagramset vet | `GOCACHE=/tmp/code-scalpel-gocache go vet ./pkg/api/diagramset/...` | 通过 | 原始命令因 sandbox 下默认 Go build cache 只读失败；改用 `/tmp` cache 后通过，输出为空 |
| diagramset test | `GOCACHE=/tmp/code-scalpel-gocache go test -count=1 ./pkg/api/diagramset/...` | 通过 | 输出 `ok  	github.com/quboliu/code-scalpel/backend/pkg/api/diagramset	0.047s` |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 不适用 | 本次为机械 seam，无外部依赖栈 | 不适用 | 以 service tests 覆盖 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 构造 wiring | router 与 tests 均通过 Repository 构造 | diagramset router line 与 diagramset tests 已改为 `NewGormRepository`，server/full build 通过 | 通过 |
| diagramset 业务回归 | 现有 diagramset tests 通过 | diagramset tests 通过 | 通过 |

## 5. 部署步骤记录

1. 无部署。

## 6. 实际验证结果

### 6.1 成功项

- `go vet ./pkg/api/diagramset/...` 在 writable cache 下通过。
- `go test -count=1 ./pkg/api/diagramset/...` 通过。
- `go build ./cmd/server` 在 writable module cache 下通过。
- `go build ./...` 在 writable module cache 下通过。
- `rg` 检查显示 diagramset service 内不再存在 `s.db` 直连。

### 6.2 失败项

- 无最终失败项。

### 6.3 无法验证项

- 无。

## 7. 验证证据

- `GOCACHE=/tmp/code-scalpel-gocache go vet ./pkg/api/diagramset/...`：退出码 0，输出为空。
- `GOCACHE=/tmp/code-scalpel-gocache go test -count=1 ./pkg/api/diagramset/...`：退出码 0，输出 `ok  	github.com/quboliu/code-scalpel/backend/pkg/api/diagramset	0.047s`。
- `GOCACHE=/tmp/code-scalpel-gocache GOMODCACHE=/tmp/code-scalpel-gomodcache GOPROXY=file:///home/quboliu/go/pkg/mod/cache/download GOSUMDB=off go build ./cmd/server`：退出码 0，输出为空。
- `GOCACHE=/tmp/code-scalpel-gocache GOMODCACHE=/tmp/code-scalpel-gomodcache GOPROXY=file:///home/quboliu/go/pkg/mod/cache/download GOSUMDB=off go build ./...`：退出码 0，输出为空。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 否。
