# 验证

## 依赖

- `npm run gate` 首次失败：当前 workspace 未安装 `node_modules`，`next: not found`。
- `npm ci --prefer-offline --no-audit --fund=false`
  - 成功安装依赖，未修改 lockfile。

## 正向门禁

- `npm run gate`
  - 通过：`lint -> typecheck -> OpenAPI type drift -> test -> build` 全部执行。
  - OpenAPI codegen 后 `git diff --exit-code src/lib/api-types.gen.ts` 无漂移。
  - Vitest：119 个测试文件通过，610 个测试通过。
  - Next build 通过；仅输出既有 ESLint warnings。
- `time npm run gate`
  - 通过。
  - 耗时：`real 1m12.043s`，`user 2m4.499s`，`sys 0m53.219s`。

## fail-closed 红态实测

### TS 类型错

- 注入：在 `src/lib/cn.ts` 临时加入 `export const __gateTypeProbe: string = 1`。
- `npm run gate`
  - 非零退出，exit code `2`。
  - lint 阶段先通过，typecheck 阶段报 `TS2322: Type 'number' is not assignable to type 'string'`。
- 撤销探针后：
  - `git diff -- src/lib/cn.ts` 无输出。

### OpenAPI 类型漂移

- 注入：在 `openapi/openapi.yaml` 的 `LoginRequest` schema 临时加入 `gate_probe?: string` 对应字段，不提交生成文件。
- `npm run gate`
  - 非零退出，exit code `1`。
  - lint / typecheck 通过。
  - `npm run gen:api` 后 `git diff --exit-code src/lib/api-types.gen.ts` 打出 `gate_probe?: string` 漂移。
  - 输出修复指引：运行 `npm run gen:api` 并提交 `src/lib/api-types.gen.ts`。
  - gate 自动还原 `src/lib/api-types.gen.ts`。
- 验证还原：
  - 失败后 `git diff -- src/lib/api-types.gen.ts` 无输出。
  - 仅剩故意注入的 `openapi/openapi.yaml` diff；撤销后 `git diff -- openapi/openapi.yaml src/lib/api-types.gen.ts` 无输出。
- 实现调整记录：
  - 初版使用 `git checkout -- src/lib/api-types.gen.ts`，在当前 sandbox 中因真实 `.git/worktrees/.../index.lock` 位于只读 workspace 外而无法还原。
  - 已改为 `git diff -- src/lib/api-types.gen.ts | git apply -R --whitespace=nowarn`，只反向应用 gate 自己造成的工作区 diff，不写 Git index。
  - `gen:api` 自身失败时也会尝试还原 gate 造成的生成文件 diff 后再失败。

### lint 错

- 注入：在 `src/lib/cn.ts` 临时加入不完整声明 `export const __gateLintProbe =`。
- `npm run gate`
  - 非零退出，exit code `1`。
  - 第一阶段 lint 直接报 `Parsing error: Expression expected.`，未进入 typecheck。
- 撤销探针后：
  - `git diff -- src/lib/cn.ts` 无输出。

## 生成文件预置 dirty 保护

- 注入：在 `src/lib/api-types.gen.ts` 文件头临时加入注释，让生成文件在 gate 前已 dirty。
- `npm run gate`
  - 非零退出，exit code `1`。
  - OpenAPI 漂移门在 codegen 前报 `src/lib/api-types.gen.ts already has uncommitted changes`。
  - 未运行 `npm run gen:api` 覆盖该文件。
- 撤销探针后：
  - `git diff -- src/lib/api-types.gen.ts` 无输出。

## hook

- `npm run hooks:install`
  - 当前 sandbox 无法完成：`git config core.hooksPath scripts/hooks` 需要写真实 `.git/config`，该路径在 workspace 外且只读。
  - 这是本会话权限限制，不是脚本语义分支；命令已按要求接入 `package.json`。
- 直接红态执行 `scripts/hooks/pre-push`
  - 注入同 lint 探针后执行 hook，exit code `1`。
  - hook 调用 `npm run gate`，失败后输出 `pre-push: npm run gate failed; push rejected.` 和 `git push --no-verify` 纪律提示。
  - 未执行真实 `git push`。

## 工作区检查

- 所有红态探针撤销后：
  - `git diff -- src/lib/cn.ts openapi/openapi.yaml src/lib/api-types.gen.ts package-lock.json` 无输出。
  - `git diff --check` 通过。
  - `git status --short` 只剩本任务交付文件改动。
