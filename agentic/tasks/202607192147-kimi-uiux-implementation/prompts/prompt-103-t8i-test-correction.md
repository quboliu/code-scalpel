# T8-I / P19 验收修正（仅修正 K3 作者产物）

你正在分支 `feat/202607192147-kimi-uiux-lane-a-t8i-paradigms-list` 的工作树：
`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-a-t8i-paradigms-list`。

这是 Codex 独立验收后的一项精确修正，不改变 T8-I 已冻结的产品范围：仅桌面；不新增移动端；不改 API client、共享卡件、`map-with-concurrency.ts`、路由、配置、全局 CSS、服务、端口或任何 Git 状态。

## 唯一允许写入

- `src/__tests__/paradigms/paradigm-list-uiux.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-103-t8i-test-correction.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8i-paradigms-list-implementation.md`（仅追加本次修正与验收证据说明）

不得执行 npm/Vitest/lint/typecheck/build/Git/服务/端口/浏览器/网络命令；不要改任何其他文件。可静态阅读上述测试及 list page（只读）。完成后停止等待 Codex。

## 验收失败事实（必须据此修正）

Codex 运行：

```text
npm test -- src/__tests__/paradigms/paradigm-list-uiux.test.tsx src/__tests__/paradigms/paradigm-space-filters.test.ts src/__tests__/hf/selection-action-bar.test.tsx src/__tests__/hf/search-input.test.tsx
```

结果：39 个测试中 38 通过，唯一失败：

```text
src/__tests__/paradigms/paradigm-list-uiux.test.tsx
#4 300ms 防抖搜索标题/摘要、可访问清除，并与出身过滤叠加
line 327: expect(screen.getByText('Alpha patterns')).toBeTruthy()
TestingLibraryElementError: Unable to find Alpha patterns
```

根因已经由 DOM 证据确认：点击 `System` 后，React Query 对新 key 正在 loading，`Beta habits` 已因旧卡清空而消失；测试的 `waitFor(Beta 消失)` 因此过早成功，随后同步断言 `Alpha patterns` 时新响应尚未落地。不是产品逻辑错误。

## 需要实现的精确修复

在该测试点击 System 后，保持“Beta 消失”的检查，但把 Alpha 断言改为等待新筛选响应实际渲染到 DOM（例如 `await screen.findByText('Alpha patterns')` 或等价 `waitFor`）。随后再断言 `mocks.list` 的最后一次调用含 `{ origin: 'system' }`。

不要降低覆盖：仍须验证 origin 服务端过滤与客户端已稳定搜索叠加，且不允许用任意延时、测试跳过或 mock 伪造绕过。

最后在报告“未执行验证”或新增短小“验收修正”段如实写明：K3 未运行命令；Codex 的定向 Vitest 发现并报告时序测试缺陷；本次仅根据失败证据修正等待条件，待 Codex 复跑。
