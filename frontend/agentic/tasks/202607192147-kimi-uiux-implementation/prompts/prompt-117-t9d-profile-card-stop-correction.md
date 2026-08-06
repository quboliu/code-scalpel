# T9-D 审计返修：Profile Card 不可停止语义根修

Codex 终审发现 T9-D 当前交付不可接受的一处 UX 矛盾：`useUnifiedTasks` 仍把 active 的 `profile-card` 标为 `canStop=true`，但当前后端已没有 Profile Card 的取消端点。TaskRow 因而会让用户完成两段「停止」确认，最终没有可观察结果。这不能以 `stopTask` 静默 resolve false 作为交付。

你继续主导本次窄范围根修。只在当前 T9-D worktree 修改：

- `src/lib/tasks/useUnifiedTasks.ts`
- `src/__tests__/lib/use-unified-tasks.test.ts`
- 如确有必要才改 `src/__tests__/tasks/all-page.test.tsx` / `src/__tests__/components/task-row-stop.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9d-tasks-all-implementation.md`
- 本 prompt

禁止修改其它页面/共享 UI/API/类型/路由/messages/配置，禁止 Git commit/push/merge/rebase、部署、服务/端口、subagent。

## 必须完成

1. 在统一任务正规化的单一真源处，把所有没有真实 stop endpoint 的 kind（当前至少 `profile-card`）规范为 `canStop=false`。不要在 TaskRow 或 `/tasks/all` 调用点做遮掩。
2. `agent` 的真实 `api.agent.cancel` 异步 pending/error/retry 语义必须完全保持；其它没有端点的 kind 不得渲染停止入口，也不得调用 cancel API。
3. 添加/调整回归测试，实际验证 active Profile Card 在 `/tasks/all` 的统一任务语义中 `canStop=false`，且不会调用 agent cancel；已有 Agent 停止成功/失败/并发拒绝测试保持。
4. 报告必须把原先「确认后无效果」的已知边界删除，改为如实说明根因与修复；更新测试结果。
5. 实跑 `git diff --check`、`npm test -- src/__tests__/lib/use-unified-tasks.test.ts src/__tests__/tasks/all-page.test.tsx src/__tests__/components/task-row-stop.test.tsx`、`npm run typecheck`。

这是桌面任务，绝不新增 breakpoint/mobility 行为。完成后停止，留给 Codex 复验。
