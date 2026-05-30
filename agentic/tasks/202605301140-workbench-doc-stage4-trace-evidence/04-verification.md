# 04 验证记录

## Targeted 验证

```bash
/usr/local/go/bin/gofmt -w pkg/api/doccreation/handler.go pkg/api/doccreation/service.go pkg/api/doccreation/dto.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation
cd web/app && npx -y tsc --project tsconfig.json --noEmit
```

结果：

- `go test ./pkg/api/doccreation` 通过：`ok ... 0.124s`
- 前端 `tsc --noEmit` 通过。

## 独立栈验证

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend
DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh
WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs
```

结果：

- server/frontend 镜像重建通过。
- 健康检查第 2 次返回 `api=200 web=200`。
- API smoke 通过：`pass=24 fail=0 total=24`。
- 浏览器 smoke 通过：manual-first 空态、草稿选择、版本快照、版本对比均通过。

## Trace 专项 smoke

通过 Node 脚本注册新用户、创建 plan、confirm、generate，然后调用：

```text
GET /api/v1/doc-creation/proposals/:id/trace
```

结果：

```text
PASS proposal trace: proposal=98c825a1-4ef3-4995-b460-1dd6133ced3a session=none steps=0 evidence=0
```

## 结论

Stage 4 trace/evidence/citation 第一版闭环完成。Workbench Doc 可以按 proposal ownership 查询 trace，前端可以展示 session/steps/evidence refs；无 agent runtime 的 fallback proposal 会明确显示无 session，不伪造 trace。
