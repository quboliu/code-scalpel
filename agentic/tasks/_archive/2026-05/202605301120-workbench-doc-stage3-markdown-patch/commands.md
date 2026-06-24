| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `apply_patch` | 落地 Stage 3 需求、现状、设计文档 | 成功 |
| 2 | `apply_patch` | 实现 `markdown_patch` 生成、结构化 apply、section replace 与 conflict 持久化测试 | 成功 |
| 3 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 首轮 Stage 3 targeted 测试 | 失败，conflict 状态因事务回滚未持久化 |
| 4 | `apply_patch` | 新增 `markOwnedProposalConflicted`，在事务外持久化 proposal conflict 状态 | 成功 |
| 5 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | Stage 3 targeted 测试复跑 | 通过，`ok ... 0.074s` |
| 6 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server && docker compose ... up -d server && ...health loop...` | 重建并重启独立 smoke 栈 server | 通过，第 3 次 `api=200` |
| 7 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | Stage 3 API smoke | 通过，`pass=24 fail=0 total=24` |
| 8 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs` | Stage 3 浏览器 smoke | 通过 |
| 9 | `apply_patch` | 落地 `04-verification.md` 与 `05-delivery.md` | 成功 |
