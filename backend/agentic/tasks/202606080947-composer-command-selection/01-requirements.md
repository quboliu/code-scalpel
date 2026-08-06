# 需求分析

## 背景

本轮延续 Composer 架构收敛工作。前置任务已把 `@` 引用选择、键盘导航、触发解析、弹层状态等规则从 `Composer.tsx` 中抽出。当前仍有一段 `/` 命令选择逻辑留在 `Composer.tsx`：用户在命令浮层中选中某一行后，组件需要移除触发片段、关闭浮层，并按命令来源决定是执行内置命令，还是把 Skill 命令作为当前 turn 的模式 chip。

这段逻辑属于 ADR 0015 定义的 `/` 命令 arm-the-turn 语义，不是单纯的 UI 渲染。

## 目标

- 把 `/` 命令选择与装载当前 turn 的规则从 `Composer.tsx` 抽到独立 Module。
- 保持现有交互语义不变：
  - 选中命令后移除 `/` 触发片段。
  - 选中命令后关闭命令浮层。
  - 内置命令优先执行 `run()`；返回 `true` 时视为已消费，不落模式 chip。
  - 内置命令未消费时落 `{ builtin }` 模式 chip。
  - Skill 命令落 `{ skillSlug }` 模式 chip。
- 增加针对命令选择规则的单元测试，减少未来修改 `Composer.tsx` 时误伤命令语义的风险。

## 非目标

- 不改变 `/` 命令候选的获取、过滤、分组与排序规则。
- 不改变 ADR 0015 的 arm-the-turn 语义。
- 不改变后端 Composer Context Resolution。
- 不调整命令 chip 的视觉样式。

## 用户故事

- 作为用户，我在 Composer 输入 `/` 并选择一个 Skill 命令后，希望它稳定落为模式 chip，之后我可以继续输入正文并按 Enter 发送。
- 作为用户，我选择 `/clear` 这类内置转控命令时，希望它保持现有即时执行或落 chip 行为。
- 作为维护者，我希望命令选择规则集中在一个可测试 Module 中，而不是散在 `Composer.tsx` 的渲染组件里。

## 输入输出

- 输入：
  - `commandRows`：由 `useCommands` 生成的命令行。
  - `commands`：当前表面注入的内置命令注册表。
  - `onCommandChange`：父级控制的当前 ComposerCommand 写入接口。
  - `onAfterSelect`：选中命令后的 UI 收尾动作。
- 输出：
  - 一个 `selectCommandRow(index)` 回调。
  - 命令选择时按现有语义调用 `run()` 或 `onCommandChange()`。

## 影响范围

- `web/app/src/components/composer/Composer.tsx`
- `web/app/src/components/composer/index.ts`
- 新增 Composer 命令选择 Module 与测试。

## 约束

- 必须先补齐任务文档，再改代码。
- 不扩大到 `/` 命令注册表、Skill 查询、后端解析等范围。
- 前端改动后需要重建部署前端容器，并进行浏览器端症状级冒烟验证。

## 风险

- 若抽出时改变执行顺序，可能导致内置命令在错误的文本状态下运行。
- 若 `run()` 消费语义改变，可能让本来不落 chip 的命令错误落 chip。
- 若缺少索引越界保护，键盘选择可能在空列表时触发异常。

## 验收标准

- 命令选择逻辑从 `Composer.tsx` 移出，`Composer.tsx` 只负责接线。
- 新 Module 覆盖 Skill 命令、内置命令消费、内置命令未消费、缺失索引等路径。
- Composer 相关测试通过。
- 前端构建通过。
- 前端容器已重建部署。
- `/workbench/doc` 真实页面中 `/` 命令选择可用，无 console error。
