# 需求分析

## 背景

Cards 领域模式目前已经能展示领域总览、领域详情，并对齐 UA 的单击选中/双击进入详情交互。但当前布局仍是手写网格和行列坐标：

- 领域总览：按简单行列排布。
- 领域详情：package/flow 在左侧纵向排，file/step 在右侧横向排。

UA 的 `DomainGraphView` 使用 ELK 做自动布局，方向为 `RIGHT`，让 domain / flow / step 的位置由图结构决定。

## 目标

- 在 Cards 领域视图中引入 ELK 自动布局。
- 领域总览和领域详情都使用同一套 ELK layout adapter。
- 保留现有 domain/flow/step 节点样式和交互。
- 不新增依赖，复用项目已有 `elkjs`。

## 非目标

- 本任务不改变结构视图布局。
- 本任务不重做数据派生规则。
- 本任务不引入独立后端 domain graph。
- 本任务不实现 UA 全部 layout issue banner 管线，只在前端 fallback 到原坐标。

## 用户故事

- 作为用户，我切换到领域模式时，希望领域卡片不是机械网格，而是根据跨领域关系自动排列。
- 作为用户，我进入领域详情时，希望流程和步骤按关系自然铺开，而不是简单横平竖直堆放。

## 输入输出

- 输入：`CardsDomainSlice` 中的 nodes/edges。
- 输出：ELK 定位后的 nodes/edges，用于 React Flow 渲染。

## 影响范围

- `cardsDomainGraph.ts`
- 新增 `cardsDomainElkLayout.ts`
- `CardsDomainGraphCanvas.tsx`
- 领域模式相关单测

## 风险

- ELK 是异步布局，可能导致首帧空白或频繁重排。
- ELK 异常时不能使领域视图不可用，需要 fallback 到原坐标。
- React Flow `fitView` 必须在布局完成后挂载，避免先按旧坐标 fit。

## 验收

- 单测覆盖 overview/detail 的 ELK 布局，验证节点坐标被 ELK 改写且节点数量不丢。
- 类型检查、构建通过。
- 3000 上真实浏览器验证领域模式可打开、双击进入详情、返回总览。
- console error 为 0。
