# 04 验证

## 文档信息

- Task ID: 202606111035-m1-s6-unified-asset-core
- 需求标题: M1 S6 pkg/assets 内核与谓词收敛
- 日期: 2026-06-11
- 负责人: Codex

## 1. 构建验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/go-build-cache go build ./...` | 通过 | 最终代码编译通过 |

## 2. 测试验证

| 命令 | 结果 | 说明 |
| --- | --- | --- |
| `GOCACHE=/tmp/go-build-cache go test ./pkg/assets` | 通过 | Scope、ForkGuard、PublishPointer 单包测试 |
| `GOCACHE=/tmp/go-build-cache go test ./pkg/api/doccollection ./pkg/api/doccreation ./pkg/api/drawchat ./pkg/api/market ./pkg/composerctx` | 通过 | 首轮失败包修复后回归 |
| `GOCACHE=/tmp/go-build-cache go test ./...` | 通过 | 全量既有测试通过，未改断言、未使用 `t.Skip` |

## 3. grep 核对

执行：

```bash
rg -n "visibility\s*=\s*'public'|visibility\s+IN|visibility = \?|owner_id = \?|published_version_id IS NOT NULL|published_revision_id IS NOT NULL" pkg/api pkg/agent pkg/composerctx --glob '*.go' --glob '!**/*_test.go'
rg -n "pkg/api/(access|forkguard)|package access|package forkguard|VisibleScope|VisibleClause|visibility IN" pkg tests --glob '*.go'
```

结论：

- 旧 `pkg/api/access`、`pkg/api/forkguard` 包已删除；业务代码无旧 import、无 `VisibleScope` / `VisibleClause` 调用。
- `visibility IN` 无残留。
- 指定资产消费点的 public / own / visible 谓词已改走 `pkg/assets.Scope`。
- 残留裸谓词均已在 `/tmp/m1-s6-report.md` 分类说明：非资产域、协作 ACL、Space 特例、状态过滤、注释。

## 4. 验证结论

本切片验证闭环。构建与全量测试均通过；grep 未发现旧 access/forkguard 双轨或 `visibility IN` 残留。
