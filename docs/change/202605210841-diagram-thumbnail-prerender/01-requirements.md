# 需求分析

## 文档信息

- Task ID: 202605210841-diagram-thumbnail-prerender
- 日期: 2026-05-21
- 任务分级: **P 级**（评审后上调：新增部署容器 + `diagram_sets` 加
  `thumbnail_status` 列，属部署变更 + 库结构变更）
- 关联调研: docs/change/202605210837-diagram-thumbnail-perf-analysis
- 方案评审: 见 review-feedback.md 与 03-design.md 第十节

## 需求背景

`/diagram-sets` 列表页每张图集卡片的预览图当前在浏览器实时渲染，且渲染结果
零缓存。前置调研（202605210837）已用一手证据确认：

- 数据库 143 行 diagram_sets，`thumbnail` 字段填充率 0，可渲染引擎 141。
- `DiagramCard` 的第一级 `<img>` 快路径是死代码，所有卡片掉进客户端实时渲染。
- 每次打开页面 → 141 张全部从零重渲染；滑动时卡片碰到视口才开渲 → 必然
  「先空白后渲染」。

用户体感：每次打开或滑动，预览图都要经历一次「从空白到渲染」的加载过程。

## 目标

采用业界标准方案根治该问题：**预览缩略图改为一次性预渲染成静态图片产物并
持久化，列表卡片只展示 `<img loading="lazy">`，由浏览器 HTTP 缓存接管。**

## 非目标

- 不改造 `/draw` 编辑器与 `/diagram-sets/[id]` 详情页的实时预览（那里需要
  交互式实时渲染，本任务不动）。
- 不引入列表虚拟滚动（独立优化项，与本任务正交）。
- 不做缩略图的人工裁剪 / 自定义封面上传。

## 输入输出

- 输入：`diagram_sets` 表每行的 `engine` + `source`。
- 输出：每行对应一张预渲染缩略图（静态图片），其可访问 URL 写入
  `diagram_sets.thumbnail` 字段。

## 影响范围

- 后端：缩略图渲染与持久化逻辑（挂在已有 `diagramsets.Indexer` 流水线）。
- 存储：MinIO 新增缩略图对象前缀。
- 前端：`DiagramCard` grid 模式 `<img>` 分支补 `loading="lazy"`/`decoding`。
- 部署：视最终渲染后端选型，可能新增渲染容器（见 03-design.md）。

## 约束条件

- `diagram_sets.thumbnail` 列复用现有 `varchar(512)` 存对象 key（不内联
  SVG）；另新增 `thumbnail_status` 列（评审要求，见 03-design.md §10）。
  表结构变更仅限「新增一列」，无破坏性 DDL。
- LLM / 对象存储凭证按既有纪律处理，不落盘明文、不 echo。
- 缩略图渲染失败不得阻断图集的创建 / 更新 / 索引主流程（降级到占位图）。
- 前端 `DiagramCard` 的三级 fallback（thumbnail → 客户端渲染 → 占位）必须
  保留，保证新图在缩略图就绪前仍可见。

## 风险点

- mermaid / graphviz 当前只有客户端渲染能力，服务端预渲染需要新的渲染后端，
  涉及部署配置变更——这是本任务的核心设计决策点。
- MinIO 对象 URL 的稳定性与访问鉴权（presigned URL 会过期，不适合长期
  `<img src>`）。
- 存量 143 行需一次性回填缩略图。

## 验收标准

1. `/diagram-sets` 列表页所有可渲染引擎的卡片显示预渲染缩略图，走 `<img>`
   分支，不再触发客户端 `GraphRenderer`。
2. 二次打开页面时，缩略图来自浏览器缓存，无「空白→渲染」过程。
3. 新建 / 更新图集后，其缩略图在后台流水线完成后自动出现。
4. 缩略图渲染失败时，卡片降级到客户端渲染或占位图，不报错、不白屏。
5. 后端 `go build` / `go vet`、前端 `tsc` / `next build` 通过。
6. 症状级验证：实际在浏览器打开 `/diagram-sets`，确认卡片直接出图、
   刷新后秒出。
