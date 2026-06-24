# 交付总结与闭环

## 文档信息

- Task ID: 202605241306-cn-nav-font-implementation
- 日期: 2026-05-24

## 变更说明

### 改了什么

- 新增 `@fontsource/noto-sans-sc` 依赖。
- 在根布局引入 `Noto Sans SC` 的 400、500、600 字重。
- 在全局 CSS 中新增顶部导航字体变量 `--font-nav`。
- 顶部导航菜单项改用 `--font-nav`，并将文字规格调整为：
  - 字号：14px
  - 字重：500
  - 行高：20px
  - letter spacing：normal / 0 额外字距

### 为什么这么改

上一轮调研确认当前中文导航依赖系统 fallback，视觉不稳定且偏硬。本次局部引入 `Noto Sans SC`，只作用于顶部导航，避免扩大到全站字体替换，同时让中文与当前 HuggingFace 风格的轻量工具导航更协调。

### 改动文件

- `web/app/package.json`
- `web/app/package-lock.json`
- `web/app/src/app/layout.tsx`
- `web/app/src/app/globals.css`
- `web/app/src/components/layout/top-navbar.tsx`
- `tasks/202605241306-cn-nav-font-implementation/01-requirements.md`
- `tasks/202605241306-cn-nav-font-implementation/02-current-state.md`
- `tasks/202605241306-cn-nav-font-implementation/03-design.md`
- `tasks/202605241306-cn-nav-font-implementation/04-verification.md`
- `tasks/202605241306-cn-nav-font-implementation/05-delivery.md`
- `tasks/202605241306-cn-nav-font-implementation/commands.md`
- `tasks/202605241306-cn-nav-font-implementation/*.json`
- `tasks/202605241306-cn-nav-font-implementation/*.png`

### 配置、接口、数据变更

- 配置变更：新增前端 npm 依赖 `@fontsource/noto-sans-sc`。
- 接口变更：无。
- 数据变更：无。

### 回滚预案

- 回滚本次 commit。
- 或手动移除 `@fontsource/noto-sans-sc` 依赖和 layout 引入，恢复 `TopNavbar` 导航 class 为 `text-[15px] font-medium leading-6`。

## 闭环验收

### 需求是否完成

已完成。

### 验收项满足情况

- 顶部导航中文使用明确中文 Web 字体：已满足。
- 顶部导航规格调整为 `14px / 500 / 20px`：已满足。
- `Noto Sans SC` 400/500/600 加载：已满足。
- 生产构建通过：已满足。
- Docker frontend 部署成功：已满足。
- 截图和 computed style 证据落盘：已满足。

### 验证证据

- `npm run build` 通过。
- `docker compose -f deployments/docker-compose.yml build frontend` 通过。
- `docker compose -f deployments/docker-compose.yml up -d --no-deps --force-recreate frontend` 成功。
- `curl -I http://192.168.67.3:3000/skills` 返回 HTTP 200。
- `computed-style-verification-final.json` 记录最终字体规格。

### 遗留问题

- 依赖审计仍有既有 28 个漏洞，未在本任务处理。
- Docker 构建中存在既有 Node engine 警告，未在本任务处理。

### 上线建议与是否可发布

可发布。当前 3000 端口 frontend 已使用新镜像运行，核心视觉症状已完成浏览器验证。
