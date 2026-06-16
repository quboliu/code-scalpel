# 01 需求分析

## 文档信息

- Task ID: 202606161413-graph-cards-view-prd
- 需求标题: UA 风格 cards 图谱视图 PRD
- 日期: 2026-06-16
- 负责人: Codex
- 关联需求/工单: https://github.com/quboliu/code-scalpel/issues/47

## 1. Problem Statement

当前 `/codesets/[id]/graph` 的 MapLibre 色块地图已经承担主图谱视图，但它偏“地图/地块/道路”表达。用户希望新增一个受 Understand-Anything 启发的 `cards` 视图：仍坚持全部铺开在同一张大地图上，不做 drill-in，不新开第二套图谱；但用卡片化 UI 更清楚地展示 package island、file card、symbol 细节、关系解释和侧边信息框。

这个视图必须解决一个核心问题：如果同一个 package 的文件不强行聚成一团，而是依据关系邻域分布成多个 Package Island，那么每个文件为什么在那里、每个包岛为什么形成，都必须可解释。否则打散只是视觉噪声，不如聚合。

## 2. Solution

新增 `cards` Graph View Variant，入口为 `/codesets/[id]/graph?view=cards`。现有 MapLibre 视图保持默认 `view=map`。两个视图共享同一分析版本、语义世界坐标、实体索引、RelationshipPath 与解释事实源；`cards` 只应用自己的 View Projection，用于卡片防重叠、排版、留白、边线避让、选中态展开和 zoom LOD。

首版默认常显 Package Island 与 File Card。Symbol 不在初始全量层铺满，而通过 In-Card Reveal 在高 zoom 或选中文件时于同一文件卡片内部显现。完整代码、完整 symbol 列表、详细关系路径和 LLM 解说进入 Relationship Info Panel，不塞进地图卡片。

## 3. User Stories

1. 作为代码阅读者，我希望在同一张大地图上切换 `map` 和 `cards` 视图，以便用不同表现方式理解同一套图谱事实。
2. 作为代码阅读者，我希望 `cards` 视图不跳转、不 drill-in，以便始终保留全局上下文。
3. 作为代码阅读者，我希望默认看到 Package Island 和 File Card，以便先理解项目结构和文件分布。
4. 作为代码阅读者，我希望同一个 package 可以形成多个包岛，以便看到它在不同关系邻域中的真实分布。
5. 作为代码阅读者，我希望点击 package 后看到包岛数量、每个岛的文件列表、主导关系、外部邻居和内聚/耦合解释，以便判断这是合理职责分布还是低内聚问题。
6. 作为代码阅读者，我希望 file card 默认只显示文件名、Scope/package、主导关系摘要和关键指标徽章，以便地图保持可扫读。
7. 作为代码阅读者，我希望选中或放大文件后才看到 symbol 摘要或关键 symbols，以便避免初始信息密度爆炸。
8. 作为代码阅读者，我希望 symbol 通过 In-Card Reveal 出现在同一文件卡片内部，以便知道它属于哪个文件且不丢失上下文。
9. 作为代码阅读者，我希望点击 symbol 后高亮它的一跳关系并在侧边信息框看到详情，以便理解该 symbol 与其他点/边的关联。
10. 作为代码阅读者，我希望 `cards` 视图的关系解释与 `map` 视图一致，以便同一文件不会在两个视图里得到互相矛盾的结构解释。
11. 作为代码阅读者，我希望单文件或无 package 的文件被显示为 Loose File，以便项目中的真实文件不被丢弃或伪造成 unknown package。
12. 作为代码阅读者，我希望完整文件内容只在侧边信息框中阅读，以便地图卡片不变成迷你 IDE。
13. 作为代码阅读者，我希望关系路径说明读取确定性 RelationshipPath，以便 LLM 解说不创造不存在的路径。
14. 作为代码阅读者，我希望卡片投影稳定可复现，以便刷新或分享链接后布局不会无故抖动。
15. 作为维护者，我希望 cards 内部分组参数不复用顶层 `view`，以便 `view=map|cards` 的路由语义保持清晰。
16. 作为维护者，我希望实现拆成可测试深模块，以便布局、投影、包岛检测和解释可以独立验证。

## 4. Implementation Decisions

- `cards` 是 Graph View Variant，不是新 graph，不新开正式路由。
- 正式入口为 `/codesets/[id]/graph?view=cards`；缺省和 `view=map` 继续展示 MapLibre。
- `engine=rf/g6` 继续只是隐藏逃生口，不进入正式用户视图语义。
- `cards` 复用语义世界坐标和关系事实源，但拥有自己的 View Projection。
- View Projection 可以调整卡片防重叠、尺寸、文字排版、局部留白、边线避让、选中态展开和 zoom LOD。
- View Projection 不得改变 Relationship Neighborhood、Package Island 归属、主导关系解释、实体身份或 RelationshipPath。
- `cards` 首版默认常显 Package Island 和 File Card。
- Symbol 通过 In-Card Reveal 显现，不 drill-in、不跳转、不生成子图。
- File Card 默认字段为文件名、Scope/package、主导关系摘要、1-3 个关键指标徽章。
- Relationship Info Panel 承担深度阅读：完整代码、完整 symbol 列表、详细 RelationshipPath、LLM 解说。
- Loose File 是一等 file，可进入 `Loose Files` fallback Scope，但不伪造成 package。
- Package Island 边界由坐标近邻和关系证据共同定义。
- Relationship Neighborhood 默认权重为：符号级调用/引用 > 文件导入 > 实现/继承/接口 > 共同变更 > 语义相似 > 同 package / 同目录归属。

## 5. Testing Decisions

- 测试外部行为，不测试渲染内部实现细节。
- 需要覆盖路由语义：`view=map` / 缺省 / `view=cards`。
- 需要覆盖 View Projection 的确定性：同输入输出稳定，投影不改变实体身份和关系归属。
- 需要覆盖 Package Island 检测：不能只按视觉距离，也不能只按 package 身份。
- 需要覆盖 File Card 信息密度：默认卡片不显示完整代码和完整 symbol 列表。
- 需要覆盖 In-Card Reveal：高 zoom 或选中文件后 symbol 在同一卡片内部显现，不跳转。
- 需要用 Playwright 做真实前端冒烟：截图、DOM 几何、console error、关键交互。

## 6. Out of Scope

- 不替换现有 MapLibre `map` 视图。
- 不重做底层路网 ADR 0024。
- 不把 `cards` 做成独立 graph 数据模型。
- 不在首版默认铺满所有 symbols。
- 不在 File Card 中直接显示完整代码。
- 不实现真正的 drill-in、子图布局或新画布。
- 不把旧 `engine=rf/g6` 提升为正式入口。

## 7. Further Notes

- 领域词汇以 `CONTEXT.md` 为准：Graph View Variant、View Projection、In-Card Reveal、File Card、Scope、Loose File、Relationship Neighborhood、Package Island。
- 架构决策以 ADR 0026 和 ADR 0027 为准。
- 后续实现前应先开 feature 分支或 worktree，避免在 main 上直接做业务代码改造。
- GitHub PRD Issue: https://github.com/quboliu/code-scalpel/issues/47
