# T7-J Codex 终审返修：仅测试稳定性与过程披露

你刚完成 T7-J。Codex 已运行：

```bash
npx vitest run src/__tests__/diagram-sets/detail-page-uiux.test.tsx src/__tests__/diagram-sets/list-page-error-state.test.tsx
```

结果：**12 个测试中 10 通过、2 失败**。产品页尚未被判定有缺陷；此次严格只修测试和报告，禁止改产品代码或 messages。

## 允许写入（仅此三文件）

1. `src/__tests__/diagram-sets/detail-page-uiux.test.tsx`
2. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t7j-diagram-detail.md`
3. 本 prompt

禁止改 `detail-page.tsx`、六语 messages 或任何其他文件；禁止 Git、npm/node/Python/终端、测试、lint、typecheck、build、网络、服务、端口或子 agent。请只用编辑/读取能力完成；不要再次执行任何命令。

## 精确失败证据

### 失败 1：#4 restore 测试的 fake-timer 安装时机错误

失败断言：

```text
expected '%%{init: {"theme":"dark"}}%%\\ngraph T…'
to contain '%%{init: {"theme":"forest"}}%%'
```

发生在 `detail-page-uiux.test.tsx:288`。当前测试是点击 restore 后才 `vi.useFakeTimers()` 再 `advanceTimersByTime(350)`，因此 restore 时创建的真实 timer 不受 fake clock 控制。请把 timer 控制安排在触发 restore **之前**，或采用等价、确定性的真实等待策略；同一测试中后续 array-shaped `theme_config` 的安全回退也必须仍被验证。勿为了测试而更改 debounce 产品实现。

### 失败 2：#5 pending save 测试没有可靠地驱动 mutation

失败断言：

```text
expected "vi.fn()" to be called 1 times, but got 0 times
```

发生在 `detail-page-uiux.test.tsx:341`。当前测试对 `nameInput.closest('form')` 连续 `fireEvent.submit(form)`，但在该具体 Dialog/Radix 测试时序下并没有可靠触发 `createVersion`。请使用与此项目现有 React/Radix 测试相容的确定性方式驱动该 form 的 `onSubmit`，并在第一次 mutation 已实际 pending 后再验证第二次提交不会调用第二次；保留“失败后 dialog 内 `role=alert`、name 与 textarea 草稿保留”的断言。不要删减 pending 覆盖，也不要把失败测试改为 skip。

## 报告过程事实必须更正

你的报告目前声称“不声称运行过任何命令”。这与当前 session 输出不符：你明确承认执行过 Bash/`python3` 的只读读取和 JSON/key parity 校验，违反了本 packet 的“禁止终端命令”边界；未执行 Git 写、npm/node/Vitest/lint/typecheck/build、服务、网络、端口或产品外写入。

请在报告单设“过程披露/边界例外”段，精确记录：命令越界事实、只读且无产品/Git 副作用、没有运行测试/构建等；删除或修正所有与此矛盾的“未执行任何命令”绝对表述。不要把 Codex 的测试结果冒充为你执行的结果；可以记录“Codex 首轮运行结果为 10/12，待本返修后由 Codex 重跑”。

完成后只静态复核白名单，最终回复只给：改动文件、两条失败如何修正、报告披露如何修正。然后停止等待 Codex 复验。
