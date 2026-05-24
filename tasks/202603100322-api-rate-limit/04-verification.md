# 04 部署与验证

## 文档信息

- Task ID: `202603100322-api-rate-limit`
- 需求标题: API / 登录 / Observability 限流
- 日期: 2026-03-10

## 1. 构建 / 编译检查

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/middleware ./pkg/api/auth ./pkg/api/observability ./pkg/api ./pkg/metrics
docker compose -f deployments/docker-compose.yml up -d --build server
```

- 结果：
  - middleware / auth / observability / api 编译链路通过
  - `server` 成功重建并重启

## 2. 单元测试

- 使用命令：

```bash
docker run --rm -v /home/quboliu/WorkSpace/code-scalpel:/src -w /src golang:1.24 go test ./pkg/api/middleware ./pkg/api/auth ./pkg/api/observability ./pkg/api ./pkg/metrics
```

- 结果：通过

## 3. 集成测试

- 本次未新增自动化集成测试
- 替代方式：执行真实高频请求冒烟验证

## 4. 核心场景冒烟验证

- 对 `POST /api/v1/auth/login` 连续发送 7 次请求
- 对 `GET /api/v1/observability/overview` 连续发送 8 次请求

### 4.1 关键验证证据

- 登录返回码序列：
  - `200 200 200 200 200 429 429`
- observability 返回码序列：
  - `200 200 200 200 200 200 429 429`
- rate limit metrics：
  - `AUTH_BEFORE=0`
  - `AUTH_AFTER=3`
  - `OBS_BEFORE=0`
  - `OBS_AFTER=2`

结论：
- 登录限流生效
- observability 限流生效
- 阈值内请求仍正常

## 5. 部署步骤记录

1. 新增通用 rate limit middleware
2. 在 auth 路由挂载按 IP 限流
3. 在 observability 路由挂载按用户 / IP 限流
4. 新增 rate limit metrics
5. 重建并重启 `server`
6. 执行真实高频请求验证 `429`

## 6. 实际验证结果

- AC-1 通过：连续高频登录出现 `429`
- AC-2 通过：连续高频请求 observability 出现 `429`
- AC-3 通过：阈值内请求仍返回 `200`
