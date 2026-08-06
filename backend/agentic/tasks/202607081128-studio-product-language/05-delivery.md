# 05 交付：Studio 产品语言冻结

## 交付内容

- 更新 `CONTEXT.md`：
  - 明确 Studio 是 `/studio` 正式全局创作工作台。
  - 明确旧 Studio 资产聚合 / 公共库语义作废，但 `/studio` 不退役。
  - 明确 Workbench 是 legacy alias / 历史代码命名。
- 新增 ADR 0032：
  - 冻结 Studio / Space / Bucket / Workbench 的当前语义。
  - 规定新增后端端点、DTO、seed、prompt、文档不得使用 `workbench` 作为正式领域名。
- 修正旧 ADR 0008 / 0010 / 0013：
  - 保留历史上下文。
  - 加当前语义注记，避免误读。
- 修正 README、access-pages 和前端设计活文档：
  - `/studio` 是产品入口。
  - `/workbench*` 是 legacy redirect。
  - Space 是项目空间，编辑跳 Studio。

## 风险与后续

- 运行时代码中仍有 `workbench` 路由、目录、i18n key、seed key 等历史命名。这是 TODO-003 的范围，本任务不重命名 runtime。
- 下一步应建立 `workbench` 命中迁移表和新增冻结门禁，防止旧命名继续扩散。
