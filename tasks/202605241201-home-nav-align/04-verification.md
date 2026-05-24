# 部署与验证

## 文档信息

- Task ID: 202605241201-home-nav-align
- 日期: 2026-05-24

## 构建/编译检查

- 命令：`npm run build`
- 目录：`web/app`
- 结果：通过。
- 证据：Next.js 生产构建完成，包含 lint、类型检查、静态页面生成与构建 trace 收集。

## 单元测试

- 本次未新增业务逻辑或独立函数，改动集中在导航渲染结构。
- 使用 `npm run build` 覆盖类型检查与 Next.js 构建检查。

## 集成测试

- 通过 Docker 重新构建 frontend 镜像：
  - `docker compose -f deployments/docker-compose.yml build frontend`
  - 结果：通过，生成 `code-scalpel:latest`。
- 重启部署 frontend：
  - `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
  - 结果：`codescalpel-frontend` 已启动。

## 核心场景冒烟验证

### 服务可访问

- `curl -I --max-time 10 http://192.168.67.3:3000/`
- 结果：HTTP 200。
- 部署后主页响应体大小为 32449，区别于部署前的 27460，说明新构建已生效。

### 浏览器症状级验证

使用 Chromium + `puppeteer-core` 访问用户提供地址 `http://192.168.67.3:3000/`，注入默认登录 token，并设置中文 locale。

验证页面：

- `/`
- `/codesets`

中文模式 DOM 结果：

- 主页导航项：`代码 / 文章 / 图表 / SKILL集 / Tack / 任务中心 / 工作台`
- 功能页导航项：`代码 / 文章 / 图表 / SKILL集 / Tack / 任务中心 / 工作台`
- 主页 `header nav` 坐标：`x=672, y=14, w=552, h=36`
- 功能页 `header nav` 坐标：`x=672, y=14, w=552, h=36`

截图证据：

- `tasks/202605241201-home-nav-align/home-nav-aligned-zh.png`
- `tasks/202605241201-home-nav-align/codesets-nav-aligned-zh.png`
- `tasks/202605241201-home-nav-align/browser-verification-zh.json`

英文模式也完成同类验证：

- `tasks/202605241201-home-nav-align/home-nav-aligned.png`
- `tasks/202605241201-home-nav-align/codesets-nav-aligned.png`
- `tasks/202605241201-home-nav-align/browser-verification.json`

## 部署步骤记录

1. 在 `web/app` 执行本地生产构建。
2. 确认 3000 端口由 `codescalpel-frontend` 容器提供服务。
3. 执行 `docker compose -f deployments/docker-compose.yml build frontend` 重建 frontend 镜像。
4. 执行 `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` 只重启 frontend 容器。
5. 用 `docker compose -f deployments/docker-compose.yml ps frontend` 确认容器状态为 Up。
6. 用 `curl` 和浏览器截图确认用户地址可访问且导航已生效。

## 实际验证结果记录

- 构建：通过。
- Docker 镜像构建：通过。
- Docker frontend 重启：通过。
- HTTP 访问：通过。
- 主页与功能页顶部导航一致性：通过。
- 圈出功能区右移：通过，桌面导航 margin 从 `lg:ml-8` 调整为 `lg:ml-12 xl:ml-14`，并在浏览器验证中确认主页与功能页使用同一位置。

## 未完成或替代验证

- 未单独运行全量 Vitest。原因是本次为布局渲染改动，已有构建、类型检查、真实浏览器截图与 Docker 部署验证覆盖主要风险。
