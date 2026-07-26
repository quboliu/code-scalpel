# Kimi K3 续接纠偏：T4-B safeRedirect fallback 安全契约

Model/task: 继续 T4-B 同一个 Kimi K3 session。你已经完成 T4-B 主体实现、测试和报告；Codex 独立审计发现一个必须修的安全契约缺口。请只做本纠偏，不要扩大到 T4-C 或其他页面。

## 当前分支

- `feat/202607192147-kimi-uiux-lane-c-t4b-draft-handoff`
- 当前已有 T4-B 未提交改动。

## 问题

你把 `safeRedirect(raw, fallback = DEFAULT_REDIRECT)` 改成所有拒绝分支直接 `return fallback`。这满足当前调用 `safeRedirect(from, '/paradigms')`，但弱化了 `safeRedirect` 原函数契约：返回值应始终是安全站内相对路径。

如果未来有人误传：

```ts
safeRedirect('javascript:alert(1)', 'https://attacker.example')
```

当前实现会返回外链 fallback。即使当前调用点没这么传，这也是安全 helper 的契约回退。

## Read scope

只读取：

- `agentic/tasks/202607192147-kimi-uiux-implementation/prompt-28-lane-c-t4b-safe-redirect-correction.md`
- `src/lib/safeRedirect.ts`
- `src/__tests__/safe-redirect.test.ts`
- `src/__tests__/lib/safeRedirect.test.ts`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md`

## Write scope

只允许修改：

- `src/lib/safeRedirect.ts`
- `src/__tests__/safe-redirect.test.ts`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4b-draft-handoff.md`

不要修改其它文件，不要跑部署/Docker/服务，不要触碰 `:3000`，不要 git commit/push。

## 必须修到的行为

1. `safeRedirect(raw)` 默认行为完全不变。
2. `safeRedirect(raw, '/paradigms')` 行为保持：非法 raw 回落 `/paradigms`，合法 raw 原样保留。
3. fallback 本身也必须被安全归一化：
   - fallback 合法站内路径：可作为回落值；
   - fallback 缺失、空值、非 `/` 开头、`//evil`、`/\\evil`、`javascript:`、`data:`、`http(s)://...` 等不合法时，回落到 `DEFAULT_REDIRECT`。
4. 返回值仍必须永远以单个 `/` 开头，且不以 `//` 或 `/\\` 开头。
5. 不要改变 `DEFAULT_REDIRECT = '/codesets'`。

建议实现方式：抽一个内部 `normalizeSafePath(value)`，raw 和 fallback 共用同一套校验；`safeRedirect` 先算 `safeFallback = normalizeSafePath(fallback) ?? DEFAULT_REDIRECT`，再算 raw，raw 不合法时返回 `safeFallback`。

## 测试要求

在 `src/__tests__/safe-redirect.test.ts` 增加用例，至少覆盖：

- `safeRedirect(null, 'https://attacker.example') === '/codesets'`
- `safeRedirect('javascript:alert(1)', 'https://attacker.example') === '/codesets'`
- `safeRedirect('https://attacker.example', '//evil.com') === '/codesets'`
- `safeRedirect('', '/\\evil.com') === '/codesets'`
- 合法 raw 仍优先：`safeRedirect('/doc-collections', 'https://attacker.example') === '/doc-collections'`

也请确保既有自定义 fallback `/paradigms` 测试继续通过。

## 必须运行

- `npm run test -- src/__tests__/safe-redirect.test.ts src/__tests__/lib/safeRedirect.test.ts`
- `npm run test -- src/__tests__/paradigms/draft-canvas-cancel.test.tsx src/__tests__/paradigms/draft-handoff-navigation.test.ts src/__tests__/safe-redirect.test.ts src/__tests__/paradigms/selection-handoff.test.ts src/__tests__/lib/safeRedirect.test.ts`
- `npm run typecheck`
- `npx eslint src/lib/safeRedirect.ts src/__tests__/safe-redirect.test.ts`
- `git diff --check`

## 报告更新

在 T4-B 报告追加一小节「Codex 纠偏后修正」或更新 safeRedirect 小节，明确：

- 初版问题：fallback 未校验会弱化 helper 契约；
- 修正方式：fallback 也走相同安全归一化，不合法 fallback 回 DEFAULT_REDIRECT；
- 复跑测试结果。

终端总结请给：

- 修改文件
- 跑过的命令和结果
- 是否还有偏差
