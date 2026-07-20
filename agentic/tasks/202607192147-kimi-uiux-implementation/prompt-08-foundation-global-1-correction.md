# F-GLOBAL-1 Codex 运行纠偏（续接原 Kimi session）

不要重做调研或长篇解释，按以下真实运行证据立即修正。护栏仍为原 F-GLOBAL-1 worktree/branch；禁止 Git 写操作、测试、lint、typecheck、Playwright、build、Docker、服务、网络、子 agent。

只可读写：

- `src/__tests__/platform/disabled-module-notice.test.tsx`
- `e2e/nav-alignment.spec.ts`
- `e2e/module-disabled.spec.ts`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-1.md`

生产实现、messages、next config 均不得再改。

Codex 已真实执行：

- `npm run typecheck`：通过。
- 上述生产/测试/e2e 文件定向 ESLint：通过。
- `vitest run src/__tests__/platform/disabled-module-notice.test.tsx`：10 tests 中 2 passed、8 failed。8 个渲染测试全部在 `I18nProvider -> useRouter()` 处报 `invariant expected app router to be mounted`，尚未走到业务断言。

修正要求：

1. 在该单测按仓库既有模式 mock `next/navigation`：保留 actual exports，`useRouter` 返回至少 `refresh/push/replace/prefetch` 的 `vi.fn()`；不得 mock `@/lib/i18n`，因为本测试必须真实验证六语言 messages/interpolation。
2. 安全 from 参数化覆盖评审要求的四族攻击值：`https://attacker...`、`//attacker...`、`/\\attacker...`、`javascript:...`。每个都必须断言显示/重试 href 回退 `/codesets`，且攻击者原文不在 DOM。保留合法站内 from 的正向用例。
3. server page 已声明支持 query 数组，补一条数组取首值测试，避免未验证分支；测试 helper 类型同步为 `string | string[]`。
4. `e2e/module-disabled.spec.ts` 禁用态也应至少覆盖上述四族恶意 from，不只 `https://`；用循环逐个 `page.goto`，逐次断言安全回退与原文不出现，不能只断言 href 不含 `attacker`（`javascript:` 不含该词）。
5. `e2e/nav-alignment.spec.ts` 的 E7 保持“从真实 DOM 获取现存 id、无数据 fail-closed”原则；把最终证明从“任意 h1 可见”加强为明确排除列表页/未找到空态，并断言详情 URL 与取到的 id 一致。不要虚构 fixture 或任意 id。
6. 更新报告：记录本轮真实失败、根因、修正与待 Codex 复验，不再写成只有“未运行”。

完成后只做 `git status --short` 和这 4 文件限定 diff；最终只列实际写入文件、越界/阻塞。
