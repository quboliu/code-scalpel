# 04 验证记录

## Targeted Go 测试

```bash
/usr/local/go/bin/gofmt -w pkg/agent/engine.go pkg/agent/engine_test.go pkg/agent/engine_recovery_test.go pkg/api/doccreation/agent_runner.go pkg/api/doccreation/service.go pkg/api/doccreation/handler.go pkg/api/doccreation/service_test.go pkg/api/router.go && /usr/local/go/bin/go test ./pkg/api/doccreation ./pkg/agent
```

结果：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	(cached)
ok  	github.com/quboliu/code-scalpel/backend/pkg/agent	1.889s
```

覆盖点：

- `TestGeneratePlanUsesDocAgentRunnerResult`
  - 验证 `GeneratePlan` 会调用 Doc Agent runner。
  - 验证 proposal 使用 agent preview markdown。
  - 验证 proposal 写入 `session_id`。
  - 验证 `patch_json.generated_by = doc_creation_agent`。
  - 验证 `patch_json.agent_skill_slug = doc_creation_agent`。
- `TestApplyProposalFallsBackToPlanSourceProjectIDs`
  - 原有来源/template/diagram fallback 继续通过。
  - 新增验证 apply 后 revision 继承 proposal 的 `session_id`。
- `TestRunSkillGlobalCreatesSessionWithoutProject`
  - 验证 agent engine 新入口可创建 `project_id = NULL` 的 skill session。
  - 验证 session 绑定用户与 doc skill。

## 独立 smoke 栈验证

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server
DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh
WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs
```

结果：

- server 镜像重建通过。
- 健康检查第 4 次 `api=200`。
- API smoke 通过：`pass=24 fail=0 total=24`。
- 浏览器 smoke 通过：manual-first 空态、草稿选择、版本快照、版本对比均通过。

## 验证边界

- 当前独立 smoke 栈没有启用完整 agent runtime，因此 smoke 覆盖的是无 runner 时的透明 fallback。
- 真实 agent runtime 路径通过 fake runner contract test 与 `RunSkillGlobal` engine test 覆盖；未在本地 smoke 栈执行真实 LLM 调用。

## 结论

Stage 2 的后端生产路径已接上真实 Doc Agent runner：有 agent runtime 时会启动 `doc_creation_agent` session，proposal 使用 agent 输出并记录 `session_id`；无 agent runtime 时保留透明 fallback，不伪造 trace。
