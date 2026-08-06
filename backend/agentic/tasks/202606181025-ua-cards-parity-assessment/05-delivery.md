# 交付总结

本任务为纯评估，不改产品代码。

## 评估目标

评估当前 Cards 视图与 Understand Anything dashboard 的对标程度，并给出后续推进优先级。

## 当前结论

当前不能只用一个百分比描述，因为“对标”有三个口径：

| 口径 | 当前估算 | 说明 |
| --- | ---: | --- |
| 用户可感知 UA 体验 | 约 65% | 主框架、搜索、节点信息、过滤、路径、导出、主题、移动端、帮助、警告条已经可用，但部分细节交互和专用视图不足 |
| 源码级/状态机级同构 | 约 50%-55% | 我们不是直接运行 UA App/store，而是在 Next/Code Scalpel 数据模型上重建，因此状态机、视图模式、布局缓存和容器展开仍不完全同构 |
| 接入本项目知识图谱后的可用度 | 约 70% | package/file/symbol 数据已经进 Cards，并能搜索、导航、查看源码、看关系，但还没完整覆盖 UA 的 domain/knowledge/detailLevel 等模式 |

## 已对标较充分的部分

- 桌面 dashboard 外壳：header、search、graph、sidebar、warning、modal 工具基本成型。
- Cards 入口：`/graph?view=cards` 已接入主图视图切换并部署到 3000。
- 中英文国际化：默认中文，支持切换英文。
- 搜索：Fuzzy / Semantic 入口、结果列表、结果计数、图上高亮已经接入；Semantic 已升级为本地图谱上下文排序。
- 节点信息：支持 layer/package/file/symbol 身份、基本信息、关系和源码入口。
- 文件浏览：文件列表和源码查看已接入，移动端源码查看器已适配 modal。
- 路径查找：当前可见图内最短路径和高亮已可用。
- 过滤：按节点类型、复杂度、层级、边类型过滤已可用。
- 导出：已有 JSON/CSV/PNG/SVG 等导出入口。
- 主题：深色/浅色/对比增强、强调色、标题字体已有。
- 帮助/快捷键：已按 UA 风格分组，并修复移动/紧凑场景溢出。
- Onboarding：已有引导层和本地化文案。
- WarningBanner：已完成与 UA 的功能对照，核心行为覆盖。
- 移动端：top bar、bottom nav、drawer、info/files tab、Escape 关闭与滚动锁定已完成。

## 明显缺口

- UA 原生 `GraphView` 的容器展开/折叠、布局缓存、layer/class/detail level、portal/container node 的精细状态机尚未完全同构。
- UA 的 `DomainGraphView` / `KnowledgeGraphView` 还没有完整移植为本项目 Cards 的专用视图模式。
- UA 的 `TokenGate` 不需要原样移植，因为 Code Scalpel 已有自身登录态；但如果追求“完整接入”，需要给 Cards 做等价的访问/加载状态抽象。
- 搜索还缺键盘上下选择、Enter 打开、Esc 收起、结果焦点管理等细节。
- NodeInfo 仍是本项目适配版，不是 UA 对 knowledge/domain/code 三类节点的完整分支实现。
- CodeViewer 已可用，但 UA 的 token/path 拉取模型、展开/收起细节、错误态还没有完全同构。
- ExportMenu 已有功能，但和 UA 的导出格式、可见图过滤语义、错误态还需要逐项比对。
- FilterPanel 和顶部 node category chip 已有本地实现，但还没有完全等价 UA 的 edge category / complexity / layer 组合语义。
- LearnPanel / tour 目前是本项目版，和 UA 的原生学习面板内容、步骤、状态联动仍有差距。
- 性能层面还需要压测大图：搜索上下文、ReactFlow 节点数量、布局切片、移动端交互都要做更硬的指标验证。

## 推荐下一步

优先做“搜索交互细节完整化”。

原因：

- 这是用户每天会碰到的入口，收益直接。
- 当前刚完成搜索模式真实化，继续补键盘导航和结果焦点，改动边界清晰。
- 不会先碰 Domain/Knowledge 大视图这种高风险重构。

建议下一个任务：

`ua-cards-search-keyboard-navigation`

验收：

- `/` 聚焦搜索。
- 输入后 dropdown 打开。
- `ArrowDown / ArrowUp` 在结果中移动焦点。
- `Enter` reveal 当前高亮结果。
- `Escape` 先关闭 dropdown，再按既有规则清理 selection/panel。
- 鼠标 hover 与键盘焦点样式一致。
- 桌面和移动端都无 console error。

## 结论

Cards 当前已经不是壳，也不是单文件堆砌；它已经具备 UA dashboard 的主要外观和一批核心工作流。但离“全量、完整、完美地接入 UA 原生能力”还有一段距离，主要差距不是视觉组件数量，而是 UA 原生状态机、专用视图模式、细节交互和性能验证。
