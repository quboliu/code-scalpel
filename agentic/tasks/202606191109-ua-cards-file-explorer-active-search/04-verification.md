# 验证记录

## 环境准备

- `npm run test -- src/__tests__/codesets/ua-cards-files-panel.test.tsx` 首次执行失败：`vitest: not found`。
- 检查后确认指定 worktree 的 `web/app` 有 `package-lock.json`，但没有 `node_modules`。
- 执行 `npm ci` 安装前端依赖成功。安装输出包含 npm audit 的既有依赖漏洞提示：31 个漏洞（1 low、12 moderate、18 high），本任务未处理依赖升级。

## 聚焦测试

命令：

```bash
npm run test -- src/__tests__/codesets/ua-cards-files-panel.test.tsx
```

结果：通过。`1` 个测试文件、`4` 个测试全部通过。

覆盖点：

- symbol selection 派生 active file。
- active file 自动展开父目录。
- 文件名 / 路径搜索过滤并保留目录上下文。
- 无结果态与清除搜索。
- 搜索过滤后的文件点击 reveal。

## 相关 Cards 组件测试

命令：

```bash
npm run test -- src/__tests__/codesets/ua-cards-files-panel.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx
```

结果：通过。`3` 个测试文件、`10` 个测试全部通过。

## TypeScript 检查

命令：

```bash
npx tsc --noEmit
```

结果：失败，但剩余错误均在既有无关测试 fixture：

- `src/__tests__/codesets/ua-cards-domain-mode.test.ts` 第 70、89 行：`CardsFilterState.nodeKinds` 缺少 `portal`、`container`。
- `src/__tests__/codesets/ua-cards-mobile-controls.test.tsx` 第 70 行：`CardsFilterState.nodeKinds` 缺少 `portal`、`container`。

本任务新增测试中的 `Map<string, CardsSelection>` 推断错误已修复，重跑后不再出现在 `tsc` 输出中。

## 结论

本任务相关 Vitest 已通过；全量 TypeScript 检查受既有无关测试类型债阻塞，已记录为剩余风险。
