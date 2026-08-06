# 05 交付 — 隔离全栈测试环境（已闭环）

## 任务目标
测试体系审计 backlog 项3：让 tests/integration 的 API e2e 可在自带 server(+worker) 的一次性隔离栈
跑（CI/nightly 化），不再只能依附 deployments 主栈。

## 变更说明
1. `deployments/docker-compose.test-stack.yml`（新增 overlay）：在 test-deps 4 数据栈之上叠加
   server + worker。端口偏移（18080/19091）、tmpfs memories、无 container_name、挂 ../example 供 seed、
   compose project 复用 `cs-test-deps`（与数据栈合并）。
   - 关键：`DEEPSEEK_API_KEY` 给 dummy 值让 agent 路由注册（详见 04 根因），BASE_URL 黑洞防外呼。
   - minio 依赖用 `service_started`（test-deps minio 无 healthcheck，用 service_healthy 会报错）。
2. `scripts/test-stack.sh`：加 `up-full`（`--build --wait` 全栈 + 等 server seeded）/ `env-full`
   （加 TEST_API_BASE=18080）/ `down`（全栈文件 down -v）；保留 `up`/`env`（数据-only，canary/migration 用）。
3. `Makefile`：加 `test-stack-e2e` 目标 = up-full → 全量 integration → down（status 透传）。

## 闭环验收
- 根因有一手运行证据（curl 404↔200 对比 + 静态读 router.go:697 条件注册），非猜测。
- 修复后两个 e2e 对隔离栈 `-v` 真跑真过（非 skip）。
- 权威冷启动 `make test-stack-e2e`：build → 6 容器 healthy+seeded → 全量 integration `ok` →
  down 全清。端到端自动化可用、自清理、与主栈隔离。
- 纯新增（overlay + 脚本模式 + Makefile 目标），不改 test-deps/主 compose，删文件即回滚。

## 已完成项
- overlay / 脚本 / Makefile 三件 + 任务 5 文档落盘。
- agent 路由条件注册根因定位 + dummy-key 修复（CI 可移植，无真实密钥）。

## 未完成项（非目标，留后续 follow-up）
- worker pipeline e2e（真跑 Go 分析）：worker 入栈但 idle，需理顺 SANDBOX_MODE/docker socket。
- 接入 GitHub Actions nightly workflow（本任务只交付本地可一键跑的栈与 make 目标）。

## 风险 / 回滚（P 级）
- 风险：隔离栈端口与主栈冲突 → 已全端口偏移规避；docker socket/磁盘 → 用完 down -v 焚毁 tmpfs。
- 回滚：纯新增文件，`git revert` 或删 3 文件即恢复，主栈与既有 test-deps 流程不受影响。
- 监控观察点：CI 中 up-full `--wait-timeout 360` 是否够（server seed 慢则调高）。
