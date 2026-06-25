# 设计方案

## 候选方案

### 方案 A：只跑 Go 测试和 build

优点：快。

缺点：不能证明真实浏览器路径正常，也不能证明 live 栈已经加载最新镜像。

### 方案 B：重建 `server` / `frontend` 并做浏览器冒烟

优点：覆盖最新镜像、真实容器、真实浏览器、真实前后端连接。

缺点：比纯测试慢，会重启主栈两个容器。

### 方案 C：全量 compose 重建

优点：最彻底。

缺点：当前会被 `joern_cache:latest` 相关依赖阻塞，且会扩大无关服务影响。

## 最终方案

采用方案 B：有针对性地重建 `server` / `frontend`，再用 `frontend-verify` 的 Puppeteer harness 做关键页面冒烟。

## 实施步骤

1. 创建任务记录。
2. 运行目标服务重建命令。
3. 确认容器状态。
4. 获取登录 token，token 仅存在 shell 环境变量。
5. 运行 Puppeteer 脚本访问关键页面并截图。
6. 补齐验证记录，提交并推送任务文档。

## 回滚方案

如重建失败或启动失败，可先保留日志，必要时用最近一次已知可用镜像重新 `docker compose up -d server frontend`。本轮不改代码和 schema，回滚只涉及容器状态。

## 验证方案

- `docker compose -f deployments/docker-compose.yml up -d --build --force-recreate server frontend`
- `docker compose -f deployments/docker-compose.yml ps server frontend`
- Puppeteer 访问关键页面并生成截图到 `/tmp/code-scalpel-redeploy-*.png`
- `git diff --check`
