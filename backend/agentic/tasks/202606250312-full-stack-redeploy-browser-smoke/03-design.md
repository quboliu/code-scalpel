# 设计方案

## 候选方案

| 方案 | 内容 | 取舍 |
| --- | --- | --- |
| 只重启 frontend | 使用 `scripts/deploy-frontend-cached.sh` | 快，但无法覆盖后端重构 |
| 重建 server + frontend | `docker compose ... up -d --build server frontend` | 覆盖主要重构影响，保留数据 |
| 全栈 down/up | 停掉所有服务再启动 | 更彻底，但开发数据服务中断更长，风险和耗时更高 |

## 最终方案

采用“重建 server + frontend，并让 compose 按依赖保持主栈健康”的方案。它能覆盖当前重构主要影响面，同时避免清空开发数据。

## 实施切片

1. 记录当前 git 与 Docker 状态。
2. 构建并重建 `server`、`frontend`。
3. 检查主栈关键服务状态。
4. 获取开发账号登录态，使用 `frontend-verify` 跑真实 Chromium 冒烟。
5. 保存截图，给出用户可访问地址。

## 变更点

本任务不修改产品代码。只新增任务记录文档。

## 兼容性

- 数据卷保持不变。
- 服务端口保持不变：frontend `3000`，server `8080`。

## 回滚

如重部署失败：

1. 查看构建失败日志。
2. 使用上一版镜像重启 `codescalpel-server` / `codescalpel-frontend`。
3. 不删除数据卷。

## 验证方案

- Docker：`docker compose -f deployments/docker-compose.yml ps`。
- HTTP：前端首页和后端健康接口。
- 浏览器：`frontend-verify` 真实访问核心入口并收集 console error。
