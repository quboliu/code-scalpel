本任务目标是调研 `https://understand-anything.com/demo/` 与 `git@github.com:Egonex-AI/Understand-Anything.git` 的 UI 交互和展示逻辑，并评估它与 Code Scalpel 大地图理念结合成新增视图的可行性。当前任务为纯调研，不修改业务代码。结论：Understand-Anything 的核心体验是 React Flow 卡片图 + 右侧 Info/Files 面板 + 搜索/过滤/导览/路径/导出等工具；初始 Structural 视图展示架构层 cluster，点击层后进入 layer detail，容器可展开，点击文件/符号后右侧展示摘要、复杂度、路径、代码入口、子节点和关系；Domain 视图展示业务域/流程/步骤；Knowledge 视图用 force layout 展示知识库社区。它的产品强项可以吸收到 Code Scalpel 新视图，但其 drill-in 导航模型与“全部铺开在一张大地图上”的方向冲突。建议新增视图时保留当前 MapLibre 色块视图不变，另建“UA 风格大地图视图”：后端继续预计算包、文件、符号的全局坐标和层级边界，前端用大地图坐标系一次性铺开，缩放只控制 LOD 和卡片显隐，不改变导航层级；交互复用/改造现有 `_v2` 的卡片、侧栏、搜索、PathFinder、CodeViewer 和主题组件，但不要直接复刻 Understand-Anything 的 layer drill-in/容器展开状态机。难度评估：做一个复用现有 `_v2` 的原型为中等；做到“全量包/文件/符号铺开、性能稳定、LOD 不跳转、和现有 MapLibre 数据/解释面板一致”的生产级视图为中高，主要风险在 DOM 节点数量、坐标/边路网数据模型统一、LOD 策略和侧栏信息源统一。

追加决策：用户确认新视图和地图模型需要支持“没有真实 package/module 归属的单文件”。本任务将其固化为领域概念：所有文件都归入一个 `Scope`，但 `Scope` 不等同于 package；没有真实归属的文件定义为“游离文件（Loose File / Standalone File）”。游离文件仍是物理地图上的一等 file，拥有 FileRegion/卡片、符号布局、道路和信息面板；它可落入 `Loose Files` / `未归属文件` 这类 fallback Scope 以支持布局和导航，但不能被伪造成 `unknown package`，package 级内聚性与包扩散指标应显示为不适用或降级说明。

追加决策：用户确认“同一个 package 可以被关系驱动地打散，但每个文件位置必须能解释，不能随机散点化”。本任务将其固化为“关系邻域（Relationship Neighborhood）”与“Package Island（包岛）”两个领域概念，并新增 ADR 0026。新视图中 file 是物理坐标基本单位，package 是聚合身份和软内聚约束；文件位置由调用、导入、实现/继承、数据流、共同变更、语义相似和符号关系等关系邻域主导。同一 package 可以形成多个包岛，但每个包岛必须能由主导关系、外部依赖、业务职责或架构邻近解释；没有解释的打散是错误布局。package 的颜色、标签、筛选、侧栏统计和信息框应横跨所有包岛，并说明多岛形成原因。

追加决策：用户确认关系邻域的默认权重顺序：符号级调用/引用关系 > 文件导入关系 > 实现/继承/接口关系 > 共同变更 > 语义相似 > 同 package / 同目录归属。该顺序写入 `CONTEXT.md` 与 ADR 0026，定义为“可按语言和项目类型校准的默认权重策略”，不是不可调整的硬编码常量。实现必须保留可解释输出，说明文件坐标和包岛形成由哪些主导证据决定。

追加决策：用户确认 package / 包岛信息框的最小内容。点击 package 时，信息框不能只列平铺文件，必须展示包岛数量、每个包岛的文件列表、主导关系类型、主要外部邻居、离开主岛的原因，以及内聚性/耦合性解释。该决策已补入 `CONTEXT.md` 的 Package Island 与 Relationship Info Panel 词条，并补入 ADR 0026。

追加决策：用户确认 Package Island 的生成边界。一个 package 什么时候算一个岛，不能只按视觉距离切，也不能只按 package 身份合并；应先在同 package 文件的坐标近邻图上形成候选连通簇，再要求簇内关系强于簇外背景关系，才构成一个包岛。该规则已补入 `CONTEXT.md` 的 Package Island 词条和 ADR 0026。

追加决策：用户确认关系驱动布局允许人工或系统固定 anchor，但 anchor 只能作为布局约束输入，不能覆盖关系邻域解释。入口文件、核心包、架构层中心、用户收藏实体等锚点可以影响初值、软约束和导航重点；如果与强关系证据冲突，布局解释必须披露冲突，并以关系证据为主或把锚点降级为弱约束。该规则已补入 `CONTEXT.md` 的 Layout Anchor 词条和 ADR 0026。

追加决策：用户确认新 UA 风格大地图作为当前 graph 的视图变体，而不是新开一套图谱。正式入口保持 `/codesets/[id]/graph`，默认 `view=map` 展示 MapLibre 色块地图，新增 `view=cards` 展示 UA 风格卡片大地图；两者共享同一分析版本、世界坐标、实体索引和关系事实源。当前代码里的 `engine=rf/g6` 继续视为隐藏逃生口；由于 `_v2` 内部已有 `view=layer`，后续实现 cards 视图时内部 package/layer 分组应改用 `group` 或其他参数，避免顶层 `view` 语义冲突。该决策已补入 `CONTEXT.md` 并新增 ADR 0027。

追加决策：用户确认“复用同一语义世界坐标，但允许 cards 拥有自己的展示投影”。cards 视图不逐像素复用 MapLibre 屏幕坐标，也不能另算一套关系布局；它可在同一语义世界坐标基础上做卡片防重叠、尺寸排版、局部留白、边线避让、选中态展开和缩放层级等 UI 投影。投影不得改变关系邻域、包岛归属、主导关系解释、实体身份或 RelationshipPath 事实。该规则已补入 `CONTEXT.md` 的 Graph View Variant / View Projection 词条和 ADR 0027。

追加决策：用户确认“进入卡片内部”应改称“卡片内显现（In-Card Reveal）”，并明确它不是跳转或 drill-in。cards 视图中 symbol 作为 file card 的内部细节，随 zoom 或选中文件在同一大地图、同一文件卡片内部显现；选中 symbol 后侧边信息框展示详情和一跳关系，不换路由、不换画布、不生成子图、不隐藏外部上下文。该术语已补入 `CONTEXT.md` 和 ADR 0027。

追加决策：用户确认 cards 视图首版范围：默认常显 package island 与 file card，symbol 不在初始全量常显层直接铺满，而是通过 In-Card Reveal 在高 zoom 或选中文件时显现，以保留大地图完整性并避免初始信息密度爆炸。该范围已补入 `CONTEXT.md` 的 In-Card Reveal 词条和 ADR 0027。

追加决策：用户确认 file card 的信息密度边界。首版默认 file card 只展示文件名、Scope/package、主导关系摘要和 1-3 个关键指标徽章；选中或高 zoom 后可通过 In-Card Reveal 显示 symbol 摘要或关键 symbols。完整文件内容、完整 symbol 列表、详细 RelationshipPath、LLM 解说和长文本解释进入侧边 Relationship Info Panel，不直接塞进地图卡片。该规则已补入 `CONTEXT.md` 的 File Card 词条和 ADR 0027。
