# 202603110938-workspace-api-first-verification-20260311 方案设计

## 候选方案对比

### 方案 A：浏览器优先验证 Studio 页面

优点：

- 贴近最终用户界面

缺点：

- 不利于快速拿到完整响应体
- 不利于精确定位后端链路问题

### 方案 B：CLI 优先验证

优点：

- 可脚本化

缺点：

- 当前 CLI 不覆盖全部工作台能力

### 方案 C：API-first 验证工作台主链路

优点：

- 可直接覆盖完整后端能力
- 响应体完整、证据清晰
- 能精确验证模板、run、artifact、feedback、revision、lineage

缺点：

- 不直接代表 UI 交互体验

## 最终方案与选择理由

选择方案 C。

原因：

- 用户已明确同意 API-first
- 当前阶段的重点是验证工作台能力本身，而非 CLI 或 UI 封装

## 变更点清单

1. 登录并获取 token
2. 确认模板和模板版本
3. 创建 generation run
4. 轮询 run 终态
5. 查询 artifact 列表、content、report
6. 创建并查询 feedback
7. 创建 revision run
8. 查询 lineage

## 接口/数据结构/配置变更

- 无代码与接口变更
- 仅执行 API 验证

## 兼容性影响

- 无代码兼容性影响
- 会在本地环境中新增 generation run / artifact / feedback / revision 数据

## 回滚方案

- 本次为验证任务，不做代码回滚
- 如需清理数据，可后续手动删除本地数据库与卷，或删除测试项目

## 验证方案

- 使用 `curl` 调用 API
- 记录关键响应体
- 对 run、artifact、feedback、revision、lineage 做最小闭环验证
