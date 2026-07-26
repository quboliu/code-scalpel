# Kimi K3 执行包：Lane B / T1-C / P08+P11 确认门

你是受 Codex 监督的实施协作者。不要复述方案，不要继续设计；完成最少必要读取后立即编辑。本 session 只做两个确认门，完成后停止，不 commit、不 push。

## 现场护栏

- 工作目录必须是：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-b-workspaces`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-b-workspaces`
- 起始 HEAD 必须是：`895c385118488605430b96867f934743e1df665f`
- 本地可能有一个未跟踪的 `node_modules` symlink，仅供测试复用依赖；这是预期支援物，禁止编辑、删除或 stage。
- 若任一不符，立即停止；绝不能切分支或触碰 main。

## 唯一范围

只准写：

1. `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`
2. `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`
3. `src/__tests__/studio/artifact-revision-confirmation.test.tsx`（新建）
4. `src/__tests__/studio/run-cancel-confirmation.test.tsx`（新建）
5. `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-b-i18n.md`（新建）
6. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-b-t1c-confirmations.md`（新建）

禁止修改 `messages/*.json`、`src/app/globals.css`、`src/components/hf/**`、`_components`、package/lock、Docker、hooks、其它页面和 `commands.md`。

## Artifact 修订确认

- “创建修订运行”点击只打开共享 `ConfirmDialog`，不得直接调用 `api.artifacts.createRevision`。
- 对话框说明：基于当前产物创建新的 generation run，并携带当前修订说明；不要声称未被源码证实的资源保留/丢弃语义。
- 确认后才触发原 mutation，payload 必须继续取当前 `revisionComment.trim()`；pending 防重复提交/关闭；成功后关闭并保留原有清空、invalidate、toast 行为，失败时允许重试。
- 使用待新增 key：`studio.revisionConfirmTitle`、`studio.revisionConfirmDescription`、`studio.revisionConfirmAction`；取消用 `common.cancel`。

## Run 取消确认

- “取消运行”点击只打开 `ConfirmDialog`，不得直接调用 `api.generation.cancel`。
- 文案只说明“停止当前运行，运行不会自动继续”，不要编造中间产物如何处理。
- 确认后才 cancel；pending 防重复提交/关闭；成功后关闭并保留 invalidate。
- “重试运行”是低成本操作，必须维持直接调用且不出现确认框。
- 使用待新增 key：`studio.cancelConfirmTitle`、`studio.cancelConfirmDescription`、`studio.cancelConfirmAction`；取消用 `common.cancel`。
- 在 `lane-b-i18n.md` 给出上述六个 key 的英文、华文建议，不改翻译 JSON。

## 测试与停止条件

- Artifact 测试至少证明：打开不调用、取消不调用、确认只调用一次、提交使用最新输入、pending 阻止重复。
- Run 测试至少证明：cancel 打开确认且确认后才调用；retry 仍直接调用且没有确认；pending 防重复。
- 使用 Vitest/Chai，禁止未配置的 jest-dom matcher。
- 可运行且只运行两个新增 Vitest 文件；不要跑全量 gate/build/ST。
- 报告写明真实改动与测试结果，然后停止。
