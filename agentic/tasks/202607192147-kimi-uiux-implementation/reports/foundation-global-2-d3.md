# F-GLOBAL-2 / D3 实施报告（Dashboard error）

## 契约落实

- 保留 client boundary、next-intl、亮色卡片、既有日志与 testid，并为 `main` 增加 `role="alert"`。
- retry 在 mount-only effect 聚焦一次，重渲染不抢焦；继续调用 `reset()`，并提供 `/codesets` 确定性逃生口。
- 两个动作移动端至少 44px；有 digest 时同步显示摘要及解释，无 digest 时同步隐藏。
- 测试以内联 en/zh messages 隔离真实六语言 JSON，覆盖 role、一次聚焦、reset、href、digest/hint、zh 文案与日志去重。

## 写入文件

- `src/app/(dashboard)/error.tsx`
- `src/__tests__/dashboard-error-boundary.test.tsx`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-2-d3.md`

## 实施来源与验证状态

- Kimi K3 已完整展开组件与测试实现，但第三次在首次写入前持续空转；Codex 在时间盒到期后精确中止，并按其已展开方案落盘。
- Codex 将 D1/D2/D3 三组 unit 合并实跑，3 files/30 tests 全绿；typecheck、8 文件 lint 与 `not-found.spec.ts` Playwright discovery 全绿。尚未运行 build。

## Codex 待核项

- `backToCodesets` 与 `digestHint` 已在 Global-2 收尾时进入六语言 JSON，并通过 15-key 对称审计。
- Next Link 在 jsdom、mount-only focus 次数及 digest/hint 同现同隐均已由 unit 实测覆盖。
