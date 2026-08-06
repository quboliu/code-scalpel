# commands.md

**task:** `202606201057-ua-cards-domain-node-detail-lists`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|---|---|---|---|
| 1 | `readlink -f .../agentic/references/understand-anything/` | 确认 UA 参考目录软链接目标 | `/home/quboliu/WorkSpace/Test/Understand-Anything` |
| 2 | Read `understand-anything-plugin/.../NodeInfo.tsx` | 阅读 UA `DomainNodeDetails` 参考实现 | 成功，取得 domain/flow/step 三类渲染模式 |
| 3 | Read `lib/cardsDomainInfo.ts` | 分析当前数据层实现，确认 join 问题位置（127–131 行） | 成功 |
| 4 | Read `components/panels/CardsDomainInfoPanel.tsx` | 分析当前 Panel 渲染结构 | 成功 |
| 5 | Read `cards.module.css`（截取关键片段） | 确认现有 CSS 类名，找到 `.sectionTitle` 插入点 | 成功 |
| 6 | Read `lib/locales.ts`（截取 domainPanel） | 确认 locale key 已覆盖所需字段 | 成功，`entities` / `businessRules` / `crossDomainInteractions` / `steps` / `entryPoint` 均已存在 |
| 7 | Read `cardsDomainGraph.ts` | 确认 `CardsDomainFlowNode` 类型和 `flow_step` 边结构 | 成功 |
| 8 | Read `ua-cards-domain-info-panel.test.tsx` | 分析现有测试，确认需更新断言 | 成功 |
| 9 | Edit `cardsDomainInfo.ts` | 新增 `CardsDomainFlowStep` 类型 + 五字段 + `domainFlowSteps` 函数 + 更新 `domainMetadataRows` | 成功 |
| 10 | Edit `CardsDomainInfoPanel.tsx` | 新增 domain/flow 详情区块 + `DomainFlowStepList` 子组件 | 成功 |
| 11 | Edit `cards.module.css` | 追加 12 个 CSS 类 | 成功 |
| 12 | Edit `ua-cards-domain-info-panel.test.tsx` | 更新原有断言 + 新增 6 个测试用例 | 成功 |
| 13 | `npm ci --prefer-offline` | 安装 node_modules（worktree 初始状态为空） | 成功 |
| 14 | `npx vitest run src/__tests__/codesets/ua-cards-domain-info-panel.test.tsx` | 运行目标测试文件 | 11/11 通过 |
| 15 | `npx vitest run src/__tests__/codesets/ua-cards-domain-*.test.{ts,tsx} ua-cards-parity-smoke.test.tsx` | 运行关联领域测试 | 16/16 通过 |
| 16 | `npx vitest run` | 全量回归 | 426/426 通过，86 文件 |
| 17 | `npm run build` | Next.js 生产构建 | 成功，无报错 |
| 18 | `git -C <worktree> commit` | 提交变更 | 成功 |
