# 01 需求分析

## 背景

用户要求 Cards 视图持续推进到 Understand Anything 全量功能对标，并允许为了长期架构质量重构和重写。上一轮已完成 Cards Reading Trail。本轮回到 UA 原生交互对标：UA 顶部 PersonaSelector 提供 Overview / Learn / Deep Dive 三种阅读姿态，其中 Learn/Jr 模式会让右侧侧栏显示 LearnPanel 项目导览，而不只是改变顶部按钮。

当前 Cards 顶部已有“概览 / 学习 / 深入”三个按钮，但它们没有完整承载 persona 语义：学习模式没有独立侧栏内容，深度模式也没有稳定状态，侧栏只按 info/files/trail 与 selection 决定展示。

## 目标

- 为 Cards 视图引入明确的 persona/read mode 状态：`overview` / `learn` / `deepDive`。
- 顶部三段按钮真实反映当前模式，而不是只有 tour 或 activePackage 的派生态。
- Learn 模式下，右侧侧栏优先显示项目导览面板，行为对标 UA 的 LearnPanel。
- Tour 激活时自动进入 Learn 模式；选中节点时仍以节点信息优先。
- Deep Dive 模式先作为稳定阅读模式和后续功能锚点，不引入新的后端数据。
- 中英文文案完整，现有 map/cards 切换、搜索、筛选、路径、代码查看和 Trail 不受影响。

## 非目标

- 不引入 UA 完整 LLM tour 文本生成。
- 不做 Domain / Knowledge 视图。
- 不改后端 API 和数据库。
- 不改变当前图谱布局算法。

## 用户故事

- 作为新读者，我点击“学习”后，希望侧栏直接进入项目导览，能看到步骤、开始导览、上一/下一步和结束入口。
- 作为有经验读者，我点击“概览”后，希望侧栏回到项目统计和整体概览。
- 作为深入分析者，我点击“深入”后，希望 UI 进入更偏关系和细节的模式，为后续深度阅读功能提供稳定入口。

## 输入输出

- 输入：顶部 persona 按钮、tour start/step/end、节点 selection、侧栏 tab 切换。
- 输出：当前 persona 状态、右侧 Learn panel、顶部 active 状态、tour 导航动作。

## 影响范围

- Cards 主视图状态。
- Header persona 按钮。
- Sidebar 内容选择。
- Project overview / Learn panel 组件。
- locale 和 CSS。

## 风险

- 如果 Learn 面板直接复用 ProjectOverviewPanel，可能继续混杂统计概览和导览，不符合 UA 边界。
- 如果 selection 和 Learn 模式优先级处理不清，会导致选中节点后侧栏被导览覆盖。
- 如果 tour 状态和 persona 状态双向同步不谨慎，可能产生循环状态更新。

## 验收

- 点击“学习”后，顶部学习按钮高亮，侧栏展示 Learn panel。
- Learn panel 可开始 tour、切换 step、结束 tour。
- Tour 运行中选中节点时 Info 仍优先展示。
- 点击“概览”后回到 ProjectOverviewPanel。
- 真实浏览器验证 Cards 页面无 console error，`view=map` 正常。
