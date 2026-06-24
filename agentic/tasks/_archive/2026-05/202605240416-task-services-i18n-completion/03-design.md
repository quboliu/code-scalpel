# 方案设计

## 文档信息

- Task ID: 202605240416-task-services-i18n-completion
- 日期: 2026-05-24

## 候选方案对比

### 方案一: 后端按语言返回中文

- 做法: `/observability/overview` 接收 locale，在 Go 服务中返回本地化名称和说明。
- 优点: 前端展示简单。
- 缺点: 改公共接口语义，后端需要知道 UI 语言；错误信息和运维文本混在一起，风险较高。

### 方案二: 前端展示层按稳定 key 映射翻译

- 做法: 保持 API 原样，在 `/tasks/services` 页面按 `service.key`、`service.status`、`metric.key`、`metric.unit`、`link.label` 映射到 i18n 字典。
- 优点: 不改 API contract；符合现有前端 i18n 模式；可对未知动态错误原文兜底。
- 缺点: 需要维护 key 到文案的映射。

### 方案三: 前端按英文原文替换

- 做法: 对 `service.detail`、`link.description` 等英文原文做字典替换。
- 优点: 改动很小。
- 缺点: 对后端文案变化敏感，不如 key 映射稳定。

## 最终方案与选择理由

采用方案二，必要时对少数稳定 detail 原文做兜底映射。理由是 `/observability/overview` 已经提供 `key/status/unit` 等稳定机器字段，前端可以在展示层完成语言切换，同时保留未知错误信息原文，避免影响排障。

## 变更点清单

- 在 `TasksServicesPage` 增加本地化辅助函数:
  - 服务名称: `observability.service.<key>`
  - 服务状态: `observability.status.<status>`
  - 服务详情: `observability.serviceDetail.<key>.<status>`，兜底到已知英文 detail 映射，再兜底原文。
  - 运维入口: 基于 link label 推导 key 后翻译 label/description。
  - 指标名称: `observability.metric.<key>`。
  - 指标单位: `observability.unit.<unit>`。
- 在 `i18n.tsx` 补充英文和中文文案。
- 增加前端回归测试，验证中文和英文 locale 下的服务页数据驱动文本。

## 接口、数据结构、配置变更

- 接口变更: 无。
- 数据结构变更: 无。
- 配置变更: 无。

## 兼容性影响

- 已知 key 会本地化展示。
- 未知 key 或未知错误 detail 会继续显示后端原文，保证兼容新增服务和真实错误信息。
- 英文 locale 保持原有文案。

## 回滚方案

- 回滚本任务修改的前端页面、i18n 字典、测试和文档即可。
- 因未修改后端接口、配置和数据库，无需数据回滚。

## 验证方案

- 运行针对 `/tasks/services` 本地化的前端测试。
- 运行前端测试或至少相关测试文件。
- 运行 `npm run build`。
- 使用浏览器或测试 DOM 验证中文 locale 下不再出现 `Current request served by API server`，并出现对应中文文案。
