| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `rg -n "docCreation|proposals|proposal|revision|session_id|evidence|trace|steps" ...` | 分析 Workbench Doc 前端与 API 类型现状 | 首次因 shell path 括号未引用失败；重试后成功 |
| 2 | `sed -n ... web/app/src/lib/api.ts` / `page.tsx` | 查看 docCreation API client、TracePanel、ProposalEvidencePanel | 确认已有 evidence 基础展示，但无 proposal trace query |
| 3 | `apply_patch` | 落地 Stage 4 需求、现状、设计文档 | 成功 |
| 4 | `apply_patch` | 新增 proposal trace 后端 API、DTO、service 测试 | 首次多文件 patch 因 `dto.go` 上下文不匹配失败；拆分后成功 |
| 5 | `apply_patch` | 新增前端 API client 类型与 Workbench Doc trace/evidence UI | 成功 |
| 6 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | Stage 4 后端 targeted 测试 | 通过，`ok ... 0.124s` |
| 7 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | Stage 4 前端类型检查 | 通过 |
| 8 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose ... up -d server frontend && ...health loop...` | 重建并重启独立 smoke 栈 | 通过，第 2 次 `api=200 web=200` |
| 9 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh` | Stage 4 API smoke | 通过，`pass=24 fail=0 total=24` |
| 10 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs` | Stage 4 浏览器 smoke | 通过 |
| 11 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 node <<'NODE' ...` | Trace endpoint 专项 smoke | 通过，`session=none steps=0 evidence=0` |
| 12 | `apply_patch` | 落地 `04-verification.md` 与 `05-delivery.md` | 成功 |
