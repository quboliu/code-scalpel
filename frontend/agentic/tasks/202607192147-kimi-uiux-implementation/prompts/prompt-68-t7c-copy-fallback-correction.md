# T7-C Codex 终审更正：复制 fallback 异常清理

你正在继续同一 Kimi K3 session 的 T7-C。初版已经完成；本次只处理 Codex 终审发现的一个明确缺陷，完成后立刻停止，不开展任何新任务。

## 已确认的事实与缺陷

`src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` 的 `copyFingerprint()` 在 clipboard API 不可用时会创建并 append 隐藏 textarea，再调用 `document.execCommand('copy')`。若 `execCommand` **直接抛异常**（而非正常返回 false），现有 `textarea.remove()` 不会执行，留下临时 DOM 节点。页面会显示失败反馈，但不满足安全 fallback 的资源清理要求。

## 唯一目标

1. 用根本修复保证 fallback 无论 `execCommand` 返回 true/false 或直接抛异常，临时 textarea 都会清理；不可吞掉错误，外层现有 catch 仍必须显示失败反馈。
2. 在既有 `src/__tests__/studio/run-detail-page.test.tsx` 增加/扩展回归断言：clipboard 不可用且 `document.execCommand` 抛异常时，显示 `Copy failed`，且 `document.querySelectorAll('textarea')` 不遗留该临时节点（或等价、确定性的清理断言）。保留既有 success / false-return fallback 断言。
3. 更新既有 T7-C 报告 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7c-run-detail-page.md`：如实记录这次 Codex 审计更正和最终测试数；不要改写历史为“从未发现问题”。

## 读写范围（精确白名单）

只可读取/修改：

1. `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`
2. `src/__tests__/studio/run-detail-page.test.tsx`
3. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7c-run-detail-page.md`
4. 本 prompt（仅需读，不得改）

禁止改任何其他文件，包括 CodeBlock、共享组件、messages、API client、路由、配置、lockfile、commands.md、其它测试、任务计划。不得 Git add/commit/push/rebase/merge/reset/checkout；不得启动或访问服务、端口、Docker、浏览器、`:3000`、网络；不得调用 subagent。

## 验收与停止条件

只运行必要的定向检查：

```bash
npx vitest run src/__tests__/studio/run-detail-page.test.tsx
npm run typecheck
npx eslint "src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx" src/__tests__/studio/run-detail-page.test.tsx
git diff --check
git status --short
```

完成后只输出：修复点、测试结果、实际写入文件清单、是否有任何禁止操作；然后停止。
