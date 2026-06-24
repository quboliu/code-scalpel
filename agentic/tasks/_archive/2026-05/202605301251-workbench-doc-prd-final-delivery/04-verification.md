# 04-verification.md

## 最终验证证据

| 验证项 | 结果 |
| --- | --- |
| canonical 矩阵阻塞状态检查 | `rg -n "未实现|部分实现|未验证|部分覆盖|PRD 未闭环" agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md || true` 无输出。 |
| Go 核心包 | `go test ./pkg/agent ./pkg/api/doccollection ./pkg/api/doccreation ./pkg/api/diagramset ./pkg/api/space` 通过。 |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。 |
| Docker 健康检查 | Stage 11 记录 server/frontend build + smoke stack health `api=200 web=200`。 |
| Workbench Doc API smoke | Stage 11 记录 `pass=24 fail=0 total=24`。 |
| Workbench Doc browser smoke | Stage 11 记录通过。 |
| Space publish smoke | Stage 11 记录 `pass=25 fail=0 total=25`，含同 revision 发布到第二 project。 |
| Doc/Draw smoke | Stage 11 记录 `pass=14 fail=0 total=14`。 |
| Preset smoke | Stage 11 记录 `pass=12 fail=0 total=12`。 |
| Collab smoke | Stage 11 记录 `pass=11 fail=0 total=11`。 |
| Citation smoke | Stage 11 记录 `pass=12 fail=0 total=12`。 |
| Template smoke | Stage 11 记录 `pass=11 fail=0 total=11`。 |
