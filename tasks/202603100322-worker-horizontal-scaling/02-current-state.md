# 02 现状分析

## 文档信息

- Task ID: `202603100322-worker-horizontal-scaling`
- 需求标题: Worker 水平扩容能力建设
- 日期: 2026-03-10

## 1. 当前实现位置

| 文件 | 作用 |
| --- | --- |
| [docker-compose.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/docker-compose.yml) | 当前 worker 编排定义 |
| [prometheus.yml](/home/quboliu/WorkSpace/code-scalpel/deployments/prometheus/prometheus.yml) | 当前 worker 抓取目标 |
| [main.go](/home/quboliu/WorkSpace/code-scalpel/cmd/worker/main.go) | worker 进程启动与 metrics 暴露 |
| [config.go](/home/quboliu/WorkSpace/code-scalpel/internal/config/config.go) | worker 启动配置 |

## 2. 当前调用链 / 部署链

```text
docker compose up
  -> worker (go)
  -> worker-java-runtime
  -> worker-rust-runtime
  -> 每个服务固定 1 个副本
  -> 每个服务固定暴露一个宿主机 metrics 端口
```

## 3. 当前实现机制

当前每种语言都是一个独立服务：

- `worker` -> go
- `worker-java-runtime` -> java
- `worker-rust-runtime` -> rust

每个服务都有：

- 固定 `container_name`
- 固定宿主机端口映射
- 固定 Prometheus scrape target

## 4. 已知问题

- 带 `container_name` 的服务不适合直接 `--scale`
- 固定宿主机端口无法承载多个副本
- Prometheus 当前只适配单固定地址抓取
- 无统一运维脚本指导如何扩容

## 5. 上下游影响

### 5.1 上游

- 运维部署命令
- 本地排查和重部署流程

### 5.2 下游

- PostgreSQL 队列消费速度
- 各语言分析吞吐
- 可观测性页中的 worker 视图

## 6. 现状结论

当前 worker 架构本身支持多实例同时消费队列，但部署层没有为横向扩容做好准备。最小可行路径是保留现有单实例观测 worker，同时新增不暴露宿主机端口、可按需扩副本的 pool 服务。
