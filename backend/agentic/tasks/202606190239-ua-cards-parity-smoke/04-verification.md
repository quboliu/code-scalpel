# 验证记录

## 环境准备

- 在独立 worktree `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-feat-ua-cards-parity-smoke` 工作。
- 在 `web/app` 下执行 `npm ci` 安装 Vitest 相关依赖。
- `npm ci` 成功；命令输出报告既有 npm audit 漏洞，未在本任务处理。

## 实际验证

### 目标 smoke 测试

命令：

```bash
npm test -- --run src/__tests__/codesets/ua-cards-parity-smoke.test.tsx
```

结果：通过。

- Test Files：1 passed
- Tests：1 passed

### 相关 Cards 测试子集

命令：

```bash
npm test -- --run src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx
```

结果：通过。

- Test Files：5 passed
- Tests：22 passed

## 失败与修正记录

- 首次运行目标测试失败：`vitest: not found`，原因是独立 worktree 的 `web/app` 尚未安装依赖。执行 `npm ci` 后解决。
- 第二次运行失败：`项目概览` 文案出现多处，单元素断言过窄。改为数量断言，仍验证 overview 可见。
- 第三次运行失败：语言按钮的 accessible name 是 `语言`，不是按钮内的 `English`。改为按 `aria-label` 点击，并继续通过英文 placeholder 验证切换结果。
- 第四次运行失败：PathFinder 结果区域只在点击查找后出现。补充选择目标节点与点击查找的用户步骤。
- 第五次运行失败：英文路径结果文案是 `Path Found`。调整断言为实际 locale 文案。

## 结论

本任务新增的 Cards UA parity smoke 测试已通过目标测试和相关 Cards 子集回归。未执行全量 `npm test`，因为本切片只改动单个 Cards 测试文件，已覆盖直接相关路径。

## 主线接收验证

- 接收方式: 在 `main` 上 cherry-pick worker commit `2edcd8a8`。
- 主线修正: 接收后 `npx tsc --noEmit` 暴露测试 fixture 类型问题，已将 overview node 的 visual kind 从非法 `layer` 调整为合法 `package`，并显式标注 `nodeToSelection` 的 `Map<string, CardsSelection>` 类型。
- 主线验证:
  - `npm test -- src/__tests__/codesets/ua-cards-parity-smoke.test.tsx src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx src/__tests__/codesets/ua-cards-selection-info-panel.test.tsx src/__tests__/codesets/ua-cards-detail-level.test.tsx src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx`: 通过，5 files / 22 tests。
  - `npx tsc --noEmit`: 通过。
  - `npm run lint`: 通过，仅有仓库既有 warning。
- 结论: smoke 门禁已可在主线稳定运行。
