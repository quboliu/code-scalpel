# 部署与验证

## 文档信息

- Task ID: 202605212222-menu-label-rename
- 日期: 2026-05-21

## 构建检查

- 执行 `npm run build`。
- 结果：✅ 通过，Next.js 构建、类型检查、静态页面生成完成。

## 部署步骤

- 停止旧的 3002 Next dev 进程。
- 清理 `web/app/.next`。
- 执行 `npm run dev -- -H 0.0.0.0 -p 3002`。
- 结果：✅ 3002 已重新启动，日志显示 `Ready in 1600ms`。

## 冒烟验证

- `http://127.0.0.1:3002/` 返回 HTTP 200。
- `http://127.0.0.1:3002/codesets` 返回 HTTP 200。
- `http://192.168.67.3:3002/` 返回 HTTP 200。
- `http://192.168.67.3:3002/codesets` 返回 HTTP 200。

## 页面级验证

- 使用 Chromium headless 渲染首页。
- 首页顶部导航验证结果：✅ 显示 `Code / Diagrams / Agents / Draw`。
- 首页入口卡片验证结果：✅ 显示 `Code / Diagrams / Agents / Draw`。

## 说明

- `/codesets` 等工作台页面需要登录后才渲染完整工作台导航；本次通过源码调用链确认 `TopNavbar` 使用的 i18n key 已全部替换为新文案。
- 3002 与 3000 共用 8080 后端；3002 为 Next dev 服务，性能慢于 3000 的生产容器属于预期差异。
