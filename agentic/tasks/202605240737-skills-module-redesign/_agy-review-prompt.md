你是 web/app UI 重设计的独立评审。请对 skills 模块的现状做评审，并给批评意见。

## 任务定义

仓库：/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel

读这三份：
- tasks/202605240737-skills-module-redesign/01-requirements.md
- tasks/202605240737-skills-module-redesign/02-current-state.md
- tasks/202605240737-skills-module-redesign/_design-brief.md

再读这两个：
- web/app/src/app/(dashboard)/skills/page.tsx    ← 当前实现
- web/app/src/app/(dashboard)/doc-collections/page.tsx ← 对照范例

## 要给出的评审

仅 review 与批评，**不要写实施方案**（实施由 claude+codex 出）。
**不要改任何代码**，你只读不写。

写一份评审报告，约 500-700 字，分三节：

### 1. 现状最严重的 3 个 UX/UI 问题
- 每条：症状 + 为什么是问题 + 严重度（高/中/低）

### 2. design-brief Q1–Q5 上你最反对的选项
- 列出至少 2 个你认为「应该排除」的候选选项，并说明为什么
- 列出至少 1 个你认为 brief 漏掉的方向（如果有）

### 3. 给最终设计的 5 条硬意见
- 用「应该 X，不应该 Y」的句式
- 不写「可以考虑」「也许」之类的弱话

输出直接落到 stdout，不要装饰。
