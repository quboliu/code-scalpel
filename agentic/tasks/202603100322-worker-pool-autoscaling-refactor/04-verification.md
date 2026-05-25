# 04 部署与验证

## 文档信息

- Task ID: `202603100322-worker-pool-autoscaling-refactor`
- 需求标题: Worker 池自动扩缩容重构
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- `docker compose -f deployments/docker-compose.yml config`
  - 通过
  - 确认 `worker-go-pool` / `worker-java-pool` / `worker-rust-pool` 已不再存在
- `docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./cmd/worker ./pkg/worker ./pkg/queue ./pkg/metrics ./internal/config`
  - 通过
  - 结果：
    - `cmd/worker`
    - `pkg/worker`
    - `pkg/queue`
    - `pkg/metrics`
    - `internal/config`
    均编译通过

## 2. 单元测试

- 本次涉及包没有现成 `_test.go`
- 用 `go test` 完成了编译级验证

## 3. 集成测试

- 重建并重启：
  - `docker compose -f deployments/docker-compose.yml up -d --build worker worker-java-runtime worker-rust-runtime`
- 健康检查：
  - `http://localhost:9091/ready`
  - `http://localhost:9092/ready`
  - `http://localhost:9093/ready`
  - 三个端点均返回 `{"status":"ready","service":"code-scalpel-worker"}`
- 运行中服务检查：
  - `docker compose -f deployments/docker-compose.yml ps worker worker-java-runtime worker-rust-runtime`
  - 仅存在 3 个正式 worker 服务

## 4. 核心场景冒烟验证

### 4.1 自动扩容验证

- 使用管理员账号登录后，连续触发 4 个 Go 项目分析任务：
  - `8420e3a1-0697-4b1d-909c-3a6b0c0e8c0c`
  - `c3c49be1-9f93-4c10-8b38-7c9cb94b3862`
  - `e5f8ff94-1ba8-4f05-9172-e512f711ebe9`
  - `7a167a4c-e2f7-4221-8e30-8c95fce04d21`
- Go worker 日志证据：
  - `worker pool scaled up ... worker_id=3 ... pool_size=3`
  - `worker pool scaled up ... worker_id=4 ... pool_size=4`
- 结论：
  - Go worker 池从下限 `2` 自动扩到上限 `4`
  - 满足 `AC-2` 与 `AC-4`

### 4.2 自动缩容验证

- 队列消化后，Prometheus 指标最终回落为：
  - `codescalpel_worker_job_queue_depth{language="go"} 0`
  - `codescalpel_worker_pool_busy{language="go"} 0`
  - `codescalpel_worker_pool_size{language="go"} 2`
  - `codescalpel_worker_pool_target{language="go"} 2`
- 长任务 `7a167a4c-e2f7-4221-8e30-8c95fce04d21` 在 `2026-03-10 07:11:07 UTC` 成功完成后，池子回到下限 `2`
- 结论：
  - 自动缩容成立
  - 缩容不会打断正在执行的任务

### 4.3 高可用与平滑缩容验证

- 在长任务仍执行期间，曾观察到：
  - `codescalpel_worker_pool_busy{language="go"} 1`
  - `codescalpel_worker_pool_size{language="go"} 3`
  - `codescalpel_worker_pool_target{language="go"} 2`
- 说明：
  - autoscaler 已把目标收回到 `2`
  - 但会保留正在执行中的 draining worker，直到 job 结束再退出
- 这符合“高可用优先于立即缩容”的设计预期

## 5. 部署步骤记录

1. 修复 worker 池重构后的返回签名问题
2. 重新执行 `gofmt`
3. 运行 `go test` 做编译验证
4. 重新构建并启动 3 个 worker 服务
5. 用真实分析任务验证自动扩容与自动缩容

## 6. 实际验证结果

- 通过项：
  - `AC-1` 通过
  - `AC-2` 通过
  - `AC-3` 通过
  - `AC-4` 通过
- 补充说明：
  - 本次验证覆盖了“扩到上限”“任务运行中平滑缩容”“空闲后回到下限”三种关键场景
