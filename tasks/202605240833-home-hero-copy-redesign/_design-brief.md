# Design Brief —— 主页 hero 文案候选

> 给独立设计参与方（codex gpt-5.5 / agy）。各自独立给候选。

## 任务背景

Code Scalpel 是「代码语义分析平台」：上传代码仓库 → 自动跑 Worker 解析 → 生成调用图谱 / 影响地图 / 架构图 / 文档。
目标用户：复杂代码库的工程团队（新人快速上手、资深做 impact analysis、架构师做演进决策）。

主页 hero 现状文案（用户实测后明确判定"太蠢"）：

- kicker: 语义代码智能 / Semantic code intelligence
- title: 看清一个代码库真正如何运转。/ See how a codebase really works.
- description: Code Scalpel 把包、文件、函数与调用路径映射到同一份工作模型里，让团队能追踪影响、解释架构，并把难读的系统转成可行动的知识。/ Code Scalpel maps packages, files, functions, and call paths into one working model, so teams can trace impact, explain architecture, and turn hard-to-read systems into actionable knowledge.

## 必读上下文

- `tasks/202605240833-home-hero-copy-redesign/02-current-state.md`（含横向对照表）

## 硬约束

- 中文 title ≤ 16 字；英文 title ≤ 8 词
- 中文 description ≤ 60 字；英文 description ≤ 30 词
- 禁用词（中）：赋能 / 闭环 / 生态 / 智能化 / 真正 / 一站式 / 全方位 / 重塑
- 禁用词（英）：transform / leverage / empower / unlock / revolutionize / unleash / boost / harness
- 中英对应（不能英文俏皮中文严肃）
- 不堆技术名词（图谱/Worker/IR 留给 stats）
- 卖"你得到什么"（impact analysis / 新人上手 / 架构演进），不卖"我们做了什么"

## 待你出的产出

请出 **5 套候选方案**，每套包含：

```
方案 N: <一句话主题（如「极简钩子派」）>
  kicker zh: <文本>
  kicker en: <文本>
  title zh:  <文本>
  title en:  <文本>
  desc zh:   <文本>
  desc en:   <文本>
  Why: <一句话为什么这套适合 Code Scalpel>
```

5 套之间应**走不同方向**（如：直白派 / 反问派 / 痛点派 / 极简派 / 故事派），不要 5 个都长得像。

最后追加：

```
## 你最推荐的 1 套
推荐：方案 N
理由（≤2 句）：...
```

输出 stdout 即可，不要 Markdown 装饰，不超过 800 字。
