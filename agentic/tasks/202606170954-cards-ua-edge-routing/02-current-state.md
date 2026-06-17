# 02 现状分析

## 文档信息

- Task ID: 202606170954-cards-ua-edge-routing
- 需求标题: Cards 视图关系线改造成 Understand Anything 风格
- 日期: 2026-06-17
- 负责人: Codex

## 1. 当前实现

- `cardsMapLibre.ts` 已生成 `file-edge` LineString feature。
- `buildFileEdgeFeatures()` 从 `model.relations` 聚合 file-to-file edge。
- `fileEdgeFeature()` 使用 `curvedLine(fileCenter(source), fileCenter(target), ...)` 生成路径。
- MapLibre layers 中有：
- `cards-file-edge`: 基础边，之前深层级弱显示。
  - `cards-file-edge-selected`: 选中文件的一跳高亮边。

## 2. 当前问题

- 路径从文件卡片中心出发，视觉上会穿过卡片主体。
- 每条边独立计算曲线，没有选中文件级的共享主干或 bundle hub。
- selected edge 只有单层线，缺少 Understand Anything 式柔和 halo / core 质感。
- 当前截图中一跳边虽然不再满屏，但仍像普通工程依赖线，不像卡片图谱里的关系流。

## 3. 保留点

- `cardsModel.relations` 作为唯一关系事实源。
- `file-edge` 作为统一关系路径表达。
- 保留 `file-edge` 统一事实源，点击后显示一跳高亮边。

## 4. 结论

需要在现有 file-edge renderer 上升级路径生成与 layer 风格：边缘锚点、选中态 hub、采样三次贝塞尔路径、halo + core 两层。无需改后端。
