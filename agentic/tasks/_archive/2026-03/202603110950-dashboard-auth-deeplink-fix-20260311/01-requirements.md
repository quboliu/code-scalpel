# 202603110950-dashboard-auth-deeplink-fix-20260311 需求分析

## 需求背景

在 Studio 页面级冒烟中，已发现一个真实问题：用户登录后如果通过整页硬导航直接访问项目深链接，前端会回到 `/login`，导致刷新页面或直接打开书签链接时体验异常。

## 目标

- 修复 dashboard 页面在冷加载深链接场景下的误重定向问题
- 保持未登录用户仍会被正确拦截并跳转到 `/login`
- 不改变现有登录协议、token 存储方式和 API 行为

## 非目标

- 不重构整套鉴权体系
- 不引入服务端 session 或中间件鉴权
- 不修改后端登录接口

## 输入输出

### 输入

- 浏览器 `localStorage` 中已存在的 token
- dashboard layout 冷加载时的初始前端状态

### 输出

- 已登录用户刷新或直接打开 dashboard 深链接时可正常停留在目标页面
- 未登录用户仍被重定向到 `/login`

## 影响范围

- `web/app/src/app/(dashboard)/layout.tsx`
- 必要时 `web/app/src/stores/useAuthStore.ts`

## 约束条件

- 先分析、后设计、再实施
- 保持最小修改范围
- 所有落盘文档使用中文

## 风险点

- 若门槛设计不当，可能导致未登录用户停留在 loading 状态
- 若状态初始化不清晰，可能影响 dashboard 其它页面

## 验收标准

- 已登录用户直接访问 `/projects/<id>/studio` 不再被打回 `/login`
- 未登录用户访问 dashboard 路径仍然会进入 `/login`
- `npm --prefix web/app run build` 通过
- 页面级手工 smoke 通过
