# 202603111000-studio-browser-smoke-automation-20260311 修改说明

## 改了什么

- 新增 `scripts/studio-browser-smoke.mjs`，实现可重复执行的 Studio 浏览器 smoke。
- 在 `web/app/package.json` 中新增 `smoke:studio` 命令入口。
- 脚本会自动启动 Chromium、执行登录与深链接校验，并输出 HTML/JSON 证据。

## 为什么这么改

- 当前工作台验证仍依赖临时命令和手工操作，不利于后续页面重构时稳定回归。
- 固化 smoke 入口后，可以在后续 Studio 拆页重构时快速判断主路径是否被破坏。

## 改动了哪些文件

- `scripts/studio-browser-smoke.mjs`
- `web/app/package.json`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/01-requirements.md`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/02-current-state.md`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/03-design.md`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/04-verification.md`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/05-change-summary.md`
- `docs/change/202603111000-studio-browser-smoke-automation-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：新增本地脚本入口
- 接口变更：无
- 数据变更：仅生成本地 smoke 证据文件

## 是否需要回滚预案

- 需要，移除脚本与命令入口即可

## 已知限制

- 目前依赖系统 Chromium 或用户通过环境变量指定浏览器路径
- 目前只覆盖 Studio 最关键的登录态与深链接主路径
- 暂未覆盖 report/activity 标签页的细粒度断言
