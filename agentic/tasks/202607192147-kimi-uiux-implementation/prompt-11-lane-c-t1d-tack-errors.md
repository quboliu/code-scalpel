# Kimi K3 执行包：Lane C / T1-D / P29+P31+P33+P34 错误态

你是受 Codex 监督的实施协作者。不要复述方案；核对护栏、最少读取后立即编辑。本 session 只修四个 Tack 列表页的“错误被伪装为空”及 Hooks 行级 pending，完成后停止，不 commit、不 push。

## 现场护栏

- 工作目录必须是：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-c-ops`
- 起始 HEAD 必须是：`895c385118488605430b96867f934743e1df665f`
- 本地可能有一个未跟踪的 `node_modules` symlink，仅供测试复用依赖；这是预期支援物，禁止编辑、删除或 stage。
- 不符即停止；绝不能切分支或触碰 main。

## 唯一范围

只准写：

1. `src/app/(dashboard)/tack/hooks/page.tsx`
2. `src/app/(dashboard)/tack/memory/page.tsx`
3. `src/app/(dashboard)/tack/skills/page.tsx`
4. `src/app/(dashboard)/tack/tools/page.tsx`
5. `src/__tests__/tack/hooks-page.test.tsx`（新建）
6. `src/__tests__/tack/memory-page.test.tsx`（新建）
7. `src/__tests__/tack/skills-page.test.tsx`（新建）
8. `src/__tests__/tack/tools-page.test.tsx`（新建）
9. `agentic/tasks/202607192147-kimi-uiux-implementation/requests/lane-c-i18n.md`（新建）
10. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1d-tack-errors.md`（新建）

禁止修改 `messages/*.json`、`src/app/globals.css`、`src/components/hf/**`、package/lock、Docker、hooks 配置、其它页面和 `commands.md`。

## 必做行为

- 四页的主列表 query 都要取得 `isError`、`error`、`refetch`。
- 渲染优先序必须是：loading → error → empty/filter-empty → data。
- query 失败时用共享 `ErrorState`（page variant）显示本页专属的本地化标题、说明、错误与 retry；重试调用该 query 的 `refetch`。错误态绝不能同时出现“暂无/无匹配”文案。
- 建议 key：`tack.hooks.loadErrorTitle/loadErrorDescription`、`tack.memory.*`、`tack.skills.*`、`tack.tools.*`；retry 用现有 `common.retry`。在 `lane-c-i18n.md` 给出英文、华文建议，不编辑翻译 JSON。
- Hooks 删除手写 `actionButtonClassName`，行动按钮改用共享 `Button variant="outline" size="sm"`。
- Hooks pending 必须精确为 `toggleMutation.isPending && toggleMutation.variables?.id === hook.id`；只让被点击行显示 loading/disabled，其它行不能一起显示 pending。
- 不实现 URL mode、SearchInput、响应式表格、删除确认等后续条目。

## 测试与停止条件

- 四个页面测试都要模拟主 query reject，证明出现 `role="alert"`、不出现对应 empty-state，并验证 retry 会再次请求。
- Hooks 另测两行数据：让 update Promise 保持 pending，点击第一行后只有第一行 pending/disabled，第二行保持可用。
- 使用 Vitest/Chai，禁止未配置的 jest-dom matcher。
- 可运行且只运行四个新增测试文件；不要跑全量 gate/build/ST。
- 报告写明真实改动与测试结果，然后停止。
