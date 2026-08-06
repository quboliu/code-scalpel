# 01 需求 — 隔离全栈测试环境（API e2e 可隔离/CI 化）

级别：P（测试基建 + docker 部署脚本）

## 背景
测试体系审计 backlog 项3：现有隔离栈 test-deps.yml 只含 4 数据依赖（pg/neo4j/redis/minio），
无 server/worker → API e2e（asset_auth/api_test）只能对 deployments 主栈跑（CS_TEST_STACK=1 +
TEST_API_BASE）。要进 CI/隔离 nightly 须有自带 server（+worker）的一次性全栈。

## 目标
在 test-deps 之上叠加 server（+worker），构成一次性隔离全栈：tmpfs/端口偏移/无 container_name/
seed 样例/CS_TEST_STACK 标记，让 tests/integration 的 API e2e 在隔离栈跑（不碰主栈）。

## 约束
- 绝不碰主栈：端口偏移（server 18080 / worker metrics 19091，避开主栈 8080/9091）、独立 compose
  project、tmpfs 数据、无固定 container_name。
- server 须 seed 样例（读 ../example zip）→ asset_auth 能读到 seed 私有项目。
- 验证：隔离栈起→server healthy→对 18080 跑 asset_auth e2e→PASS；用完 down -v 焚毁。

## 非目标
- worker 的 sandbox 分析（pipeline e2e）：worker 入栈但 idle；真跑 Go 分析的 pipeline e2e 待后续
  （需理顺 SANDBOX_MODE/docker socket）。多语言运行时不入隔离栈。
