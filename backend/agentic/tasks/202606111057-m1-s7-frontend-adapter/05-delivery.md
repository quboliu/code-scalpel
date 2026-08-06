# M1 S7 前端适配交付总结

## 变更说明

- `web/app/src/lib/api.ts` 已对齐统一资产内核字段：DiagramSet 发布帧改为 `published_version_id`，Document 补 `owner_id` / `visibility` / fork 血缘字段，范式补 `published_version_id`，Routine 改用 `owner_id` / `forked_from_id`。
- DiagramSet 列表、抽屉、Market 适配器、绘图工作台发布状态已从 `published_version_no` 切到 `published_version_id` / `visibility`；管理动作按 `owner_id + can_edit` 判定，`source_kind` 只保留来源和 builtin 徽标用途。
- 文档集合列表与文档工作台公开状态已改读 `visibility`，`published_revision_id` 只保留为发布帧信息。
- 写作范式与图范式画廊已接入 publish / unpublish 按钮，展示「已发布 / 草稿」和「有未发布修改」状态；owner 才显示发布操作。
- Market 与图范式 fork 错误提示已优先展示后端返回的明确错误文案；Routine 列表在公开且非本人例程上增加 fork 按钮。

## 验证结论

- `npx tsc --noEmit`：通过，零错误。
- `npm run build`：通过。
- `web/app/src` 下 `published_version_no|publishedVersionNo`：零命中。
- `/tmp/m1-s7-report.md` 已写入完整报告。

## 闭环结论

本任务按 S7 要求完成前端字段、判定点、范式发布操作、fork 错误提示与 Routine fork 入口适配。未触碰后端 Go 代码，未运行 `git` / `docker`。
