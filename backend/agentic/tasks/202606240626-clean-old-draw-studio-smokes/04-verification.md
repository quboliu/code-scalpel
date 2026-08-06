# 验证记录

## 静态残留检查

```bash
rg -n "smoke:studio|studio-browser-smoke|draw-v2-phase[2-5]-smoke|draw-v2-smoke|draw-v2-probe" \
  web/app scripts docs/architecture docs/onboarding docs/engineering \
  -g '!**/.next/**' -g '!**/node_modules/**'
```

结果：只剩三处当前文档说明“已删除 `studio-browser-smoke.mjs`”，没有活执行入口残留。

```bash
test ! -e scripts/draw-v2-smoke.mjs && \
test ! -e scripts/draw-v2-phase2-smoke.mjs && \
test ! -e scripts/draw-v2-phase3-smoke.mjs && \
test ! -e scripts/draw-v2-phase4-smoke.mjs && \
test ! -e scripts/draw-v2-phase5-smoke.mjs && \
test ! -e scripts/draw-v2-probe.mjs && \
test ! -e scripts/studio-browser-smoke.mjs
```

结果：通过，旧脚本文件均不存在。

## 保留脚本语法检查

```bash
node --check scripts/draw-v3-smoke.mjs
node --check scripts/draw-v3-ui-smoke.mjs
node --check scripts/draw-v3-saveas-smoke.mjs
node --check scripts/workbench-doc-draw-smoke.mjs
node --check scripts/verify-ua-cards-parity.cjs
```

结果：全部通过。

## 路由文档漂移

```bash
bash scripts/check-routes-drift.sh
```

结果：

```text
code routes      : 50
doc routes alive : 50
mismatch         : 0
OK: 无漂移。
```

## 前端 lint / build / test

```bash
npm run lint
```

结果：退出码 0。仍有既有 `react-hooks/exhaustive-deps`、`jsx-a11y/role-has-required-aria-props`、`@next/next/no-img-element` warning；本轮不处理。

```bash
npm run build
```

结果：退出码 0。`/studio` route 仍正常出现在 build 路由表，说明本轮删除的是旧 smoke 入口，不是产品页面。

```bash
npm test
```

首次结果：失败 2 个断言，原因是 `/tasks/services` i18n 测试用 `getByText('正常')` / `getByText('up')`，页面中同一状态文案在卡片和明细处各出现一次，测试因“多个元素”失败。这不是本轮功能退化，但会让 CI 红。

处理：把测试断言改为 `getAllByText(...).length > 0` 的等价可见性检查。

复跑：

```bash
npm run test -- src/__tests__/tasks/services-i18n.test.tsx
npm test
```

结果：

```text
src/__tests__/tasks/services-i18n.test.tsx: 2 passed
Test Files 87 passed (87)
Tests      439 passed (439)
```

## Whitespace 检查

```bash
git diff --check
```

结果：通过，无输出。

## 结论

R3 验证通过。旧 Draw V2 / Studio smoke 可执行入口已删除，保留脚本语法正常，route 文档无漂移，前端 lint/build/test 均通过。既有 lint warning 与 Dependabot 漏洞告警不属于本任务范围。
