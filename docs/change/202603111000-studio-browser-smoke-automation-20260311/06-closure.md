# 202603111000-studio-browser-smoke-automation-20260311 闭环说明

## 需求是否完成

已完成。

Studio 浏览器 smoke 已沉淀为仓库内可重复执行的标准脚本，并完成实际运行验证。

## 验收项是否逐条满足

### 1. 通过一个固定命令即可执行 Studio 浏览器 smoke

已满足。

- 标准命令：`npm --prefix web/app run smoke:studio`

### 2. 脚本自动完成浏览器启动、登录、深链接验证与未登录拦截验证

已满足。

- 脚本会自动启动 Chromium 并执行两个场景

### 3. 脚本失败时输出明确错误，成功时输出结构化结果

已满足。

- 成功时输出 JSON summary
- 失败时会以非零退出码结束

### 4. 产出本地 HTML 和 JSON 证据

已满足。

- `.tmp/studio-smoke/studio-smoke-result.json`
- `.tmp/studio-smoke/logged-out-redirect.html`
- `.tmp/studio-smoke/logged-in-studio.html`

## 验证证据

- build 命令：
  - `npm --prefix web/app run build`
- smoke 命令：
  - `npm --prefix web/app run smoke:studio`
- 输出结果：
  - `passed: true`
- 证据文件：
  - `.tmp/studio-smoke/studio-smoke-result.json`
  - `.tmp/studio-smoke/logged-out-redirect.html`
  - `.tmp/studio-smoke/logged-in-studio.html`

## 遗留问题

- 当前 smoke 仍然只覆盖 Studio 主路径，不是全站浏览器回归
- 后续 Studio 页面重构后，应扩展更多标签页与交互断言
- Windows/macOS 环境下 Chromium 默认路径尚未专门适配，只能依赖环境变量覆盖

## 上线建议/是否可发布

可以继续推进。

- 当前 smoke 已足够作为后续 Studio 重构的回归基线
- 在进入页面拆分重构前，建议先保留这套 smoke 作为最低保护网

## 后续待办

- 在 Studio 重构时扩展 report/activity 标签断言
- 视需要为其它 dashboard 页面补更多浏览器 smoke
- 基于这套 smoke 开始下一阶段的 Studio 信息架构重构
