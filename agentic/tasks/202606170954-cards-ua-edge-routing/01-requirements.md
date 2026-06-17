# 01 需求分析

## 文档信息

- Task ID: 202606170954-cards-ua-edge-routing
- 需求标题: Cards 视图关系线改造成 Understand Anything 风格
- 日期: 2026-06-17
- 负责人: Codex

## 1. 需求背景

Cards 视图已经迁到 MapLibre，并补回了 file-level 聚合关系边。但当前选中态关系线仍偏工程图：线从文件卡片中心附近穿过，单条线视觉很粗，缺少 Understand Anything 中那种柔和、成束、从卡片边缘自然出入的关系流。

用户明确要求：可以在 Cards 视图中重做线条，改成 `https://understand-anything.com/` 中一模一样的风格。这里的重点不是简单调淡线条，而是重做线条组织方式。

## 2. 目标与非目标

### 2.1 目标

- 保留既有 `cardsModel.relations` → file-level 聚合边事实源，不另起关系语义。
- 将 file edge 路径从“中心直连/普通曲线”改为“卡片边缘锚点 + 柔和曲线 + 选中态公共 hub”。
- 选中文件后，一跳边呈现轻、柔、有共享主干和分支感的 UA-style 关系流。
- 普通关系边暂不渲染，只保留点击选中文件后的一跳路径边，避免玻璃丝。
- 用真实 3002 前端验证：Cards 可加载、edge feature 存在、点击后 selected edge 可见、console error 为 0。

### 2.2 非目标

- 不实现完整 force-edge bundling 全局算法。
- 不改变后端 GeoJSON/数据库。
- 不把所有 symbol relation 默认铺满。
- 不重做 package/file 布局。

## 3. 用户故事

1. 作为图谱用户，我点击一个文件后，希望相关边线像 Understand Anything 一样从卡片边缘自然流出，而不是粗线穿过卡片。
2. 作为图谱用户，我希望一跳关系线成束、有主干和分支感，以便知道这些边都属于当前选中文件。
3. 作为工程维护者，我希望 Cards 关系线仍然复用当前 `file-edge` 事实，不产生第二套 focus line。

## 4. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 边缘锚点 | `file-edge` LineString 首末点不在文件卡片中心，而是从卡片边缘外侧出入 |
| AC-2 | UA-style 选中态 | 选中文件的一跳边通过 halo + core 两层显示，线条柔和且共享一段主干 |
| AC-3 | 无玻璃丝 | 普通 `cards-file-edge` layer 保留但不渲染，未点击时不铺背景线 |
| AC-4 | 真实前端通过 | 3002 真实页面 `file-edge` feature 存在，点击文件后 `cards-file-edge-selected` 可见，console error 为 0 |

## 5. 结论

进入现状分析和设计。该任务是 A 级前端可视化改造，继续在 `feat/graph-cards-view` 分支上实施。
