# 02 现状分析

## 文档信息

- Task ID: 202606191000-ua-cards-container-inner-layout
- 需求标题: Cards container 内部布局升级
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: Cards structural layer overview。
- 关键模块: `cardsLayerContainers.ts`。
- 关键组件: `CardsGraphView`、`CardsNodes`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `cardsLayerContainers.ts` | 生成 container 可见 slice 和边投影 | 需要升级 child 内部布局 |
| `ua-cards-layer-containers.test.ts` | container topology 测试 | 需要补内部布局断言 |
| `CardsNodes.tsx` | container frame 渲染 | 可能需要增强 expanded 状态样式 |
| `cards.module.css` | container 样式 | 可能需要调整内部空间视觉 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsGraphView 选择 layer graphSlice
  -> buildCardsLayerContainerSlice
  -> collapsed container 隐藏 child package
  -> expanded container 保留 frame 并显示 child package
  -> buildVisibleEdges / decorateEdge
  -> React Flow 渲染
```

### 2.2 关键调用说明

- expanded state 按 active layer 隔离。
- container frame 和 child package 当前都使用全局坐标。
- child package 没有 `parentId`，不受 container 约束。

## 3. 当前实现机制

### 3.1 功能行为

- 折叠: container node 替代 child package。
- 展开: container node 和 child package 同时可见。
- 边: expanded child 连接 child，collapsed child 投影到 container。

### 3.2 关键逻辑

- container bounds 当前从 child 原始全图坐标取包围盒。
- expanded child 只是提高 `zIndex`，没有重新排布。

### 3.3 已有保护/约束

- 单测覆盖所有边端点可见。
- container 点击不会进入普通 selection/navigation。

## 4. 已知问题

- expanded child 不是 container 内部局部布局。
- container frame 有时像覆盖层，而不是实际分组容器。
- 后续自动 zoom 和动画无法建立在当前松散坐标上。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- `deriveCardsContainers`
- `buildCardsLayerContainerSlice`
- React Flow parent-child node 属性

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 依赖上一轮 container topology 基础能力。

### 6.2 下游影响

- 搜索、筛选、focus、path finder 继续消费 visible nodes/edges。
- React Flow 需要正确理解 parent/extent。

## 7. 现状结论

- 当前方案是否满足需求: 部分满足，只完成基础 container，不满足 UA 内部布局语义。
- 主要缺口: child relative layout、container dynamic size、parent/extent。
- 后续设计重点: 在纯函数中生成 expanded child 的相对坐标和 parentId，并保持边投影契约不变。
