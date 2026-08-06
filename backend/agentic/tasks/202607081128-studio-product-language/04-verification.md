# 04 验证：Studio / Workbench 语义冻结

## 静态验证

- `rg` 复核 `CONTEXT.md`、`README.md`、`docs/adr`、`docs/design`、`docs/access-pages.md`、`docs/hf-design-system.md` 中的 `Studio / Workbench / workbench / /studio / /workbench` 命中。
- 高风险旧句子复核：
  - `新前端不保留 Studio`
  - `Studio 产品入口`
  - `Studio（已作废）`
  - `Workbench 草稿`
  - `Workbench/Bucket`
  - `Doc Workbench 是创作入口`
  - `Draw Workbench 是创作入口`

## 结果

- 目标态文档已经统一为：`Studio = /studio 正式全局创作工作台`。
- `Workbench` 命中只保留在：
  - 历史 ADR / legacy alias 说明；
  - TODO-003 的迁移规则；
  - 明确禁止把 Workbench 作为新增产品词的句子；
  - ADR 0011/0015 中的历史实现路径记录。
- 前端路由事实复核：
  - `next.config.js` 把 `/workbench` 和 `/workbench/:path*` 永久重定向到 `/studio`。
  - 当前正式路由文件为 `src/app/(dashboard)/studio/page.tsx`。

## 未跑项

本任务只改文档，没有运行时代码、OpenAPI 或 UI 改动；未跑后端单测和浏览器验证。
