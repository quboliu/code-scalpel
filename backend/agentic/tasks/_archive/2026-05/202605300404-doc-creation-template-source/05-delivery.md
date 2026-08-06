# 05 交付总结与闭环

- Task ID: 202605300404-doc-creation-template-source
- 日期: 2026-05-30
- 任务类型: A 级功能迭代

## 变更说明

- 后端 `pkg/api/doccreation` 完成模板来源闭环：
  - plan 创建/更新时校验 `plan_json.diagram_set_ids`。
  - generate 时加载文档模板版本，用模板 `body_markdown` 渲染 preview。
  - proposal patch/evidence 写入文档模板和图表模板来源。
  - apply 时把 `document_template_version_id` 和 `diagram_usages` 写入 revision，旧 proposal 缺字段时 fallback 到关联 plan。
- 前端 `/workbench/doc` 完成模板来源交互：
  - 新增图表模板多选，复用 `/diagrams` 列表。
  - `plan_json` 写入 `template_slug`、`source_project_ids`、`diagram_set_ids`、`trace_level`、`ui_mode`。
  - 当前计划摘要显示文档模板、图表模板和 `模板待同步` 状态。
  - 生成建议前自动同步文档模板和图表模板变更。
- 测试补充：
  - 模板 preview 渲染。
  - `diagram_set_ids` 解析与去重。
  - evidence refs 记录模板来源。
  - apply proposal 从 plan fallback 文档模板和图表模板来源。

## 验证结果

- `/usr/local/go/bin/go test ./pkg/api/doccreation`: 通过。
- `/usr/local/go/bin/go test ./pkg/api/...`: 通过。
- `./node_modules/.bin/tsc --noEmit --pretty false --project tsconfig.workbench-doc-check.json`: 通过。
- Puppeteer UI 冒烟: 通过，覆盖创建 plan、切换图表模板后显示待同步、生成 proposal、接受 proposal、复核 revision 来源字段。
- `git diff --check`: 通过。
- 未执行全量 `npm run lint`：当前仓库 `next lint` 会进入 ESLint 初始化交互，不适合非交互运行；本轮用窄范围 TypeScript 与浏览器级冒烟覆盖改动面。

## 闭环结论

本轮已闭环。Doc Creation 的两个核心来源现在都能进入创作链路：项目来源继续走 `source_project_ids`，模板来源通过文档模板版本和图表模板 ID 进入 plan、proposal、evidence 和 revision。用户在 plan 创建后改变模板来源时，页面会显示待同步，并在生成建议前自动同步，避免“选择了但未生效”的黑箱行为。
