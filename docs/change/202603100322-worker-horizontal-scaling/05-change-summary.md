# 05 修改说明

## 文档信息

- Task ID: `202603100322-worker-horizontal-scaling`
- 需求标题: Worker 水平扩容能力建设
- 日期: 2026-03-10

## 1. 改了什么

- 为 worker 增加 `WORKER_METRICS_ENABLED` 开关
- worker 进程现在可以按配置关闭 metrics HTTP server
- 在 `docker-compose` 中新增三组可按需启用的 pool 服务：
  - `worker-go-pool`
  - `worker-java-pool`
  - `worker-rust-pool`
- 新增统一扩容脚本 [scale-workers.sh](/home/quboliu/WorkSpace/code-scalpel/scripts/ops/scale-workers.sh)

## 2. 为什么这么改

- 现有 worker 虽然逻辑上支持多实例并发消费，但部署层被固定容器名和固定宿主机端口限制住了
- 这次改动的目标是先把“可操作的水平扩容能力”做出来，同时不打断现有观测入口
- 采用 pool 服务后，可以在高并发时按语言快速补吞吐

## 3. 改动文件清单

- [config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go)
- [main.go](/home/quboliu/WorkSpace/code-scalpel/cmd/worker/main.go)
- [docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml)
- [scale-workers.sh](/home/quboliu/WorkSpace/code-scalpel/scripts/ops/scale-workers.sh)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-worker-horizontal-scaling/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-worker-horizontal-scaling/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-worker-horizontal-scaling/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：新增 `WORKER_METRICS_ENABLED`，默认 `true`
- 接口变更：无业务 API 变更
- 数据库变更：无
- 部署变更：新增 `scale` profile 下的 worker pool 服务

## 5. 风险与回滚

- 风险：
  - pool 副本默认不暴露固定 metrics 地址
  - 多副本排查依赖日志和队列视图，而不是逐副本 Prometheus 地址
- 回滚方式：
  1. 删除 pool 服务定义
  2. 回退 `WORKER_METRICS_ENABLED`
  3. 删除扩容脚本
  4. 重建默认 worker 服务

## 6. 已知限制

- 这次实现的是“手动水平扩容”，不是自动扩缩容
- pool 副本当前没有对外固定观测入口
- 只提供 `go/java/rust` 三种语言的 pool 扩容入口
