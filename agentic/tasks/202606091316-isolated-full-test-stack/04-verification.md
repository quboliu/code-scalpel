# 04 验证 — 隔离全栈测试环境

## 验证环境
隔离 compose project `cs-test-deps`，端口偏移（server 18080 / worker 19091 / pg 15432 / neo4j 17687 /
redis 16379 / minio 19000），全程未碰 deployments 主栈（8080 仍在跑）。

## 根因排查（实现中发现 + 一手证据）
症状：隔离栈起来后，asset_auth 两个 e2e 中 TestSkillMutateIDOR 在 decode /agent/skills 时报
`cannot unmarshal number into Go value of type integration.authSkillList`。

证据级别：运行产物（curl 对比），非代码推演。
- 隔离 server `GET /agent/skills` → `404 page not found`（gin no-route，纯文本 "404" 被 json
  当成 number → 报上述错）。
- deployments 主栈同镜像同代码 `GET /agent/skills` → `{"skills":[...]}` 200。

差别定位：隔离栈 `DEEPSEEK_API_KEY=` 空。静态读 router.go:697 确认 agent provider →
agentEngine → /agent/* 路由**按 `HasDeepSeekCredentials()` 条件注册**；key 空则路由整组不存在。
深入 deepseek.go / openai_compatible.go:107：`Available()` 只查 `apiKey != ""`，**不打 API**。

修复：overlay 给 `DEEPSEEK_API_KEY=test-dummy-key-route-registration-only` +
`DEEPSEEK_BASE_URL=http://127.0.0.1:1`（黑洞）。dummy 非空 key 让路由注册，IDOR 测试纯 CRUD
不触发真实 LLM 调用，无需真实密钥（CI 可移植）；黑洞 base url 防意外外呼打到真实 DeepSeek。

## 修复后验证（运行产物）
1. 仅 recreate server（`up -d --no-deps server`）→ server healthy。
2. `GET /api/v1/agent/skills`（带 admin token）→ **HTTP 200** + `{"skills":[...]}`（29 platform skills）。
3. 对隔离栈跑两个 e2e（`-v` 确认真跑非 skip）：
   ```
   === RUN   TestAssetReadAuthorization
   --- PASS: TestAssetReadAuthorization (0.10s)
   === RUN   TestSkillMutateIDOR
   --- PASS: TestSkillMutateIDOR (0.01s)
   PASS / ok
   ```

## 权威冷启动验证（端到端自动化）
`make test-stack-e2e`（= up-full `--build` → 全量 tests/integration → down -v）：
- build → up-full：6 容器全 healthy + `full test stack ready (server seeded @ 18080)`。
- 全量 integration：`ok ... 1.267s`（无 fail/skip 阻断）。
- down：6 容器 + 网络全部 Removed，自清理无残留。

结论：隔离全栈 API e2e 可一键 up→test→down，与主栈完全隔离，CI nightly 可用。

## 已知边界（非目标，留后续）
worker 入栈但 idle（无 job 投递）；真跑 Go 分析的 pipeline e2e 需理顺 SANDBOX_MODE/docker
socket，本任务不覆盖。多语言运行时不入隔离栈。
