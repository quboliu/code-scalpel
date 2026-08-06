# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read cardsDetailLevel.ts | 了解现有 detail level 架构 | 确认只有 file/symbol 两档，无 fn 子开关 |
| 2 | Read CardsDetailLevelToggle.tsx | 了解 detail level toggle 组件 | 33 行纯 toggle 按钮，无 fn 逻辑 |
| 3 | Read CardsHeader.tsx | 了解 header 组件 props 接口 | 确认共享文件，需最小改动 |
| 4 | Read cardsModel.ts | 确认 symbol.kind 取值与 symbolColor 分类 | Function/Method 是 fn 类 |
| 5 | Read CardsGraphView.tsx | 定位 baseNodes useMemo + 状态管理位置 | 确认过滤点在 hidden 计算处 |
| 6 | Read locales.ts | 了解 locale 结构 | 确认 detailLevel section 需新增 fn/fnTitleOn/fnTitleOff |
| 7 | Read cardsViewTypes.ts + useCardsFilters.ts | 了解 filter state 与 detail level 关联 | 确认 detailLevel 由 useCardsFilters 计算 |
| 8 | Read ua-cards-detail-level.test.tsx | 了解现有测试结构与 fixture 格式 | 确认测试使用 @testing-library/react + vitest |
| 9 | Edit cardsDetailLevel.ts | 新增 isFunctionSymbolKind helper | 成功 |
| 10 | Edit locales.ts (zh + en) | 新增 fn/fnTitleOn/fnTitleOff 三个 locale key | 成功 |
| 11 | Edit CardsDetailLevelToggle.tsx | 新增 showFunctions/onToggleFunctions 可选 props + Fn 按钮渲染 | 成功 |
| 12 | Edit CardsHeader.tsx | 新增 showFunctionsInSymbolView/onToggleFunctionsInSymbolView 可选 props | 成功 |
| 13 | Edit CardsGraphView.tsx | 新增 useState + toggleFunctionsInSymbolView callback + baseNodes 过滤逻辑 + 传 props 给 CardsHeader | 成功 |
| 14 | Write ua-cards-fn-subtoggle.test.tsx | 新增 vitest 测试（isFunctionSymbolKind + CardsDetailLevelToggle Fn 按钮） | 待执行 |
| 15 | npm test -- ... | 运行新增测试 + 关联测试 | 待执行 |
| 16 | npm run build | 验证 TypeScript 编译通过 | 待执行 |
