# 05 交付总结与闭环

- Task ID: 202605301012-workbench-doc-stage1-regression
- 日期: 2026-05-30
- 任务类型: A 级验证资产建设

## 变更说明

新增 Workbench Doc 专用浏览器 smoke 脚本，为 Stage 1 MVP 标准回归建立可重复验证资产。

## 实施内容

- 新增 `scripts/workbench-doc-smoke.mjs`。
- 脚本支持环境变量：`WORKBENCH_DOC_FRONTEND`、`WORKBENCH_DOC_API_BASE`、`CHROMIUM_PATH`。
- 脚本注册一次性干净用户，验证 manual-first 空状态，再通过 API 创建 revision fixture，并在 UI 中验证草稿选择、版本快照和对比当前。
- 脚本会在 `.tmp/workbench-doc-smoke/` 写入截图和 `result.json`。
- API smoke 也已扩展并实测 `creation-drafts` 删除保护和 manual-first markdown 保留。

## 验证结果

- `node --check scripts/workbench-doc-smoke.mjs` 通过。
- 重建并重启 `drawv3-smoke` 的 server/frontend 后，API smoke 通过：24/24。
- 浏览器 smoke 通过：manual-first 空状态、fixture 草稿选择、版本快照、版本对比全部 PASS。

## 未闭环项

- Stage 1 仍需 Tack namespace / skill copy readonly 专项回归和最终 MVP 总回归。

## 闭环结论

本轮完成 Stage 1 回归资产建设并在独立栈实测通过。manual-first、`creation-drafts` 删除保护、版本查看/对比可标为已闭环。总目标仍未完成；下一步推进 Tack namespace / skill copy readonly 专项回归。

## 2026-05-30 Stage 1 总回归闭环补充

Stage 1 MVP 总回归已完成。当前阶段的功能、治理与 smoke 验证均通过，可进入 Stage 2 真实 Doc Agent 生成链路。剩余未完成能力不再属于 Stage 1，而是 PRD 后续阶段：真实 Agent、proposal/AST patch、trace/evidence/citation、Space 发布、Doc/Draw、模板预设、协作权限与最终总验收。
