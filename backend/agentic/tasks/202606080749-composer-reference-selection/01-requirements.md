# 需求分析

## 背景

当前架构改进主线正在围绕共享 `Composer` 持续收敛。前序切片已经完成：

- 引用 kind 展示规则收敛。
- 引用托盘展示规则收敛。
- `/` 命令运行态收敛。
- `@` / `/` 触发解析规则收敛。

`Composer.tsx` 中仍保留 `@` 引用选择流程：候选项转结构化引用、按 `kind + id` 去重、从托盘删除引用、`BrowseModal` 选中后复用确认逻辑。这些规则属于 Composer 的结构化引用行为，不属于 UI 布局细节。

## 目标

- 把 `@` 引用选择规则收敛到独立 module。
- 保持现有 `@` 候选选择、浏览全部选择、引用托盘删除行为不变。
- 用单元测试覆盖引用候选转结构化引用、去重追加、删除引用。
- 完成前端构建、容器重建和真实页面症状级验证。

## 非目标

- 不调整候选 fetcher、排序、分组或 owner-scoped / Fork-first 语义。
- 不调整 `BrowseModal` 视觉布局或预览规则。
- 不调整 `ReferenceTray` 展示规则。
- 不改后端上下文解析、API、数据库、鉴权或部署脚本。

## 用户故事

作为维护 `Composer` 的开发者，我希望 `@` 引用进入和离开托盘的规则集中在一个 interface 后面，这样可以直接测试结构化引用行为，而不必通过完整 textarea 与弹层交互路径间接验证。

作为使用 Doc Workbench 的用户，我希望通过内联候选或“浏览全部”选中的资源仍然能进入引用托盘，重复选择同一资源不会生成重复 chip，并且 chip 可以删除。

## 输入输出

- 输入：现有 `ComposerReference[]`、候选 `GroupedCandidate`、待确认 `ComposerReference`。
- 输出：更新后的 `ComposerReference[]`，以及对外暴露的确认、选择候选、删除引用函数。

## 影响范围

- 前端共享 composer：`web/app/src/components/composer/`
- 前端 composer 单测：`web/app/src/__tests__/components/`
- 本任务文档：`agentic/tasks/202606080749-composer-reference-selection/`

## 约束

- 必须符合 ADR 0015：`@` 只产生结构化引用附件，正文中不保留 token。
- 去重规则必须保持 `kind + id`。
- 候选转引用必须保持 `{kind, id, label}`，其中 `label` 来自候选 `item.name`。
- 代码改完后必须重建前端容器，并对真实页面做症状级验证。

## 风险

- 如果去重行为变化，重复 `@` 同一资源可能生成多个 chip。
- 如果删除行为变化，可能误删同 kind 不同 id 的引用。
- 如果 hook interface 过宽，可能把候选查询、触发解析和托盘展示重新耦合在一起。

## 验收标准

- `Composer.tsx` 不再内联引用去重、候选转引用和删除引用规则。
- 新 module 有清晰 interface，可单独测试核心引用规则。
- 单测覆盖候选转引用、去重追加、删除引用、缺失候选不触发更新。
- 前端目标测试通过。
- `npm run build` 通过。
- `frontend` 容器已重建并运行。
- 真实 `/workbench/doc` 页面验证：`@` 选择引用后 chip 出现，重复选择不产生重复 chip，删除 chip 正常，console error 为 0。
