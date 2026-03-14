# 04 部署与验证

## 文档信息

- Task ID: `202603100322-graph-write-concurrency-limit`
- 需求标题: Neo4j 图写入限并发
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./cmd/worker ./pkg/coordination ./pkg/worker ./pkg/metrics ./internal/config
docker compose -f deployments/docker-compose.yml up -d --build worker worker-java-runtime worker-rust-runtime
docker compose -f deployments/docker-compose.yml config
```

- 结果：
  - Go 编译链路通过
  - `docker compose` 配置可正常解析
  - 三个默认 worker 重建并启动成功

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./cmd/worker ./pkg/coordination ./pkg/worker ./pkg/metrics ./internal/config
```

- 结果：通过
- 输出摘要：
  - `? github.com/quboliu/code-scalpel/backend/cmd/worker [no test files]`
  - `? github.com/quboliu/code-scalpel/backend/pkg/coordination [no test files]`
  - `? github.com/quboliu/code-scalpel/backend/pkg/worker [no test files]`

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实部署 + PostgreSQL 锁占用 + 上传分析冒烟验证

## 4. 核心场景冒烟验证

- 默认 worker `/ready` 验证通过：
  - `http://localhost:9091/ready`
  - `http://localhost:9092/ready`
  - `http://localhost:9093/ready`
- 使用 PostgreSQL 手工占住图写入许可：

```sql
SELECT pg_advisory_lock(42042, 0);
SELECT pg_sleep(35);
```

- 创建测试项目并上传一个很小的 Go ZIP，随后触发分析
- 验证结果：
  - 任务先到 `processing:70`
  - 连续多个轮询保持在 `70`
  - 许可释放后继续推进到 `74 -> 81 -> 94 -> 98 -> success`

### 4.1 关键验证证据

- 测试项目 ID：`f3104e65-e367-4d7c-a2fa-31ea67a6329d`
- 测试任务 ID：`919e41d5-0fed-4dfa-8e58-3d866c58cffd`
- worker 日志：
  - `waiting for graph write permit`
  - `acquired graph write permit`
  - `wait_seconds=10.029373777`
  - `released graph write permit`
- `/metrics` 验证：
  - `codescalpel_graph_write_wait_duration_seconds_count{language="go"} 1`
  - `codescalpel_graph_write_wait_duration_seconds_sum{language="go"} 10.029373777`

## 5. 部署步骤记录

1. 新增图写入限流器实现
2. 在 worker 写图前接入许可获取与释放
3. 新增图写入等待相关 metrics
4. 新增 `GRAPH_WRITE_MAX_CONCURRENCY` 等配置
5. 重建并重启三个默认 worker
6. 使用 PostgreSQL advisory lock 占住许可并执行真实任务冒烟验证

## 6. 实际验证结果

- AC-1 通过：默认 worker 正常启动
- AC-2 通过：占住许可后任务在 `70` 停留并等待
- AC-3 通过：释放许可后任务成功完成
- 图写入限并发功能已生效，当前默认全局写入并发上限为 `1`
