# 需求分析

## 背景

当前架构改进主线正在围绕共享 `Composer` 做小步收敛。前序切片已完成：

- 引用 kind 展示规则收敛。
- 引用托盘展示规则收敛。
- `/` 命令运行态收敛。
- `@` / `/` 触发解析规则收敛。
- `@` 引用选择流程收敛。

`Composer.tsx` 中仍保留候选浮层的键盘 navigation 规则：`highlight` 如何随候选数量变化而 clamp，`ArrowUp` / `ArrowDown` 如何移动，`Esc` 如何关闭，`Enter` / `Tab` 如何选择当前候选，以及没有候选或没有 trigger 时普通 `Enter` 如何提交。

这些规则是共享 Composer 的通用机制，属于稳定交互规则，不属于具体 UI 布局细节。

## 目标

- 把 Composer 的键盘 navigation 与 highlight 状态收敛到独立 module。
- 保持现有 `@` 引用候选、`/` 命令候选、普通提交的键盘行为不变。
- 用单元测试覆盖 highlight clamp、上下移动、关闭浮层、选择引用/命令、普通 Enter 提交。
- 完成前端构建、容器重建和真实页面症状级验证。

## 非目标

- 不调整候选排序、分组或展示。
- 不调整 `@` / `/` 触发解析规则。
- 不调整引用选择或命令 arm-the-turn 语义。
- 不调整 IME 输入方案，继续保留当前 CJK composition 防护。
- 不改后端 API、数据库、鉴权或部署脚本。

## 用户故事

作为维护 `Composer` 的开发者，我希望键盘 navigation 规则有一个集中 interface，这样可以直接测试上下移动、选择和提交，而不必在 `Composer.tsx` 中穿过候选查询、弹层渲染和 textarea DOM。

作为使用 Doc Workbench 的用户，我希望 `@` / `/` 浮层打开后，方向键、Esc、Enter、Tab 的行为继续稳定，且普通 Enter 仍可提交消息。

## 输入输出

- 输入：当前候选模式（`@` / `/` / 无）、候选数量、键盘事件、当前 highlight。
- 输出：更新后的 highlight、关闭浮层回调、选择引用/命令回调、提交回调。

## 影响范围

- 前端共享 composer：`web/app/src/components/composer/`
- 前端 composer 单测：`web/app/src/__tests__/components/`
- 本任务文档：`agentic/tasks/202606080906-composer-keyboard-navigation/`

## 约束

- 必须符合 ADR 0015：Composer 拥有统一的 `@` / `/` 触发探测、候选浮层和键盘 navigation。
- `IME composition` 期间必须忽略键盘提交/选择逻辑。
- `@` 模式 Enter/Tab 选择引用候选，`/` 模式 Enter/Tab 选择命令候选。
- `Shift+Enter` 保留换行，不提交。
- 前端代码改完后必须重建 `frontend` 容器，并对真实页面做症状级验证。

## 风险

- 如果 highlight clamp 行为不准，可能出现候选列表越界选择。
- 如果 Enter/Tab 判断错误，可能把选择候选误变成提交，或反过来。
- 如果 Esc 关闭逻辑变化，可能导致浮层无法关闭。
- 如果 hook interface 过宽，可能把候选查询、触发解析和选择行为重新耦合。

## 验收标准

- `Composer.tsx` 不再内联 highlight state、候选数量 clamp 和 keydown navigation 规则。
- 新 module 有清晰 interface，可单独测试核心键盘规则。
- 单测覆盖上下移动、候选数变化 clamp、Esc 关闭、Enter/Tab 选择、普通 Enter 提交、Shift+Enter 不提交。
- 前端目标测试通过。
- `npm run build` 通过。
- `frontend` 容器已重建并运行。
- 真实 `/workbench/doc` 页面验证：`@` 浮层可 Esc 关闭；`/` 浮层可用方向键选择命令并落 command chip；console error 为 0。
