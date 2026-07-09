# 需求

## 任务

把前端质量门从“可选本地命令”升级为“推送前本地强制门”，在 CI runner 暂停的窗口期仍然保证 lint、类型、OpenAPI 生成类型、测试、构建全部通过。

## 范围

- 新增 `npm run gate`，按 CI 顺序执行 `lint -> typecheck -> OpenAPI 类型漂移门 -> test -> build`。
- OpenAPI 类型漂移门必须 fail-closed：生成文件已有未提交改动时直接失败；codegen 造成漂移时打印修复指引、还原本次生成造成的工作区改动并失败。
- 新增 `scripts/hooks/pre-push` 调用 `npm run gate`。
- 新增 `npm run hooks:install`，配置 `core.hooksPath scripts/hooks`。
- `CLAUDE.md` Commands 段补充新门禁命令。
- 保留现有 `npm run check` 语义不变。

## 非目标

- 不改后端、Docker、CI workflow。
- 不 push。
- 不提供静默跳过某个门禁步骤的分支。

## 验收

- `npm run gate` 绿。
- 注入 TS 类型错、OpenAPI 类型漂移、lint 错三种红态时，`npm run gate` 均非零退出。
- 红态撤销后工作区干净，尤其 OpenAPI 漂移门不能残留 `src/lib/api-types.gen.ts` 改动。
- `npm run hooks:install` 后，`core.hooksPath` 指向 `scripts/hooks`。
