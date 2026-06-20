# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 1 | `ls` worktree 根目录 | 确认 worktree 存在 | 目录存在，文件完整 |
| 2 | `ls web/app/src/...` | 探索 cards 组件目录结构 | 找到所有相关文件 |
| 3 | Read `cardsUaGraphTypes.ts` | 确认 `tags`/`languageNotes` 已在类型层定义 | 两字段已存在，无需改动 |
| 4 | Read `cardsUaGraphGuards.ts` | 确认 guard 已校验两字段 | 无需改动 |
| 5 | Read `cardsUaCodeAdapter.ts` | 分析 `symbolFeature` 当前缺失透传 | 确认缺失 |
| 6 | Read `cardsModel.ts` | 分析 `CardsSymbol` 与 `parseGeoJSON` | 确认缺失 |
| 7 | Read `CardsSelectionInfoPanel.tsx` | 分析当前面板 symbol 分支 | 确认无 languageNotes/tags 渲染 |
| 8 | Read `CardsKnowledgeInfoPanel.tsx` | 参考已有 tags chip 样式方案 | `.knowledgeTagList` 可复用 |
| 9 | Read `cards.module.css`（部分）| 查找已有 CSS 类 | 找到 `.knowledgeTagList` / `.sectionTitle` |
| 10 | Read `locales.ts` | 确认 `panel.languageNotes/tags` 缺失 | 确认需要新增 |
| 11 | Read `ua-cards-code-native-adapter.test.ts` | 了解现有 fixture 结构 | 分析 `codeNode` helper |
| 12 | Read `ua-cards-selection-info-panel.test.tsx` | 了解现有 fixture | 分析 `createModel` + 现有用例 |
| 13 | `cd web/app && npm install` | 安装 node_modules（worktree 首次） | exit 0（background） |
| 14 | Edit `cardsUaCodeAdapter.ts` | 在 `symbolFeature` 末尾透传 `tags`/`languageNotes` | 成功 |
| 15 | Edit `cardsModel.ts` | 新增 `CardsSymbol.tags?/languageNotes?`；`parseGeoJSON` 读取；新增 2 helper | 成功 |
| 16 | Edit `locales.ts` | `panel` 区块（zh+en）新增两个 key | 成功 |
| 17 | Edit `CardsSelectionInfoPanel.tsx` | 新增 `LanguageNotesSection`/`SymbolTagRow`；symbol 分支条件渲染 | 成功 |
| 18 | Edit `cards.module.css` | 新增 6 个样式类 | 成功 |
| 19 | Edit `ua-cards-code-native-adapter.test.ts` | 新增 2 个 test case | 成功 |
| 20 | Edit `ua-cards-selection-info-panel.test.tsx` | 新增 2 个 test case | 成功 |
| 21 | `npm test -- ua-cards-code-native-adapter ua-cards-selection-info-panel` | 运行目标测试 | 12/12 passed ✅ |
| 22 | `npm run build` | TypeScript/Next.js 构建 | 通过，无新增 error ✅ |
| 23 | `git add` + `git commit` | 提交切片 α | 待执行 |
