# 04 部署与验证

## 文档信息

- Task ID: `202603100322-graph-query-cache`
- 需求标题: 图查询缓存
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/graph ./pkg/api ./pkg/metrics
docker compose -f deployments/docker-compose.yml up -d --build server
```

- 结果：
  - graph/api 编译链路通过
  - `server` 成功重建并重启

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/graph ./pkg/api ./pkg/metrics
```

- 结果：通过

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实 `/graph` 重复查询和新分析后自动失效验证

## 4. 核心场景冒烟验证

- 使用已有测试项目：`f3104e65-e367-4d7c-a2fa-31ea67a6329d`
- 连续两次请求：

```text
GET /api/v1/projects/:id/graph?max_nodes=200
```

- 然后对同一项目重新上传 ZIP，并成功触发一次新的分析任务
- 新成功任务完成后再次请求相同 `/graph`

### 4.1 关键验证证据

- 第一次和第二次图查询：
  - `MISS_BEFORE=0`
  - `MISS_AFTER_TWO=1`
  - `HIT_AFTER_TWO=1`
- 新成功任务：
  - `JOB_ID=d21a8158-83a2-4fdd-81af-c6fae8f23ed1`
  - `JOB_CODE=201`
- 新成功任务后再次查询：
  - `MISS_FINAL=2`
  - `HIT_FINAL=1`

结论：
- 第二次同参数图查询命中缓存
- 新分析成功后，缓存 key 自动变化，下一次查询重新回源

## 5. 部署步骤记录

1. 在 `graph.Service` 中增加进程内缓存
2. 以“项目最新成功任务完成时间 + max_nodes”作为缓存版本键
3. 新增 graph cache hit/miss metrics
4. 重建并重启 `server`
5. 执行重复 `/graph` 查询和新分析后自动失效验证

## 6. 实际验证结果

- AC-1 通过：`/graph` 接口正常返回
- AC-2 通过：重复查询后 graph cache hit 增加
- AC-3 通过：新成功任务后 graph cache miss 再次增加
