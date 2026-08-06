# 设计方案

## 候选方案

### 方案 A：只重启受影响的 server/frontend

优点是快，风险小。缺点是不能回答用户提出的“彻底重新部署”诉求，也不能覆盖依赖服务重连后的整体状态。

### 方案 B：`docker compose up -d --build --force-recreate`

优点是能重建镜像并重新创建容器，保留数据。缺点是没有先停止全栈，严格意义上不如先 `down` 再 `up` 清晰。

### 方案 C：`docker compose down` 后 `docker compose up -d --build`

优点是全栈停止后重新创建，最符合“彻底重新部署”的开发期语义；不带 `-v` 时可保留数据。缺点是会有短暂停机。

## 最终方案

采用方案 C：

1. 执行 `docker compose -f deployments/docker-compose.yml down`。
2. 执行 `docker compose -f deployments/docker-compose.yml up -d --build`。
3. 检查容器状态和后端健康接口。
4. 使用真实浏览器验证前端入口与关键页面，并保存截图。

## 变更点

本轮不改产品代码或配置，只新增任务闭环文档。

## 回滚方案

如果重建失败：

- 保留失败日志。
- 使用同一 compose 文件再次 `up -d` 尝试恢复原栈。
- 不删除 `deployments/.data/*`，避免状态进一步损坏。

## 验证方案

- `docker compose ps` 检查关键服务状态。
- `curl` 检查 `/health` 与 `/ready`。
- Puppeteer 打开 `http://localhost:3000`，注入真实登录态后访问文档工作台与资产/文档相关页面。
- 保存截图，检查 Console error。
