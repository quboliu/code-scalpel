# 01 需求分析

## 文档信息

- Task ID: 202606161422-graph-cards-view-implementation
- 需求标题: 实现 UA 风格 cards graph 视图首条可演示切片
- 日期: 2026-06-16
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/47

## 1. 需求背景

Issue #47 已确认新增 `cards` Graph View Variant。该视图必须和现有 `map` 共用同一图谱事实源，不做 drill-in，不新开第二套 graph。本实现任务先完成可演示原型的前半段：正式 `view=cards` 入口、cards 数据适配、确定性 View Projection、Package Island 与 File Card 首屏渲染。

2026-06-16 追加反馈：

- 当前 cards 视图只能用按钮缩放，鼠标滚轮和触控板无法缩放。
- 当前 Package Island / File Card 是横平竖直的规则网格，本质上没有利用既有地图布局语义。
- 2026-06-17 追加反馈：缩放仍困难，布局仍差，页面不合理；右侧信息栏在整体图布局稳定前先移除。
- 2026-06-17 再追加反馈：package 域分解、叠加且不明显，导致全图像所有文件卡片无序堆放在一起。
- 2026-06-17 追加缺陷：访问 cards 视图时出现 `Cards Graph is not ready` / `geojson 请求失败：400`，错误信息无法说明真实根因。
- 2026-06-17 追加缺陷：Mac 触控板手势缩放仍然很差；小步 `wheel` delta 被吞掉，无法像地图视图一样连续缩放。

## 2. 目标与非目标

### 2.1 目标

- `/codesets/[id]/graph?view=cards` 能进入 cards 视图。
- 缺省和 `view=map` 仍保持现有 MapLibre 视图。
- `engine=rf/g6` 隐藏逃生口暂不破坏。
- cards 首屏常显 Package Island 与 File Card。
- File Card 默认只展示文件名、Scope/package、主导关系摘要和关键指标徽章。
- cards 使用确定性 View Projection，不在前端随机布局。
- 为后续 In-Card Reveal 和 Relationship Info Panel 联动预留数据结构。
- 支持鼠标滚轮和触控板在 cards viewport 内缩放，缩放锚点应落在当前指针位置。
- cards projection 必须从 GeoJSON 几何提取 package/file anchor，保留既有地图预计算坐标语义；不能只是按顺序网格排布。
- 暂时移除右侧信息栏，把完整宽度还给主画布；信息栏等布局稳定后再恢复。
- 缩放应默认进入相对可读状态，并提供更顺滑的滚轮缩放与拖拽平移。
- package 必须在 cards 视图里成为清晰的一级容器；同一 package 的文件卡片必须落在自己的 package 域内，package 域之间不能互相视觉覆盖。
- GeoJSON 请求失败时必须展示后端错误详情；非法 project id 不能被误导性展示为布局未 ready。
- cards viewport 缩放必须支持 Mac 触控板的小步连续 delta；缩放计算不得在交互路径里做两位小数舍入，且不得每个 wheel 事件触发整棵 cards DOM 的 React 重渲染。

### 2.2 非目标

- 本切片不完成完整 symbol In-Card Reveal。
- 本切片不完成完整 Relationship Info Panel 深联动。
- 本切片不新增第二套 graph 数据源。
- 本切片不替换 MapLibre map 视图。
- 本切片不清理旧 `engine=rf/g6`。
- 本轮不重写后端布局算法；cards 只消费现有 GeoJSON 几何和关系事实。
- 本轮不实现右侧详情信息栏；点击后详细内容后续再恢复。

## 3. 用户故事

1. 作为代码阅读者，我希望访问 `/codesets/[id]/graph?view=cards` 看到 cards 视图，以便用卡片方式理解同一套图谱。
2. 作为代码阅读者，我希望缺省 graph 仍是 MapLibre map，以便现有工作流不受影响。
3. 作为代码阅读者，我希望 cards 首屏看到 package island 和 file card，以便先理解文件分布。
4. 作为代码阅读者，我希望 file card 默认信息克制，以便地图仍能扫读。
5. 作为维护者，我希望 cards 投影稳定，以便刷新后布局不抖动。
6. 作为代码阅读者，我希望在 cards 视图里直接用滚轮/触控板缩放，以便像地图一样快速调整视野。
7. 作为代码阅读者，我希望 cards 的空间分布反映预计算地图位置，以便 package/file 位置有解释，而不是普通列表网格。
8. 作为代码阅读者，我希望布局未稳定前不要被右侧栏占空间，以便优先检验主图布局和缩放体验。
9. 作为代码阅读者，我希望每个 package 域清楚包住自己的文件卡片，以便一眼看出文件归属，而不是看到一堆无序卡片。
10. 作为代码阅读者，我希望 cards 加载失败时看到真实错误原因，以便区分布局未生成、URL 错误和后端错误。
11. 作为 Mac 触控板用户，我希望 cards 视图能响应细粒度手势缩放，以便像 MapLibre 地图一样顺滑地缩进和缩出。

## 4. 输入与输出

### 4.1 输入

- 用户输入: URL query `view=cards` / `view=map`。
- 系统输入: 当前 graph API、layout communities、graph nodes/edges、项目 id。
- 系统输入: MapLibre GeoJSON 中的 `district` / `building` geometry、`symbol`、`relEdge`。
- 依赖输入: ADR 0026、ADR 0027、`CONTEXT.md` 领域词汇。

### 4.2 输出

- 页面输出: cards graph 视图首屏。
- 数据输出: 前端 cards view model。
- 日志/指标输出: 暂无新增。

## 5. 影响范围

- Graph 主入口 dispatcher。
- Graph cards 视图组件。
- Cards graph adapter / projection 纯函数。
- 前端测试与构建。

## 6. 约束条件

- 不能破坏现有 `view=map` 和缺省 map 行为。
- `cards` 不能重算第二套关系布局，只能做 View Projection。
- `cards` 必须复用 GeoJSON 坐标作为 projection anchor。
- File Card 不能显示完整代码或完整 symbol 列表。
- 新增前端设计需保持工作型工具风格，避免营销页/landing page。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| cards 数据不足，无法生成真实 Package Island | 首版表达退化 | 中 | 先用现有 package/scope + 文件关系生成可解释 fallback |
| React Flow 旧 `_v2` 参数与正式 `view` 冲突 | 路由语义混乱 | 中 | 顶层 `view` 只认 `map/cards`，内部 grouping 后续用 `group` |
| 卡片过多导致卡顿 | 前端体验差 | 中 | 首版限制可见文件数量并保留后续虚拟化接口 |
| UI 过密 | 不可读 | 中 | 默认只显示轻量 File Card 字段 |
| GeoJSON 坐标过密导致卡片重叠 | 可读性差 | 中 | 使用 anchor pull + 碰撞松弛，保留语义位置但避免重叠 |
| wheel 缩放抢占页面滚动 | 交互混乱 | 低 | 仅在 cards viewport 内阻止默认行为，并保持 scroll anchor |
| package bbox 分散过大导致容器叠加 | 全图像无序堆放 | 高 | cards 视图不直接使用碎片 bbox 做容器尺寸，改为 package-first 容器布局 |
| 小 delta 被 `roundZoom` 吞掉 | Mac 触控板缩放无响应/卡顿 | 高 | 改为高精度 camera ref + rAF 合批；UI 百分比只作为显示值 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 视图切换 | 缺省和 `view=map` 仍为 MapLibre，`view=cards` 进入 cards | 1,2 |
| AC-2 | cards 首屏 | 页面显示 package/file 卡片化地图，不是空白页 | 1,3 |
| AC-3 | File Card 信息密度 | 默认卡片不显示完整代码或完整 symbol 列表 | 4 |
| AC-4 | 投影稳定 | 同一输入生成稳定 cards 位置 | 5 |
| AC-5 | 构建验证 | 前端相关检查通过 | 1-5 |
| AC-6 | 滚轮/触控板缩放 | wheel 后缩放百分比变化，且内容以指针位置为锚缩放 | 6 |
| AC-7 | 非网格布局 | File Card 位置来自 geometry anchor，测试能发现不再是同一行/同一列网格 | 7 |
| AC-8 | 右侧栏移除 | cards 页面不再渲染右侧 Context 信息栏，主画布占满剩余宽度 | 8 |
| AC-9 | package 域清晰 | 每个 File Card 落在所属 Package 容器内，Package 容器之间无视觉重叠 | 9 |
| AC-10 | GeoJSON 错误可诊断 | 后端 400 `Invalid project ID` 会显示到 cards 错误面板，标题不再误称 `not ready` | 10 |
| AC-11 | 触控板小步缩放 | 连续 80 次 `deltaY=-1` 后缩放百分比必须变化，并且正常 cards 页面无 console error | 11 |

## 9. 结论

- 进入现状分析。
- 本任务先做 S-1 到 S-5 可演示原型。
- 无阻塞。
