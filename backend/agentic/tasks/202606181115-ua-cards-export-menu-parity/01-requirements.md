# 01 需求分析

## 文档信息

- Task ID: `202606181115-ua-cards-export-menu-parity`
- 需求标题: Cards ExportMenu 对齐 UA 当前图导出语义
- 日期: 2026-06-18
- 负责人: Codex
- 关联需求/工单: Cards 视图全量对标 Understand Anything

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在持续对标 Understand Anything 的 dashboard。导出菜单是 UA 的核心工具之一，用于把当前图导出为 PNG、SVG 或 JSON。

### 1.2 触发原因

本地 Cards 已经有导出菜单，并扩展出 overview JSON、nodes CSV、edges CSV。但对照 UA 后发现，“当前图”导出必须严格基于当前 ReactFlow 可见图；如果把 hidden 节点或两端不可见的边也导出，会让导出结果与用户正在看的画布不一致。

### 1.3 当前痛点

- `reactFlow.getNodes()` 可能包含 `hidden` 节点。
- `reactFlow.getEdges()` 可能包含 hidden 边或端点已隐藏的边。
- PNG/SVG/当前视图 JSON 的导出语义没有被测试固定。
- 真实前端只验证菜单能打开还不够，必须验证导出项能触发下载路径。

## 2. 目标与非目标

### 2.1 目标

- 对齐 UA 的“当前图导出”语义：PNG、SVG、当前视图 JSON 只导出当前可见节点和可见边。
- 保留本地扩展项：概览 JSON、节点 CSV、边 CSV。
- 对空可见图给出明确错误提示。
- 补纯函数测试和真实前端冒烟。

### 2.2 非目标

- 不移除本地扩展导出项。
- 不改变后端 API 或图谱数据结构。
- 不重做导出菜单视觉。
- 不接入浏览器原生文件系统 API。

## 3. 用户故事

1. 作为 Cards 使用者，我希望导出的 PNG/SVG 与当前画布可见内容一致，以便分享给别人时不会出现隐藏节点。
2. 作为 Cards 使用者，我希望当前视图 JSON 只包含当前可见节点和边，以便后续分析不会混入已过滤内容。
3. 作为维护者，我希望导出语义有测试覆盖，以便后续改过滤、切片或布局时不会破坏导出结果。

## 4. 输入与输出

### 4.1 输入

- 用户输入: ExportMenu 中的导出按钮点击。
- 系统输入: ReactFlow 当前 nodes、edges、viewport；CardsGraphModel。
- 依赖输入: UA ExportMenu 当前图导出语义。

### 4.2 输出

- 页面输出: 导出菜单、错误提示、下载行为。
- 数据输出: PNG、SVG、当前视图 JSON、overview JSON、nodes CSV、edges CSV。
- 日志/指标输出: PNG/SVG/JSON 导出失败时保留 console/error 或 alert 路径。

## 5. 影响范围

### 5.1 涉及模块

- Cards ExportMenu。
- Cards export payload 工具。
- Cards export 单元测试。

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无持久化数据变更。

### 5.5 涉及部署/运维

- 需要重新构建并部署 3000 前端。

## 6. 约束条件

- 技术约束: 仍使用 ReactFlow 当前实例作为当前图导出来源。
- 兼容性约束: CSV 和 overview 导出保持全量资产清单语义。
- 安全/权限约束: 不引入额外浏览器权限。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 错误过滤掉可见边 | 导出图缺线 | 中 | 单测覆盖端点可见、edge hidden、node hidden |
| PNG 在 headless 或浏览器环境下编码失败 | 用户无法导出图片 | 低 | 保留 alert 错误态和 SVG/JSON 替代路径 |
| 下载冒烟难以读取真实文件 | 验证弱 | 中 | 用 Puppeteer 监听下载事件和 DOM 断言 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 当前视图 JSON 只含可见图 | hidden 节点、hidden 边、端点不可见边不进入 JSON | 2, 3 |
| AC-2 | SVG/PNG 基于可见图 | `buildCardsCleanSvg` 不渲染 hidden 节点和无效边 | 1, 3 |
| AC-3 | 空可见图错误态 | 当前图无可导出节点时提示 `noGraphData` | 1 |
| AC-4 | 真实页面导出菜单可用 | 3000 Cards 打开导出菜单并触发 JSON 下载，无 console error | 1, 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 否。
