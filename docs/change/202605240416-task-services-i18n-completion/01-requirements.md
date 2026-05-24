# 需求分析

## 文档信息

- Task ID: 202605240416-task-services-i18n-completion
- 日期: 2026-05-24
- 任务分级: A 级

## 需求背景

用户反馈 `http://192.168.67.3:3000/tasks/services` 页面汉化切换不完整，典型症状是中文界面中仍显示 `Current request served by API server` 这类英文内容。该页面属于任务中心的服务监控视图，展示服务健康、运维入口、Worker 池和派生指标，必须随语言切换展示中文或英文。

## 目标

- 补齐 `/tasks/services` 页面所有用户可见的静态文本与后端返回展示字段的中英文切换。
- 保留 API 返回字段作为稳定数据契约，不把服务状态、指标 key 等机器字段改成中文。
- 对后端错误信息、HTTP 状态等动态诊断文本保留原文，避免误译造成排障信息失真。
- 增加回归验证，覆盖中文模式下用户指出的英文泄漏。

## 非目标

- 不重构全站 i18n 架构。
- 不修改 `/observability/overview` 公共响应结构。
- 不调整服务健康检查、Prometheus 查询或 Worker 池采集逻辑。
- 不处理其他页面的历史硬编码文本。

## 输入输出

- 输入: 当前 locale、`api.observability.get()` 返回的 services、links、metrics、worker_pools。
- 输出: `/tasks/services` 页面根据 locale 展示本地化后的服务名称、服务详情、状态、运维入口说明、指标名称和单位。

## 影响范围

- `web/app/src/app/(dashboard)/tasks/services/page.tsx`
- `web/app/src/lib/i18n.tsx`
- 相关前端测试文件
- 本任务交付文档

## 约束条件

- 必须先完成需求分析、现状分析、方案设计，再实施代码。
- 落盘文档使用新加坡中文。
- 不改变 API contract；翻译逻辑放在前端展示层。
- 验证必须包含症状级证据，不能只用 build/test 通过替代页面文本验证。

## 风险点

- 后端 `detail` 可能包含真实错误信息，全部翻译会隐藏故障细节。
- 只处理示例字符串会漏掉同页其他数据驱动英文文本。
- 指标单位如果过度翻译，可能影响运维人员对 Prometheus 指标的理解。

## 验收标准

- 中文 locale 下，服务健康卡片不再显示 `Current request served by API server`。
- 中文 locale 下，已知服务详情、状态、运维入口说明、指标名称和可翻译单位均显示中文。
- 英文 locale 下，现有英文显示不回退。
- TypeScript/build 或可用的前端测试通过。
- 交付文档与命令记录完整落盘。
