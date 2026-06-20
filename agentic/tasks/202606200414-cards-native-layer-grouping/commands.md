# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
|---|---|---|---|
| 1 | `git -C <worktree> status` | 确认 worktree 分支与状态 | `fix/cards-native-layer-grouping`，clean |
| 2 | Read `cardsModel.ts` offset=710 | 阅读 `layerIdForPackage` 现有实现 | 确认 17 行硬编码分支 |
| 3 | `grep -rn "Web App\|Shared Packages\|..." web/app/src` | 全仓搜索旧层名引用 | 找到 16 个测试文件含旧名 |
| 4 | Read `ua-cards-model.test.ts` | 阅读需更新的测试断言 | 确认 2 处层名断言（Shared Packages / Web App） |
| 5 | Read `ua-cards-tour-highlight.test.tsx` | 确认 fixture 是否经过 `layerIdForPackage` | 确认使用直接设值 fixture，无需修改 |
| 6 | Read `ua-cards-domain-mode.test.ts` | 同上 | 同上 |
| 7 | Read `ua-cards-chat-context.test.ts` | 同上 | 同上 |
| 8 | `npm install` (web/app) | node_modules 不存在，安装依赖 | 成功 |
| 9 | Edit `cardsModel.ts`：替换 `layerIdForPackage` | 去硬编码，改为 parts[0] prettify | 成功 |
| 10 | Edit `ua-cards-model.test.ts`：更新 5 个字符串 | 将旧层名断言更新为新命名 | 成功 |
| 11 | `npm test -- ua-cards-model ua-cards-tour-highlight ua-cards-domain-mode ua-cards-domain-native-adapter ua-cards-chat-context` | 精准验证 5 个指定测试文件 | 15 个用例全绿 |
| 12 | `npm test -- ua-cards` | 全 ua-cards 测试套件 | 58 文件 / 259 用例全绿 |
| 13 | `npm run build` | TypeScript 编译 + 生产构建 | 成功，无新增 error |
| 14 | `git commit` | 提交修复 | commit 见 05-delivery.md |
