# 03 设计 — 隔离全栈（overlay + 脚本扩展）

## 方案
不动 test-deps.yml（数据-only，canary/migration/graphtest 仍用）；新增 overlay
`deployments/docker-compose.test-stack.yml`，与 test-deps 合并起（`-f test-deps -f test-stack`），
叠加 server + worker：
- server：build Dockerfile.server；内部走服务名 postgres:5432/neo4j:7687/minio:9000/redis:6379；
  host 端口偏移 18080；DEMO_USER + JWT 同主栈；挂 ../example:ro 供 seed；memories 用 tmpfs；
  embedding 密钥留空（隔离/CI 不依赖）；裁掉 decompiler/memory-init 依赖（API 鉴权/seed 路径不需要）；
  healthcheck=/app/healthcheck（bootstrap seed 完才过）。
- **DEEPSEEK_API_KEY 给 dummy 值（实现中发现的关键约束）**：agent 路由（/agent/skills 等）在
  router.go:697 按 `HasDeepSeekCredentials()` 条件注册——key 为空则整个 agentEngine 不建、/agent/*
  全部 404。skill CRUD/IDOR 鉴权 e2e（TestSkillMutateIDOR）需要 /agent/skills，故给 dummy 非空 key
  让路由注册（Available() 只查 key 非空、不打 API），BASE_URL 指 127.0.0.1:1 黑洞防意外外呼。
  纯 CRUD 不触发真实 LLM，无需真实密钥——CI 可移植。
- worker：build Dockerfile.worker；LANGUAGE=go；host metrics 19091；idle（无 job），pipeline e2e 待后续。

## 脚本/入口
scripts/test-stack.sh 加：
- up-full：`up -d --build --wait` 全栈 + 等 server /health（已 seed）。
- env-full：数据 env + TEST_API_BASE=http://localhost:18080/api/v1。
- down：用全栈文件 down -v（含 server/worker）。
Makefile：`test-stack-e2e` = up-full → 跑 tests/integration（CS_TEST_STACK + TEST_API_BASE 由 env-full）→ down。

## 隔离纪律
端口偏移避主栈（18080/19091/15432/17687/16379/19000）；compose project=cs-test-deps 独立网络；
tmpfs 数据焚毁；无 container_name。绝不碰 deployments 主栈卷/容器。

## 回滚
纯新增（overlay + 脚本模式 + Makefile 目标），不改现有 test-deps/主 compose。删文件即回滚。
