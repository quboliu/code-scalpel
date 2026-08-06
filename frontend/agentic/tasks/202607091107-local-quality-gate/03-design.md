# 03 方案设计：前端质量门本地强制化（R3）

- Task ID: `202607091107-local-quality-gate`
- 分支/worktree: `chore/local-quality-gate`（基于 `main` @ 8cd56dd）
- 级别: A（工程门禁）
- 来源: `前后端工业级深度评审报告-20260709.md` G1；`深度整改执行Plan-20260709.md` R3

## 背景（已实测）

CI runner 按 2026-07-05 用户裁决搁置，前端 CI 实际不运行。仓库有 `npm run check`（= lint + typecheck + test），但**缺 gen:api 契约漂移门、缺 build、无 pre-push hook**（`core.hooksPath` 未设）。

门禁组件实测今天是绿的：`npm run lint` PASS、`npm run gen:api` 后 `git diff src/lib/api-types.gen.ts` **无漂移** PASS。所以可以直接焊门，无需先修债。

## 总护栏

- **走根本解**：门 fail-closed，不留静默跳过分支；不因为「某步慢」就默认跳过。
- 不碰后端、不碰 docker、不 push（组长 review + 验收）。
- 不恢复 CI workflow（用户 07-05 裁决），只做本地强制。

## Part A：`npm run gate`

新增 `scripts/gate.sh`（可独立执行；`package.json` 加 `"gate": "bash scripts/gate.sh"`），**镜像 `.github/workflows/ci.yml` 的全部步骤**，任一失败即非零退出：

1. `npm run lint`
2. `npm run typecheck`
3. **OpenAPI 类型漂移门**：`npm run gen:api` 后 `git diff --exit-code src/lib/api-types.gen.ts`。
   - 有漂移 → 打印「openapi.yaml 改了但没重新 gen，请跑 `npm run gen:api` 并提交」，然后 **`git checkout -- src/lib/api-types.gen.ts` 还原工作区**（避免 gate 把用户工作区弄脏），最后 fail。
   - 注意：若 `api-types.gen.ts` 本来就有未提交改动，先提示用户处理，不要盲目 checkout 覆盖用户改动 —— 检测到该文件已 dirty 时应直接 fail 并说明。
4. `npm run test`（vitest run）
5. `npm run build`

保留现有 `npm run check` 不动（快速三件套），`gate` 是提交/推送前的完整门。

## Part B：pre-push hook（强制点）

- 新增 `scripts/hooks/pre-push`（可执行、进版本库）：调 `npm run gate`；失败即拒绝 push，提示「如确需绕过：`git push --no-verify`，但这违反工程纪律」。
- 新增 `npm run hooks:install`（或 `scripts/install-hooks.sh`）：`git config core.hooksPath scripts/hooks`。`core.hooksPath` 是 per-clone 本地配置，无法随仓库自动生效，必须一键安装 + 文档。
- 在 `CLAUDE.md` 的 Commands 段落加：新克隆后先 `npm run hooks:install`；`npm run gate` 是推送前唯一门。

## 验证（04 记录）

- `npm run gate` 全绿；记录耗时。
- **fail-closed 实测**：分别故意注入 ① 一个 TS 类型错 ② 改 `openapi/openapi.yaml`（不重新 gen）制造契约漂移 ③ 一个 lint 错 —— 三种情况 `npm run gate` 均必须非零退出且给出可读原因；随后撤销注入，确认工作区干净（尤其漂移门不能残留改动）。
- `npm run hooks:install` 后，红 gate 状态下 `git push` 被拦。

## 回滚

- 新增脚本 + npm script + hook，删除即回滚；`git config --unset core.hooksPath` 解除 hook。

## 交付

- 建议 1-2 个 commit（`chore(gate): 新增 npm run gate 含契约漂移门` / `chore(hooks): pre-push 强制质量门`），华文正文，`task: 202607091107-local-quality-gate` footer。补 04/05/commands。**不 push**。
