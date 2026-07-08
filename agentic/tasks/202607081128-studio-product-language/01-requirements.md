# 01 需求分析：冻结 Studio / Workbench 产品语言

## 背景

`深度整改TODO计划-20260708.md` 的 TODO-002 指出：当前 `/studio` 已通过 `202607050629-space-studio-unify` 任务重新确认为正式全局创作入口，但后端 `CONTEXT.md` 和部分 ADR 仍写着“Studio 作废 / 不保留 Studio 产品入口”。这会让后续端点、DTO、seed、prompt 和文档继续扩散错误命名。

## 目标

- 在后端领域词表中确认：`Studio` 是正式全局创作工作台。
- 明确 `Workbench` 是历史路由/历史代码命名，不是新增后端领域名。
- 用 ADR 固化命名规则，为 TODO-003 的 `workbench` 命名冻结门禁提供依据。
- 修正 README 的入口说明，避免继续把 `/workbench` 当产品主入口。

## 非目标

- 不重命名运行时代码、端点、DTO。
- 不删除 `/workbench` 兼容路由。
- 不实现 TODO-003 的 allowlist 门禁。
- 不改前端 UI 或业务逻辑。

## 用户故事

作为后续开发者，我需要从文档中明确知道：新能力应该接入 Studio / Space / Document / Draw 等 canonical 词，而不是继续新增 Workbench 命名。

## 验收

- `CONTEXT.md` 不再声明 `/studio` 退役或不保留。
- 新 ADR 说明 `Studio` 与 `Workbench` 的当前关系。
- README 模块表和 Quickstart 不再把 `/workbench` 当主入口。
- `rg` 验证：允许历史 ADR / 历史任务记录中的 Workbench，禁止目标态误导。
