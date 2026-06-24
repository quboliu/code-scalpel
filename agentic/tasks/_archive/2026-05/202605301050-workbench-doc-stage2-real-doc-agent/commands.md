| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "Stage 2|Doc Agent|真实|proposal|Proposal|生成|agent|trace|evidence|citation|US-" agentic/tasks/202605300255-workbench-doc-prd/prd.md` | 对齐 PRD 中 Doc Agent / proposal / trace 验收语义 | 确认 agent 修改必须走 proposal pipeline，MVP trace 可复用 agent steps |
| 2 | `sed -n ... pkg/api/doccreation/service.go` / `handler.go` / `dto.go` / `internal/models/doc_creation.go` | 分析现有 doc creation 生成、proposal、revision 实现 | 发现 `GeneratePlan` 仍是 deterministic MVP stub，proposal/revision 已有 `session_id` 字段 |
| 3 | `rg -n ... pkg/agent pkg/api/agent cmd internal` / `sed -n ... pkg/agent/engine.go` / `pkg/api/router.go` | 分析 agent engine 与 router 注入路径 | 确认需要无 project 的 `RunSkillGlobal` 和 doccreation runner 注入 |
| 4 | `apply_patch` | 落地 Stage 2 需求、现状、设计文档 | 成功 |
| 5 | `apply_patch` | 新增 `RunSkillGlobal`、Doc Agent runner、service/handler/router 接线与 service 测试 | 成功 |
| 6 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/agent` | 首轮格式化与 targeted 测试 | 通过，`pkg/api/doccreation 0.062s`，`pkg/agent 1.814s` |
| 7 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server && docker compose ... up -d server && ...health loop...` | 重建并重启独立 smoke 栈 server | 通过，第 4 次 `api=200` |
| 8 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | Stage 2 API smoke，验证 fallback 兼容 | 通过，`pass=24 fail=0 total=24` |
| 9 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs` | Stage 2 浏览器 smoke，验证页面调用链未破坏 | 通过 |
| 10 | `apply_patch` | 补 `RunSkillGlobal` 直接测试，调整 agent 测试 schema project_id 可空 | 首次 patch 上下文不匹配失败一次，第二次成功 |
| 11 | `/usr/local/go/bin/gofmt -w ... && /usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/agent` | 补测后最终 targeted 测试 | 通过，`pkg/api/doccreation (cached)`，`pkg/agent 1.889s` |
| 12 | `apply_patch` | 落地 `04-verification.md` 与 `05-delivery.md` | 成功 |
