# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n ... improve-codebase-architecture/SKILL.md` / `sed -n ... LANGUAGE.md` | 迁移开工前读取架构 skill 和术语 | 成功 |
| 2 | `git status --short --branch` / `git log --oneline -3` / `date +%Y%m%d%H%M` | 核对 feature 分支、基线提交和新任务时间戳 | 成功，任务 ID `202606170242-maplibre-cards-renderer` |
| 3 | `sed -n ... ADR 0023/0027/0024` | 读取 MapLibre 底盘、Graph View Variant 和统一路网 ADR | 成功 |
| 4 | `mkdir -p agentic/tasks/202606170242-maplibre-cards-renderer` | 建立任务目录 | 成功 |
| 5 | `find ... cards` / `find ... map/_map` / `sed -n ... CardsGraphPage/CardsGraphView/cardsModel/cardsProjection/MapLibreView/style` | 调研 Cards 和 MapLibre 当前实现 | 成功 |
| 6 | `apply_patch` | 新增本任务需求、现状、设计、验证、交付和命令文档 | 成功 |
| 7 | `apply_patch` | 新增 `cardsMapLibre` adapter、`CardsMapLibreView`，并将 `CardsGraphPage` 接到新 renderer | 成功 |
| 8 | `apply_patch` | 修正 MapLibre 初始化 effect 不应随 query/selected 重建 map，并修正 feature props 的 `kind` 覆盖问题 | 成功 |
| 9 | `apply_patch` | 在 `cards-model.test.ts` 增加 MapLibre feature adapter 单测 | 成功 |
| 10 | `npm run test -- cards-model` / `npx tsc --noEmit --pretty false` | 初次验证 adapter 与类型 | 成功，1 个测试文件、5 个测试通过；TypeScript 通过 |
| 11 | `frontend-verify withPage /graph?view=cards` | 首次真实页面验证 MapLibre Cards renderer | 部分失败；canvas 存在、旧 DOM card 为 0，但 canvas 高度 `300px` 且 wheel 未 zoom |
| 12 | `frontend-verify scrollZoom probe` | 诊断 canvas 尺寸和 scrollZoom 状态 | 成功定位：MapLibre scrollZoom enabled，但 map container sizing 不正确 |
| 13 | `apply_patch` | 将 Cards map container 改为直接 flex item，避免 MapLibre 拿到默认 300px 高度 | 成功 |
| 14 | `npm run test -- cards-model` / `npx tsc --noEmit --pretty false` | 容器修复后复查 | 成功 |
| 15 | `frontend-verify scrollZoom probe` | 复测 canvas 尺寸和大 wheel zoom | 功能通过，canvas 高度 `692px`，zoom `1.68→2.27`；发现 glyph 404 |
| 16 | `frontend-verify bad response probe` | 定位 glyph 404 | 成功，404 URL 为 `Noto Sans Bold,Noto Sans Regular/0-255.pbf` |
| 17 | `apply_patch` | Cards MapLibre 文本层改用单一 `Noto Sans Regular` font stack | 成功 |
| 18 | `frontend-verify final cards smoke` | 复测 Cards canvas、feature 数、小 delta、大 delta 和点击 | 交互通过，小 delta `100%→149%`、大 delta `→224%`；点击中心未命中 file，后续改用实际 feature 坐标 |
| 19 | `frontend-verify bad response probe` | 复查资源错误 | 成功，无坏响应，`CONSOLE_ERRORS: 0` |
| 20 | `frontend-verify click visible file` | 使用 MapLibre `queryRenderedFeatures` 找真实 file feature 并点击 | 成功，命中 `main.go`，选中浮层出现，`CONSOLE_ERRORS: 0` |
| 21 | `frontend-verify shot /tmp/cards-maplibre-renderer.png` / `view_image` | 截图和人眼检查 Cards MapLibre 画面 | 成功，画布非空；观察到 package label 拥挤 |
| 22 | `apply_patch` | 让 package label 交给 MapLibre collision，不再强制 overlap | 成功 |
| 23 | `npm run test -- geojson-api cards-model` / `npx tsc --noEmit --pretty false` | 最终单测和类型检查 | 成功，2 个测试文件、6 个测试通过；TypeScript 通过 |
| 24 | `kill <pid listening on 3002>` | 停止 3002，避免 build 与 dev 写同一 `.next` | 成功，3002 不再监听 |
| 25 | `npm run build` | 生产构建验证 | 第一次通过但有新 Cards hook warning；修复后第二次通过，只有仓库既有 warning |
| 26 | `apply_patch` | 消除 `CardsMapLibreView` 初始化 effect 的新增 hook warning | 成功 |
| 27 | `npm run dev -- --hostname 0.0.0.0 --port 3002` | build 后重新拉起 3002 供人工验收 | 成功，3002 ready |
| 28 | `frontend-verify restart final smoke` | 重启后最终验证 Cards 和 Map 两个路由 | 成功，Cards canvas `1`、旧 DOM card `0`、source `93` package/`483` file、小 delta `100%→149%`、大 delta `→224%`、点击 `client.go` 选中、`view=map` 未受影响、`CONSOLE_ERRORS: 0` |
| 29 | `git status --short --branch` / `git diff --stat` / `git diff --check` | 提交前检查改动范围和 whitespace | 成功，范围为 Cards MapLibre renderer、adapter、测试和任务文档；无 whitespace 问题 |
| 30 | `git add ... && git commit ... && git push origin feat/graph-cards-view` | 提交并推送 Cards MapLibre renderer 迁移 | 成功，最终提交以 `git log -1` 为准 |
