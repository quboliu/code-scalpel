# 04 部署与验证

## 文档信息

- Task ID: `202603100322-worker-horizontal-scaling`
- 需求标题: Worker 水平扩容能力建设
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./cmd/worker ./internal/config
docker compose -f deployments/docker-compose.yml up -d --build worker worker-java-runtime worker-rust-runtime
docker compose -f deployments/docker-compose.yml config
```

- 结果：
  - Go 编译链路通过
  - `docker compose` 配置可正常解析
  - worker 镜像重建并成功启动

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./cmd/worker ./internal/config
```

- 结果：通过
- 输出摘要：
  - `? github.com/quboliu/code-scalpel/backend/cmd/worker [no test files]`
  - `? github.com/quboliu/code-scalpel/backend/internal/config [no test files]`

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实部署与扩容冒烟验证

## 4. 核心场景冒烟验证

- 默认 worker 保持可用：
  - `http://localhost:9091/ready`
  - `http://localhost:9092/ready`
  - `http://localhost:9093/ready`
- 使用脚本扩容 go worker pool 到 2 个副本：

```bash
./scripts/ops/scale-workers.sh go 2
```

- `docker compose ps` 可见：
  - `deployments-worker-go-pool-1`
  - `deployments-worker-go-pool-2`
- pool 副本日志中出现：
  - `worker metrics server disabled`
- 验证后已通过脚本将 go pool 缩回 0，避免给当前环境保留额外负载

## 5. 部署步骤记录

1. 新增 `WORKER_METRICS_ENABLED`
2. 修改 worker 启动逻辑，支持按开关关闭 metrics server
3. 在 `docker-compose` 中新增 `worker-go-pool` / `worker-java-pool` / `worker-rust-pool`
4. 新增脚本 [scale-workers.sh](/home/quboliu/WorkSpace/code-scalpel/scripts/ops/scale-workers.sh)
5. 重建并重启默认 worker 服务
6. 临时扩容 go pool 至 2 副本验证后缩回 0

## 6. 实际验证结果

- AC-1 通过：默认三个 worker 仍可正常启动，`/ready` 正常
- AC-2 通过：go pool 可按脚本扩到 2 个副本
- AC-3 通过：原有 worker 观测端点保持不变
- 当前环境未保留额外 pool 副本，验证结束后已回收
