# UA Cards 对标清单

## 已基本完成

- Cards 视图入口、dashboard shell 和 3000 正式部署。
- 主题系统、accent、字体变量、节点语义色彩。
- 中英文切换，默认中文文案。
- 搜索条、Fuse fuzzy 搜索、键盘导航、outside close。
- 文件树与基础资源浏览。
- 选择节点后的基础信息面板。
- 关系面板和路径说明的基础能力。
- detail level toggle。
- 符号 reveal 时自动切到 symbol detail level。
- 命令面板、快捷键注册、帮助浮层。
- 导出菜单。
- diff overlay、diff 输入和摘要。
- pathfinder 基础路径查询。
- code viewer 基础查看。
- mobile drawer 与基础移动端控制。
- domain mode 基础骨架、ELK 布局与局部交互。
- reading trail、learn panel、persona mode 的项目增强基础能力。

## 正在并行推进

- Onboarding 关闭、已读、持久化对齐：Archimedes。
- NodeInfo 细节对齐切片：Harvey。
- ProjectOverview 元信息和统计展示对齐：Dirac。

## 待做能力

- NodeInfo 完整对齐：
  - 更完整的节点元信息分组。
  - 入边、出边、包含关系、子节点关系的清晰呈现。
  - 与 breadcrumb/history 的联动细节。
  - domain/knowledge 视角下的说明内容。
- ProjectOverview 完整对齐：
  - 项目身份、分析时间、语言和框架等元数据。
  - 更接近 UA 的统计卡片和 breakdown。
  - top connected / important items 的呈现 polish。
- Onboarding 完整对齐：
  - 首次进入、关闭、重开、已读状态。
  - live 验证中 onboarding overlay 遮挡截图的问题。
- Drill-in/back/history：
  - 所有 reveal 来源都应进入统一历史栈。
  - back 行为要可预期，且能回到上一层上下文。
- Aggregated symbol UX：
  - 聚合符号点要有更清晰的展开、解释和降级展示。
- Domain/KnowledgeGraph：
  - 进一步对齐 UA 的 domain/knowledge 图视图。
  - 明确我们知识图谱数据与 UA 示例数据的语义映射。
- 视觉和动效：
  - 面板间距、hover/focus、节点状态、线条风格继续贴近 UA。
  - 移动端细节继续补齐。
- 测试门禁：
  - 增加完整 Cards UA parity e2e 冒烟。
  - 覆盖搜索、选择、drill、back、theme、language、onboarding、export、pathfinder。

## 不建议并行的区域

- `CardsGraphView.tsx`：状态中枢，容易冲突。
- `CardsSidebar.tsx`：面板组合中枢，容易冲突。
- `cardsVisibleGraph.ts`：可见图构造影响范围大，适合单独串行。
- `cardsModel.ts`：数据模型影响范围大，必须有迁移设计和广泛测试。
