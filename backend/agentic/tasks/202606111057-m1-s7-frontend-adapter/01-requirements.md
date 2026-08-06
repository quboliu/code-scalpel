# M1 S7 前端适配需求分析

## 背景

M1「统一资产内核」后端 S1-S6 已完成，ADR 0019 已把资产 owner / visibility / publish / fork 契约收敛到统一语义。S7 需要让 `web/app` 前端从旧字段和旧判定迁移到新 API 契约。

## 目标

- 将前端类型与 API 调用对齐到新契约：`published_version_no` 改为 `published_version_id`，补齐 `visibility`、`owner_id`、`forked_from_id` 等字段。
- 将 DiagramSet、Document、范式相关展示与交互切到 canonical 字段：公开性以 `visibility` 为准，发布帧以 `published_version_id` 为准。
- 为文档范式与图范式接入 publish / unpublish 操作，并展示「已发布」「有未发布修改」状态。
- 沿用既有 toast / inline 错误模式，提升重复 fork 的用户可读提示。
- 完成 `npx tsc --noEmit`、`npm run build`、旧字段 grep 验证，并把完整报告写入 `/tmp/m1-s7-report.md`。

## 非目标

- 不修改后端 Go 代码、数据库迁移或 API 实现。
- 不运行 `git` / `docker`。
- 不重做页面视觉体系，不新增没有现成承载位置的复杂入口。
- 不改变后端已实现的非 owner 视角过滤逻辑。

## 用户故事

- 作为资产拥有者，我能在图集、文档、范式页面看到公开 / 草稿状态，且状态来自后端 canonical 字段。
- 作为范式拥有者，我能在现有范式视图中发布或取消发布当前默认版本。
- 作为 Market 用户，我重复 fork 已 fork 的资产时能看到后端给出的明确错误，而不是笼统失败。
- 作为维护者，我能通过 TypeScript、build 和 grep 确认前端不再依赖旧字段。

## 输入输出

- 输入：后端新契约、现有 `web/app` 代码。
- 输出：前端代码改动、任务文档、验证记录、`/tmp/m1-s7-report.md`。

## 影响范围

- `web/app/src/lib/api.ts` 类型与 API 方法。
- DiagramSet 资产模块、Market、Studio/Workbench 相关展示。
- `/doc-collections` 文档与文档范式视图。
- 图范式相关组件。
- fork 错误展示路径。

## 约束与风险

- 必须保持既有设计语言和功能入口，不做大规模 UI 重排。
- 旧字段残留会造成运行时状态误判；需要 grep 零命中。
- 后端新字段若在个别响应尚未出现，前端类型收紧可能暴露编译错误；需用验证确认。

## 验收标准

- `web/app/src` 下 `published_version_no` 零命中。
- 不再用 `source_kind` / `sourceKind` 作为可见性或发布状态判定；builtin 徽标与来源展示可继续使用。
- 范式 publish / unpublish UI 可用，并能表达「已发布」「有未发布修改」。
- 重复 fork 错误能展示后端明确文案。
- `npx tsc --noEmit` 零错误，`npm run build` 成功。
