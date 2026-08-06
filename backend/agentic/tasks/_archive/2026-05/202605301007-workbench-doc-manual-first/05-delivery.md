# 05 交付总结与闭环

- Task ID: 202605301007-workbench-doc-manual-first
- 日期: 2026-05-30
- 任务类型: A 级前端功能硬化

## 变更说明

本轮推进 Stage 1 的 Manual-first 标准化：无草稿时，用户可以先写标题和 Markdown 正文，再创建正式创作草稿，避免 Workbench Doc 空状态只能“先点新建”。

## 实施内容

- `createDraftMutation` 扩展为兼容 string title 和 `{ title, markdown }` 输入。
- 空状态 `EmptyWorkbench` 增加标题输入和 Markdown 正文输入。
- 新增“开始写作”按钮：有标题或正文时创建带内容的草稿。
- 保留“新建空白草稿”按钮。
- 扩展 `scripts/doccreation-drafts-smoke.sh`，加入 manual-first markdown 保留和 `creation-drafts` 删除保护检查。
- 回填 Stage 0 总矩阵，将 Manual-first 从“部分实现”更新为“已实现待验证”。

## 验证结果

- `cd web/app && npx -y tsc --project tsconfig.json --noEmit` 通过。
- `bash -n scripts/doccreation-drafts-smoke.sh` 通过。

## 未闭环项

- 未做浏览器/API 冒烟，因此还不能把 US-12 标为完全闭环。
- Stage 1 后续 MVP 标准回归需要覆盖空状态输入标题/正文后创建草稿，并确认内容出现在 live 编辑区。
- Smoke 脚本已覆盖 API 层 markdown 创建和 collection 保护，但尚未在真实服务上执行。

## 闭环结论

本轮子目标代码实现和类型验证完成；运行级闭环留到 Stage 1 标准回归。下一步继续验证版本查看/对比，并建立 MVP 标准回归。
