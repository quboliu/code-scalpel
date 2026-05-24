# 交付总结与闭环

## 文档信息

- Task ID: 202605240416-task-services-i18n-completion
- 日期: 2026-05-24

## 变更说明

本次补齐了 `/tasks/services` 页面数据驱动字段的中英文切换。页面原本只对标题、按钮等静态文本调用 `t(...)`，但直接展示后端返回的服务名称、状态、详情、运维入口说明、指标名称和单位，导致中文界面仍出现 `Current request served by API server` 等英文。

已修改:

- `web/app/src/app/(dashboard)/tasks/services/page.tsx`
  - 按 `service.key/status` 本地化服务名称、状态和已知健康详情。
  - 按 quick link label 本地化运维入口名称和说明。
  - 按 `metric.key/unit` 本地化指标名称和可翻译单位。
  - 未知动态错误信息继续显示后端原文。
- `web/app/src/lib/i18n.tsx`
  - 补充 observability 服务、状态、详情、链接、指标、单位的中英文文案。
- `web/app/src/__tests__/tasks/services-i18n.test.tsx`
  - 增加中文和英文 locale 的页面级回归测试。
- `docs/change/202605240416-task-services-i18n-completion/`
  - 补齐任务流程文档和命令记录。

未发生:

- 无公共接口变更。
- 无配置变更。
- 无数据库变更。
- 无后端服务健康逻辑变更。

## 为什么这么改

最终选择前端展示层翻译，而不是让后端按语言返回中文。原因是 `/observability/overview` 已经提供稳定机器字段，前端 i18n 是当前系统既有模式；同时保留未知错误原文可以避免把真实故障信息误译或遮蔽。

## 验收闭环

- 需求是否完成: 已完成。
- 用户指出的 `Current request served by API server`: 中文 locale 下已显示为 `当前请求由 API 服务处理`。
- 同页同类字段: 服务状态、服务详情、运维入口说明、指标名称和单位已补齐本地化。
- 英文模式: 已通过测试确认不回退。
- 构建验证: `npm run build` 已通过。
- 回归测试: `npm test -- --run src/__tests__/tasks/services-i18n.test.tsx` 已通过。

## 已知限制

- 真实后端错误信息、HTTP 状态和未知新增 key 继续显示原文。这是有意保留的排障兼容策略。
- 未持有已登录浏览器态，因此真实环境截图验证未执行；已用页面级测试模拟真实 API 响应完成症状级断言。

## 上线建议

可发布。发布后建议在中文界面登录访问 `/tasks/services`，重点扫一遍服务健康、运维入口和指标区域是否还有新增后端 key 未覆盖。

## 回滚预案

回滚本任务提交即可。由于没有接口、配置和数据库变更，不需要额外数据回滚。
