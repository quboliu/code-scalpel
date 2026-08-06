# commands · UA Cards 结构模型输入类型扶正

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status` / `git log --oneline -3`（worktree） | 确认分支 `feat/ua-cards-structural-input-rename`、base `4a18c59e`、工作树干净 | 成功，符合预期 |
| 2 | `find … -name cardsModel.ts / cardsUaCodeAdapter.ts / geojsonApi.ts` | 定位三个关键文件 | 成功 |
| 3 | `grep -rn "buildUaCardsModel" src/` | 找全 builder 调用点（地图路 + native + 测试） | 地图路 `CardsGraphPage.tsx:105`、`cardsUaCodeAdapter.ts:56`、`ua-cards-model.test.ts` |
| 4 | `grep -n "geometry\|coordinates" cardsModel.ts` | 验证 builder 零几何引用 | 无匹配（确认只读 properties） |
| 5 | `grep -rn "MapGeoJSON" / "GeoJSON\." cards/` | 找全 cards→map 类型依赖点 | 定位 cardsModel.ts / cardsUaCodeAdapter.ts 全部引用 |
| 6 | `find … *.test.ts(x)` + `grep geometry/Point/coordinates` 测试 | 找含几何断言的测试 | 仅 model / fallback 测试含 geometry（且只构造 fixture，不断言几何）；native-adapter 测试零几何引用 |
| 7 | `test -d node_modules` | 检查依赖 | 缺失 |
| 8 | `npm ci` | 安装依赖（后台） | exit 0 |
| 9 | `grep @types/geojson GeoJsonProperties / Feature` | 确认 `GeoJsonProperties = {…} \| null`、`Feature.properties` 可空、`id?` | 确认，据此设计中性类型 properties 可空 |
| 10 | `grep -rn projectCodeGraphToGeoJSON / propertiesFeature src/` | 确认内部函数无外部引用，可安全重命名 | 仅 adapter 自身引用 |
| 11 | Edit ×3 `cardsModel.ts` | 删 MapGeoJSON import；新增中性类型；改 builder/parse/featureLabel 形参类型 | 成功 |
| 12 | Edit ×7 `cardsUaCodeAdapter.ts` | 改 import；重命名投影函数；去 dummy geometry + `type` 字面量；helper 返回类型 | 成功 |
| 13 | `grep MapGeoJSON/GeoJSON./geometry` 两文件 | 复核无残留类型引用 / dummy geometry | 仅余注释与可选 `geometry?: unknown`（符合预期） |
| 14 | `npx tsc --noEmit -p tsconfig.json` | 类型门禁 | 6 条 error 全在无关测试文件；我触碰文件 + 地图路调用点 + model/fallback/adapter 测试零错误 |
| 15 | `git stash push -- web/app/src` + base `tsc --noEmit` + `diff` + `git stash pop` | 证明 6 条为 pre-existing | diff 完全一致 → 本次改动引入 0 新类型错误 |
| 16 | `npx vitest run ua-cards` | 保形单测门禁 | 58 文件 / 261 用例全绿，零测试改动 |
| 17 | `cat next.config / tsconfig include` | 判断 next build 是否类型检查测试文件 | 无 ignoreBuildErrors；include 含测试 |
| 18 | `npm run build`（next build） | 构建门禁 | ✓ Compiled successfully + 类型检查通过 + 34 静态页，无 Type error |
| 19 | `git diff --stat / git diff` 两源文件 | 复核最终改动最小、干净 | 2 文件，+58/-30，符合设计 |
| 20 | `git add` + `git commit` | 落盘提交（refactor(cards): …，正文中文，不 push） | 成功（hash 见 git log） |
