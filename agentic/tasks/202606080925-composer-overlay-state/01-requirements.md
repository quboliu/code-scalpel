# 需求分析

## 背景

当前架构改进主线正在围绕共享 `Composer` 做小步收敛。前序切片已完成：

- 引用 kind 展示规则收敛。
- 引用托盘展示规则收敛。
- `/` 命令运行态收敛。
- `@` / `/` 触发解析规则收敛。
- `@` 引用选择流程收敛。
- 键盘 navigation 规则收敛。

`Composer.tsx` 中仍保留内联候选浮层与“浏览全部”模态的开关状态：`trigger`、`browseOpen`、输入后刷新 trigger、选择后关闭 trigger、Esc 关闭 trigger、点击“浏览全部”时关闭 trigger 并打开 `BrowseModal`。这些状态转换属于 Composer 的通用 overlay 行为，不属于具体 UI 布局细节。

## 目标

- 把 Composer 的 overlay 状态转换收敛到独立 module。
- 保持现有 `@` / `/` 候选浮层打开/关闭、“浏览全部”打开/关闭行为不变。
- 用单元测试覆盖 trigger 刷新、关闭 trigger、打开 BrowseModal 时关闭 trigger、关闭 BrowseModal。
- 完成前端构建、容器重建和真实页面症状级验证。

## 非目标

- 不调整 `@` / `/` 触发解析规则本身。
- 不调整候选查询、排序、分组或展示。
- 不调整 `BrowseModal` 视觉布局、预览或选择规则。
- 不调整引用选择、命令选择或键盘 navigation 行为。
- 不改后端 API、数据库、鉴权或部署脚本。

## 用户故事

作为维护 `Composer` 的开发者，我希望 overlay 状态转换集中在一个 interface 后面，这样可以直接测试“什么时候开内联浮层、什么时候关、什么时候打开浏览模态”，不必在 `Composer.tsx` 中追踪多个 `setState` 分支。

作为使用 Doc Workbench 的用户，我希望输入 `@` / `/` 后候选浮层继续正常出现，点击“浏览全部”时内联浮层关闭并打开浏览模态，关闭模态后回到原页面。

## 输入输出

- 输入：当前 overlay 状态、文本与光标位置、用户动作（刷新 trigger、关闭 trigger、打开/关闭 BrowseModal）。
- 输出：新的 overlay 状态 `{trigger, browseOpen}`。

## 影响范围

- 前端共享 composer：`web/app/src/components/composer/`
- 前端 composer 单测：`web/app/src/__tests__/components/`
- 本任务文档：`agentic/tasks/202606080925-composer-overlay-state/`

## 约束

- 必须符合 ADR 0015：Composer 拥有统一 `@` / `/` 触发探测、候选浮层和“浏览全部”二级选择器。
- `openBrowseAll` 必须关闭内联 trigger，避免浮层和模态同时打开。
- `refreshTrigger` 必须继续复用既有 `detectComposerTrigger`。
- 前端代码改完后必须重建 `frontend` 容器，并对真实页面做症状级验证。

## 风险

- 如果打开 BrowseModal 时没有关闭 trigger，可能出现内联浮层和模态重叠。
- 如果关闭 BrowseModal 后状态未清理，可能造成无法再次打开。
- 如果 trigger 刷新语义变化，可能影响 `@` / `/` 候选查询。

## 验收标准

- `Composer.tsx` 不再直接维护 `trigger`、`browseOpen` 或内联 `refreshTrigger`。
- 新 module 有清晰 state transition interface，可单独测试。
- 单测覆盖刷新 trigger、关闭 trigger、打开 BrowseModal 并关闭 trigger、关闭 BrowseModal。
- 前端目标测试通过。
- `npm run build` 通过。
- `frontend` 容器已重建并运行。
- 真实 `/workbench/doc` 页面验证：输入 `@` 后内联浮层出现；点击“Browse all…”后内联浮层关闭且 BrowseModal 打开；关闭 BrowseModal 后模态消失；console error 为 0。
