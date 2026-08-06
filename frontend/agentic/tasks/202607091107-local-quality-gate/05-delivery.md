# 交付

## 变更摘要

- 新增 `scripts/gate.sh`：
  - 顺序执行 `npm run lint`、`npm run typecheck`、OpenAPI 类型漂移门、`npm run test`、`npm run build`。
  - OpenAPI 漂移门先检查 `src/lib/api-types.gen.ts` 是否已 dirty；若 dirty，直接失败并拒绝覆盖用户改动。
  - codegen 失败或造成漂移时打印可读原因，反向应用生成文件 diff 还原工作区，然后非零退出。
  - 没有跳过 lint/typecheck/test/build 的环境变量或静默分支。
- `package.json`：
  - 新增 `gate`：`bash scripts/gate.sh`。
  - 新增 `hooks:install`：`git config core.hooksPath scripts/hooks`。
  - 保留 `check` 不变。
- 新增 `scripts/hooks/pre-push`：
  - 调用 `npm run gate`。
  - gate 失败即拒绝 push，并提示 `git push --no-verify` 属于违反工程纪律的绕过方式。
- `CLAUDE.md` Commands 段：
  - 补充 `npm run gate`、`npm run hooks:install`。
  - 说明新克隆后先安装 hooks，推送前唯一完整门是 `npm run gate`。
- 补齐任务文档：
  - `01-requirements.md`
  - `02-current-state.md`
  - `04-verification.md`
  - `05-delivery.md`
  - `commands.md`

## 验证状态

- `npm run gate` 已通过，耗时 `real 1m12.043s`。
- fail-closed 已实测：
  - TS 类型错：非零退出。
  - OpenAPI 漂移：非零退出，生成文件被还原。
  - lint 错：非零退出。
  - 生成文件预置 dirty：非零退出且不覆盖。
- `scripts/hooks/pre-push` 红态直接执行已验证会拒绝。
- `npm run hooks:install` 在当前 sandbox 因 `.git/config` 只读无法写入；真实可写 clone 中命令会设置 `core.hooksPath scripts/hooks`。
- 未 push。
- 未改后端、Docker、CI workflow。

## 回滚

- 删除 `scripts/gate.sh`、`scripts/hooks/pre-push`。
- 从 `package.json` 移除 `gate`、`hooks:install`。
- 从 `CLAUDE.md` 移除新增 Commands 说明。
- 本地执行 `git config --unset core.hooksPath` 解除 hook 配置。
