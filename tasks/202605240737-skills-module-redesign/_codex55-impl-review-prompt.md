你是 web/app 前端 code reviewer。请对 skills 模块刚完成的重写做 code review。

## 任务定义

仓库：/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel

读这两份设计：
- tasks/202605240737-skills-module-redesign/03-design.md
- tasks/202605240737-skills-module-redesign/_agy-review-raw.md（agy 审稿）

read 实施改动（本 task 唯一改动的两个文件）：
- web/app/src/app/(dashboard)/skills/page.tsx（已重写）
- web/app/src/app/(dashboard)/skills/_components/skill-visual.ts（新建）

read 对照范例：
- web/app/src/app/(dashboard)/doc-collections/page.tsx（PR1+PR2 后的稳定态）
- web/app/src/lib/tag-color.ts（共享 util）

**只 review，不要改任何代码。**

## review 重点

写一份评审报告，约 600-900 字，分四节：

### 1. 设计落地度核查（vs 03-design.md）
- Q1-Q5 的决断是否都落到代码？指出代码出处。
- 列出任何「设计要求但代码缺失」的项。

### 2. 与 doc-collections 视觉/代码模式一致性
- TagPill 实现（skills 用 `style={{ backgroundColor: ... }}` inline，doc-collections 也是）— 是否一致？
- coverGradient 调用方式 — 是否一致？
- sticky toolbar 样式（`bg-background/85 backdrop-blur-md`、`-mx-6`、`top-0 z-20`）— 是否对齐？
- hover transition / shadow / rounded — 是否对齐？
- 列出 3 个 doc-collections 已经做了、skills 仍然没做或做反的点（如果有）。

### 3. 代码质量
- React 性能：useMemo 用得对吗？是否有不必要的 re-render 风险？
- 无障碍：aria-label、tabIndex、键盘事件是否完整？
- dark mode：所有自定义颜色（金色 ✨、indigo 项目 chip）dark variant 是否补齐？
- i18n：是否有硬编码中文需要走 t()？skills 现状 i18n 用得就很少，沿用即可，但新增的硬编码字符串要点出来。
- 错误处理：JSON.parse skill.steps/allowed_tools 的 try/catch 是否安全？
- localStorage 兼容：旧 key 平滑迁移是否仍工作？

### 4. 给修复的 5 条硬意见
- 用「应该 X，不应该 Y」句式
- 至少 2 条针对 page.tsx 具体行号
- 不写「可以考虑」之类的弱话
- 如果你认为代码已经达标，直接说「无需修复」，但仍列出 3 条「锦上添花」

输出直接 stdout，不要装饰。
