# Kimi K3 执行包：Lane A / T1-B / P04 账户全端登出确认

你是受 Codex 监督的实施协作者。不要复述方案，不要写长篇分析；完成最少必要读取后立即编辑。本 session 只做下述微批，完成后停止，不 commit、不 push。

## 现场护栏

- 工作目录必须是：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-content`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-a-content`
- 起始 HEAD 必须是：`895c385118488605430b96867f934743e1df665f`
- 本地可能有一个未跟踪的 `node_modules` symlink，仅供测试复用依赖；这是预期支援物，禁止编辑、删除或 stage。
- 若任一不符，立即停止并报告；绝不能切换分支或触碰 main。

## 唯一范围

只准写这些文件：

1. `src/app/(dashboard)/account/page.tsx`
2. `src/__tests__/account/account-page.test.tsx`（新建）
3. `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-a-i18n.md`（新建）
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t1b-account.md`（新建）

绝对禁止修改 `messages/*.json`、`src/app/globals.css`、`src/components/hf/**`、package/lock、Docker、hooks、其它页面与 `commands.md`。

## 必做行为

- 把会话刷新按钮改为共享 `Button variant="outline"`，保留加载/禁用语义与图标。
- 把“退出全部”改为共享 `Button variant="destructive"`。
- 点击“退出全部”只打开共享 `ConfirmDialog`，此时绝不能调用 `logoutAll`。
- 对话框必须明确说明：该操作会撤销所有设备上的活动会话，并包括当前会话；使用 `danger`，把 `logoutAllPending` 传给 `pending`。
- 取消、ESC、overlay、X 都不得调用 `logoutAll`；共享组件已负责关闭路径，本页面只需正确传入 `onCancel`。
- 只有确认才调用一次 `logoutAll`。请求进行中要显示 loading 并阻止重复确认/关闭；成功后关闭对话框，失败后允许用户重试。
- 文案必须走 `t(...)`。代码可引用待新增的 `account.logoutAllConfirmTitle`、`account.logoutAllConfirmDescription`、`account.logoutAllConfirmAction`，取消使用现有 `common.cancel`。在 `lane-a-i18n.md` 列出这些 key 的英文、华文建议；不要编辑翻译 JSON。
- 不做 P04 其它条目，不重排账户页，不改头像按钮。

## 测试与停止条件

- 新增页面级测试，至少证明：打开对话框不调用；取消不调用；确认只调用一次；pending 阻止重复确认；刷新仍调用 sessions API。
- 项目使用 Vitest/Chai，禁止使用未配置的 jest-dom matcher（例如 `toBeInTheDocument`、`toBeDisabled`）。使用原生属性/布尔断言。
- 可运行且只运行：`npx vitest run src/__tests__/account/account-page.test.tsx`。不要跑全量 gate/build/ST。
- 报告写明实际改动文件、测试命令和真实结果。最后输出简短摘要后停止。
