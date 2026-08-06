# 01 需求分析

## 文档信息

- Task ID: 202606190936-ua-cards-layer-container-ui
- 需求标题: Cards 视图 layer container 可视化
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在对标 Understand Anything 的原生 UI 与交互。上一轮已完成 layer portal parity，并建立了 container 派生模型，但 layer 内 package 仍直接散列为普通卡片，缺少 UA 风格的 grouping/container 视觉层。

### 1.2 触发原因

用户要求继续推进 UA 全量对标，并明确该并行的并行，加快进度。

### 1.3 当前痛点

- layer overview 中 package 数量较多时仍像平铺节点，没有 UA 式分组结构。
- 已有 container 数据模型尚未接入真实 React Flow 画布。
- 如果直接隐藏 child package 而不投影边，边会连到不可见节点，造成丢边或错误连线。

## 2. 目标与非目标

### 2.1 目标

- 在 Cards structural layer overview 中引入 UA-like container node。
- 将 layer 内 package 节点按 folder/community container 聚合。
- 点击 container 后展开原始 package 卡片；再次点击可折叠。
- portal 节点保持顶层，不被 container 吞掉。
- 边必须投影到当前可见节点，不允许指向隐藏 package。
- 增加纯函数单测覆盖 container 折叠、展开、混合状态和 portal 保持顶层。

### 2.2 非目标

- 不改 Neo4j/后端数据模型。
- 不改变原 Map 色块视图。
- 不在本轮完成 UA container 的全部动画、拖拽、自动缩放展开等高级体验。
- 不改变 package detail 内 file/symbol 布局。

## 3. 用户故事

1. 作为代码地图使用者，我希望在 layer overview 中先看到 package 的分组容器，以便快速理解这一层的结构区域。
2. 作为代码地图使用者，我希望点击 container 后能看到里面的原始 package 卡片，以便继续进入 package detail。
3. 作为代码地图使用者，我希望 portal 节点仍然指向其他 layer，以便跨层导航不被分组遮蔽。
4. 作为代码地图使用者，我希望关系边只连接当前可见节点，以便不会看到连向隐藏节点的异常线条。
5. 作为维护者，我希望 container 拓扑是纯函数并有单测，以便后续继续对标 UA 时可以安全重构 UI。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 layer、点击 container、点击 package、筛选、搜索。
- 系统输入: `CardsGraphModel.packageOverviewByLayer`、已有 package/portal nodes、已有 package/portal edges。
- 依赖输入: `deriveCardsContainers`、`aggregateCardsContainerEdges`。

### 4.2 输出

- 页面输出: layer overview 显示 container 卡片、顶层 portal、展开后的 package 卡片和投影后的边。
- 数据输出: 无持久化数据变更。
- 日志/指标输出: 无新增运行时日志。

## 5. 影响范围

### 5.1 涉及模块

- Cards structural graph view。
- Cards node rendering。
- Cards filtering/search/selection 辅助逻辑。
- Cards container topology tests。

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据库或本地存储结构变更。

### 5.5 涉及部署/运维

- 需重新构建并部署前端到 3000。

## 6. 约束条件

- 技术约束: 必须复用 React Flow 和现有 Cards 数据流；container 投影必须发生在通用过滤/搜索/高亮之前。
- 时间约束: 当前迭代需保持垂直闭环，不能扩成全量 UA container 子系统。
- 兼容性约束: Map 视图、domain/knowledge mode、package detail 不能退化。
- 安全/权限约束: 不涉及鉴权和敏感数据。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 边投影错误 | 边消失或连向隐藏节点 | 中 | 抽成纯函数并覆盖折叠/展开/混合测试 |
| container 参与筛选后被误隐藏 | layer overview 结构不可见 | 中 | 增加 `container` node kind 默认开启 |
| selection/search 与 container 混用 | 点击或搜索状态异常 | 中 | container 作为非 selection 节点处理，只提供展开折叠 |
| 视觉与 UA 不完全一致 | 对标不足 | 中 | 本轮先完成结构基础，后续继续细化视觉/动画 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | layer overview 有 container 节点 | 进入 layer 后能看到 `ua-cards-container-node` | US-1 |
| AC-2 | container 可展开/折叠 | 点击 container 后 package 子节点出现或恢复聚合 | US-2 |
| AC-3 | portal 保持顶层 | container 化后 portal 节点仍可见且可导航 | US-3 |
| AC-4 | 边只连接可见节点 | 单测证明折叠/展开/混合状态没有边指向隐藏 child | US-4 |
| AC-5 | 构建与冒烟通过 | 单测、前端构建、3000 部署和真实页面冒烟通过 | US-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无需用户继续确认，按当前 UA 对标方向推进。
- 是否存在阻塞: 无。
