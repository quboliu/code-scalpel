# 04 部署与验证

## 文档信息

- Task ID: `202603100322-job-dedup-project-concurrency-control`
- 需求标题: 任务去重与项目级并发限制
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --build server
```

- 结果：成功构建并重启 `codescalpel-server`
- 补充：宿主机没有 `go` / `gofmt`，格式化和测试通过临时 `golang:1.24` 容器完成

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/job/...
```

- 结果：通过
- 输出摘要：`? github.com/quboliu/code-scalpel/backend/pkg/api/job [no test files]`

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实 API 冒烟验证

## 4. 核心场景冒烟验证

- 登录管理员账号：成功
- 创建测试项目：成功
- 第一次触发 `POST /api/v1/projects/:id/analyze`：返回 `201`
- 第二次立即触发相同项目、相同语言分析：返回 `409`
- 等待首个任务进入终态后再次触发：返回 `201`

### 4.1 关键验证证据

- 测试项目 ID：`952b9e1b-e55f-4729-a4f6-72594bad11fd`
- 第一次任务 ID：`fd3d503f-0f5f-44ab-8401-16bb83004337`
- 第一次创建返回：`201 Created`
- 第二次创建返回：`409 Conflict`
- 第二次返回体包含 `existing_job.id=fd3d503f-0f5f-44ab-8401-16bb83004337`
- 首个任务终态：`failed`
- 第三次创建返回：`201 Created`

## 5. 部署步骤记录

1. 使用 `apply_patch` 修改 `pkg/api/job` 相关文件
2. 通过临时 Go 容器执行 `gofmt`
3. 通过临时 Go 容器执行 `go test ./pkg/api/job/...`
4. 执行 `docker compose -f deployments/docker-compose.yml up -d --build server`
5. 调用登录、建项目、创建任务接口验证新行为

## 6. 实际验证结果

- `http://localhost:8080/ready` 返回 `ready`
- 新增冲突逻辑已生效
- 同项目同语言活跃任务会被拦截
- 终态任务不会阻塞后续重新创建
- 本次只重建并重启了 `server` 服务，未改动数据库结构和 worker 队列消费逻辑
