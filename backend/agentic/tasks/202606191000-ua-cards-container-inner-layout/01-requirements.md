# 01 需求分析

## 文档信息

- Task ID: 202606191000-ua-cards-container-inner-layout
- 需求标题: Cards container 内部布局升级
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

### 1.1 业务背景

上一轮已在 Cards structural layer overview 中接入 container node：折叠时用 container 聚合 package，展开时显示 child package，并保证边只连接可见节点。这是 UA-like container 的基础能力。

### 1.2 触发原因

真实页面冒烟截图显示，展开后 child package 仍沿用原全图布局，container frame 只是覆盖在原位置上。这个表现还没有达到 Understand Anything 的“节点进入容器内部”的交互语义。

### 1.3 当前痛点

- 展开 container 后，child package 仍散布在全图坐标上，不像被 container 收纳。
- container frame 与 child 节点缺少父子关系，后续自动展开、局部缩放和动画难以继续做。
- 视觉上仍可能与其他 package、portal、边混在一起，不利于 UA 全量对标。

## 2. 目标与非目标

### 2.1 目标

- 展开 container 后保留 container frame/header。
- child package 使用 container 内部局部布局，位置落在 container bounds 内。
- 用 React Flow parent/extent 语义表达 container-child 关系。
- 边端点继续只连接当前可见节点：expanded child 连 child，collapsed side 连 container，portal 连 portal。
- 增加单测证明 child 相对位置、container 尺寸和边投影契约。

### 2.2 非目标

- 不实现完整 UA 动画时间线。
- 不引入拖拽编辑或持久化 container layout。
- 不改变后端数据模型、Neo4j 或 Map 色块视图。
- 不重写全部 Cards graph state store。

## 3. 用户故事

1. 作为代码地图使用者，我希望展开 container 后 package 进入容器内部，以便我知道这些 package 属于同一组。
2. 作为代码地图使用者，我希望 container 展开后仍可折叠，以便我能在全局概览和局部细节之间切换。
3. 作为代码地图使用者，我希望边不会连到隐藏 package 或散到容器外，以便关系阅读保持一致。
4. 作为维护者，我希望内部布局是纯函数可测的，以便后续继续实现 UA 动画和缓存。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 layer、点击 container。
- 系统输入: 当前 layer slice、container 派生结果、expanded container state。
- 依赖输入: React Flow node parent/extent 能力。

### 4.2 输出

- 页面输出: expanded container 内部显示 child package，container frame 可折叠。
- 数据输出: 无持久化数据变更。
- 日志/指标输出: 无新增运行时日志。

## 5. 影响范围

### 5.1 涉及模块

- Cards layer container topology。
- Cards React Flow node positioning。
- Cards container 单测。

### 5.2 涉及接口

- 无后端接口。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无数据库变更。

### 5.5 涉及部署/运维

- 需重新构建并部署前端到 3000。

## 6. 约束条件

- 技术约束: child package 的位置必须可由纯函数稳定计算；不能依赖浏览器实际测量才能生成拓扑。
- 兼容性约束: collapsed container、portal、package detail、Map 视图不能退化。
- 性能约束: layer 级节点数可能较多，内部布局必须是 O(n log n) 或更低复杂度。
- 安全/权限约束: 不涉及敏感数据。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| React Flow parent/extent 坐标不兼容 | child 位置错乱或不可见 | 中 | 用单测锁纯函数，用 live 冒烟确认 DOM |
| container 尺寸过小 | child 溢出或遮挡 header | 中 | 根据 child count 动态计算宽高和内边距 |
| 边投影和 parent-child 混用异常 | 边连到错误端点 | 中 | 复用当前 projection 并扩展测试 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | child package 在 container 内部 | 展开后 child node 有 `parentId` 且相对位置在 bounds 内 | US-1 |
| AC-2 | container 可折叠 | 点击 expanded container 后恢复 collapsed package 数量 | US-2 |
| AC-3 | 边端点可见 | 单测证明所有边端点均在可见节点集合中 | US-3 |
| AC-4 | 构建和冒烟通过 | 测试、构建、3000 部署和真实页面冒烟通过 | US-4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 无。
