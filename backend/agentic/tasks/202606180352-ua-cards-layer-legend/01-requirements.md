# 01 需求分析

## 背景

UA 原生有 `LayerLegend`，用于展示当前图谱的 layer 列表、颜色和节点数量，并在进入 layer detail 时突出当前 layer。Cards 当前只在画布卡片和右侧概览中隐含 layer 信息，缺少一个扫视型图例。

## 目标

- 新增 Cards 专用 LayerLegend。
- 展示 layer 数量、每个 layer 的颜色、名称和文件数量。
- 进入某个 layer 时高亮 active layer，并弱化其他 layer。
- 不把 legend 继续塞进已拥挤的 Header。
- 图例必须可扫视，不能覆盖第一排节点卡片。
- 支持中文和 English。

## 非目标

- 不改变 layer 派生算法。
- 不改变 package/file/symbol 布局。
- 不新增 layer 筛选行为；legend 本切片先只展示。

## 用户故事

1. 作为用户，我希望在画布上直接看到当前项目有哪些 layer。
2. 作为用户，我进入某个 layer 后，希望仍能知道自己位于哪个 layer。
3. 作为开发者，我希望图例使用 Cards model 的 layer 事实源，不维护另一份 layer 列表。

## 验收

- 项目总览中显示 layer legend。
- 进入 layer/package 后 active layer 高亮。
- legend 不遮挡 breadcrumb，不挤压 header，不覆盖可见节点。
- 真实浏览器验证 console error 为 0。
