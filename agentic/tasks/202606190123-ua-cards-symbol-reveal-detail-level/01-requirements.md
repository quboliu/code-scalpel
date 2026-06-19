# 01 需求分析

## 文档信息

- Task ID: 202606190123-ua-cards-symbol-reveal-detail-level
- 需求标题: UA Cards 符号 reveal 自动提升详情层级
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: Cards 视图持续对标 Understand Anything 全量能力

## 1. 需求背景

### 1.1 业务背景

Cards 视图需要对齐 Understand Anything 的“点击/搜索到节点后右侧展示节点详情”的原生交互。当前页面已有搜索、文件子节点列表和关系列表等入口，但 symbol 节点在默认 file detail level 下可能不可见。

### 1.2 触发原因

上一轮 live 冒烟中发现：从搜索结果点击 rendered symbol，或从文件详情的符号子节点进入 symbol 后，右侧详情没有显示 symbol，而是回到项目概览。

### 1.3 当前痛点

- 默认 `file` detail level 会关闭 `filters.nodeKinds.symbol`。
- 程序化 reveal 到 symbol 时，没有同步提升到 `symbol` detail level。
- `CardsGraphView` 的可见节点保护逻辑发现 selected symbol 不在 `visibleNodeIds` 后清空 selection，导致右侧信息面板回到概览。

## 2. 目标与非目标

### 2.1 目标

- 当用户明确从搜索、侧栏、关系或其它 reveal 入口进入 symbol 时，自动切到 symbol detail level。
- 保留 `visibleNodeIds` 清空保护，不删除防 stale selection 的机制。
- 保证 rendered symbol 可以稳定显示右侧 InfoPanel。
- 补充测试覆盖“symbol reveal 需要提升 detail level”的规则。

### 2.2 非目标

- 不改变默认初始 detail level。
- 不强制显示所有隐藏/聚合 symbol；未渲染 symbol 仍按现有模型回落到文件。
- 不重写搜索排序和布局算法。
- 不改后端数据。

## 3. 用户故事（User Stories）

1. 作为 Cards 视图用户，我希望搜索到一个已渲染符号并点击后能直接看到符号详情，以便不被带回项目概览。
2. 作为 Cards 视图用户，我希望从文件详情中的已渲染符号进入时，页面自动展示符号节点，以便完成 drill-in 阅读。
3. 作为维护者，我希望该行为有集中规则和测试，以便后续新增 reveal 入口时不会重复漏掉 symbol detail level。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 搜索结果点击、文件子节点点击、关系节点点击、其它 programmatic reveal。
- 系统输入: `CardsSelection`、当前 filters/detail level、当前 active package/layer。
- 依赖输入: Cards graph model 的 nodeToSelection。

### 4.2 输出

- 页面输出: rendered symbol 被 reveal 后，detail level 自动切到 symbol，右侧 InfoPanel 显示 symbol 详情。
- 数据输出: 无。
- 日志/指标输出: 无。

## 5. 影响范围

### 5.1 涉及模块

- CardsGraphView reveal 入口。
- Cards detail level 工具函数。
- Cards detail level / 搜索相关测试。

### 5.2 涉及接口

- 无。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无。

### 5.5 涉及部署/运维

- 需要重新构建并部署 frontend 到 3000。

## 6. 约束条件

- 技术约束: 不删除可见节点保护逻辑；只在明确 symbol reveal 时提升 detail level。
- 时间约束: 作为持续 UA 对标切片，需要小步闭环。
- 兼容性约束: 不能改变默认 file-level 浏览体验。
- 安全/权限约束: 无。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 自动切到 symbol level 让画布节点变多 | 局部性能压力上升 | 中 | 只在用户明确 reveal symbol 时触发 |
| 聚合 symbol 被误提升 | 仍无法显示真实 symbol | 中 | 只根据实际 selection.kind 判断；聚合候选仍回落文件 |
| 影响用户自定义 filter | 用户选择被覆盖 | 中 | 限定在明确 symbol reveal 入口，这是用户意图优先 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | symbol reveal 触发 detail level 提升 | 规则函数对 symbol selection 返回 true，对 file/package/layer 返回 false | US-1, US-2, US-3 |
| AC-2 | 搜索入口使用统一 reveal 逻辑 | 搜索结果为 symbol 时会调用 symbol detail level 提升，再 reveal selection | US-1 |
| AC-3 | 侧栏入口使用统一 reveal 逻辑 | InfoPanel / Files / Trail reveal symbol 时使用同一个 wrapper | US-2, US-3 |
| AC-4 | 验证闭环 | 单测、lint/typecheck/build、3000 live 冒烟通过 | US-1, US-2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 否。
