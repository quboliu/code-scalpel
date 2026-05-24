# 202603111000-studio-browser-smoke-automation-20260311 现状分析

## 当前功能实现位置

- 手工浏览器验证逻辑目前只存在于临时命令中，没有落成仓库脚本
- Studio 页面实现位于 `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- 登录态依赖 `localStorage` token 与 `useAuthStore`

## 关键代码路径

- `/login` 页面提交登录表单后进入 `/projects`
- dashboard 页面依赖前端登录态决定是否重定向
- Studio 页面消费模板、runs、artifacts、report、feedback、lineage 等数据

## 数据流/调用链

1. 浏览器打开 `/login`
2. 提交登录表单
3. 获取前端登录态
4. 访问 `/projects/<id>/studio`
5. 页面加载并请求受保护 API
6. DOM 展示工作台关键信息

## 已知问题

- 当前 smoke 没有固定入口，复用性差
- 手工脚本散落在会话中，后续无法稳定回归
- 需要同时兼容中文与英文文案检查

## 与本次需求相关的模块、接口、配置

- `web/app/package.json`
- `web/app/src/app/login/page.tsx`
- `web/app/src/app/(dashboard)/layout.tsx`
- `web/app/src/app/(dashboard)/projects/[id]/studio/page.tsx`
- `scripts/`

## 可能受影响的上下游

- 本地开发与回归验证流程
- 后续 Studio 页面重构时的回归基线
