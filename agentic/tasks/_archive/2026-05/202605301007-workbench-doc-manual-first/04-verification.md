# 04 部署与验证

## 文档信息

- Task ID: 202605301007-workbench-doc-manual-first
- 日期: 2026-05-30
- 执行人: Codex

## 构建 / 测试

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 通过 | 无输出，退出码 0 |
| Smoke 脚本语法检查 | `bash -n scripts/doccreation-drafts-smoke.sh` | 通过 | 覆盖本轮新增 smoke 分支语法 |

## 验证覆盖

- TypeScript 层验证 `CreateDraftInput`、`EmptyWorkbench` props、空状态本地 state、`Textarea` / `Input` 使用没有类型错误。
- 验证范围覆盖整个 `web/app` tsconfig，不只是单文件。
- `scripts/doccreation-drafts-smoke.sh` 已扩展 manual-first markdown 创建和 `creation-drafts` 删除保护检查，并通过 shell 语法检查。

## 未执行项

- 未启动前端浏览器冒烟。
- 未启动后端真实 API 冒烟。
- 未确认用户在空状态输入后真实创建草稿的端到端行为。
- 未运行 `scripts/doccreation-drafts-smoke.sh` 的真实服务版本；需要独立栈或本地服务已启动。

## 验证结论

本轮代码通过前端全量类型检查，但尚未做浏览器/API 症状级验证。因此该项在总矩阵中标为“已实现待验证”，待 Stage 1 MVP 标准回归统一闭环。
