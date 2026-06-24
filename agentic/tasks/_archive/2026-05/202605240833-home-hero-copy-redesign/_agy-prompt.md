你是 SaaS landing page 文案的独立评审 + 候选生成。

仓库：/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel

读这两份：
- tasks/202605240833-home-hero-copy-redesign/01-requirements.md
- tasks/202605240833-home-hero-copy-redesign/02-current-state.md
- tasks/202605240833-home-hero-copy-redesign/_design-brief.md

**不要改任何代码。** 你只读和写文字评审 + 文案候选。

请输出 ~600-800 字，包含三节：

### 1. 给当前文案的 3 条最尖锐批评
- 每条：批评点 + 为什么（结合中文母语者的语感 / 工程师社区的语境）
- 严苛但有理。如果觉得 02-current-state.md 已说到位，请提出补充盲点

### 2. 给 5 套你独立设计的候选方案
- 走 5 个不同方向（直白派/反问派/痛点派/极简派/故事派 / 你自己的派）
- 每套 6 行格式：
  ```
  方案 N: <一句主题>
    kicker zh: <文本>
    kicker en: <文本>
    title zh:  <文本>
    title en:  <文本>
    desc zh:   <文本>
    desc en:   <文本>
  ```
- 必须遵守 design-brief 的硬约束（字数/词数/禁用词/中英对应）

### 3. 你最推荐 1 套，理由 ≤2 句

输出 stdout 即可。
