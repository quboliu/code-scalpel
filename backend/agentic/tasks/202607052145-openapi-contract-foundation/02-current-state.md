# 02 现状分析

- **task-id**：202607052145-openapi-contract-foundation

## 契约同步现状

- 后端 Gin 无 swagger 注解；304 个路由方法无机器可读契约；
- 前端 `src/lib/api.ts`（4397 行）内 254 个手写 interface，前后端靠肉眼同步——无门禁；
- 真实响应形状（curl 部署实例采集，证据驱动）：AuthResponse `{token, user{id,email,display_name}}`、User `{id,email,display_name}`、ProjectList `{projects[],total,page,page_size}`、Project 21 字段、error `{error,details}`（全端点一致）。

## 关键事实

- api.ts 的 User/AuthResponse 与真实响应逐字一致（可安全迁生成别名）；Project 用 `source_type: 'git_url'|'zip_upload'` 等更窄联合类型且被大量调用点消费（迁移需先在 spec 收窄，本期留守）；
- 前端 A7 已入库 lockfile + CI；A4 刚重构 api.ts 运行时（本任务只碰类型定义，不碰运行时）；
- openapi-typescript 7.x 可用（组长环境 npx 可拉取；codex 沙箱网络受限，故前端接线由组长亲自完成）。
