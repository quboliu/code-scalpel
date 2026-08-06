# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|------|-----------|----------|----------|
| 1 | Read `cardsModel.ts` line 1-100 | 读取类型定义与顶部结构 | 成功 |
| 2 | `find ... -name "*.test.ts"` | 定位 ua-cards 相关测试文件 | 找到 20+ 个测试文件 |
| 3 | Read `cardsModel.ts` line 200-260 | 读取常量定义与 buildUaCardsModel 入口 | 成功，定位 SYMBOL_RENDER_LIMIT(222) 和调用点(268) |
| 4 | Read `ua-cards-model.test.ts` line 1-100 | 读取测试结构和 feature 辅助函数 | 成功 |
| 5 | Read `cardsModel.ts` line 650-700 | 读取 chooseRenderedSymbols 实现 | 成功，确认 line 674-677 全局 top-1400 实现 |
| 6 | Read `cardsDetailLevel.ts` | 读取 expandedFileIdsForCardsDetailLevel，确认 renderedSymbolCount>0 检查 | 成功 |
| 7 | Read `cardsModel.ts` line 350-412 | 读取 detailByPackage 构建与 stats 统计 | 成功 |
| 8 | Read `cardsModel.ts` line 850-940 | 读取 buildPackageDetailSlice 实现 | 成功 |
| 9 | Read `cardsModel.ts` line 470-615 | 读取 parseStructuralInput 实现，确认 file.symbols[] 挂载路径 | 成功 |
| 10 | `grep -rn SYMBOL_RENDER_LIMIT` | 确认常量只在两处使用（定义+调用） | 成功 |
| 11 | `wc -l cardsModel.ts` | 确认文件总行数（1696 行） | 成功 |
| 12 | Read `vitest.config.ts` | 确认测试配置和别名路径 | 成功 |
| 13 | Edit `cardsModel.ts`：删除 `SYMBOL_RENDER_LIMIT=1400`，新增 `SYMBOLS_PER_PACKAGE_RENDER_LIMIT=128` | 常量替换 | 成功 |
| 14 | Edit `cardsModel.ts` line 268：调用点改为 `parsed.packages` | 调用点修改 | 成功 |
| 15 | Edit `cardsModel.ts` line 674-677：替换 `chooseRenderedSymbols` 实现 | 核心逻辑重构 | 成功 |
| 16 | Edit `ua-cards-model.test.ts`：新增 3 个测试用例 | 测试覆盖 | 成功 |
| 17 | `cd web/app && npm test -- ua-cards-model` | 运行 ua-cards-model 专项测试 | 6/6 通过 |
| 18 | `cd web/app && npm test -- ua-cards` | 运行全量 ua-cards 测试 | 280/280 通过 |
| 19 | `cd web/app && npm run build` | 构建验证 | 编译成功，类型检查通过 |
