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
| 31 | `view_image ~/WorkSpace/DataVolume/pics/PixPin_2026-06-17_15-16-51.png` | 复查用户给出的 Understand Anything 参考展示效果 | 成功，确认目标是大卡片、白底、左侧彩色条、标题/统计和留白层次 |
| 32 | `sed -n ... diagnose/SKILL.md` | 读取诊断 skill，按复现、证据、修复、回归验证流程处理视觉回归 | 成功 |
| 33 | `frontend-verify density script` | 诊断 MapLibre Cards 初版默认层级是否过密 | 成功，发现默认层级渲染 `483` 个 file body，中位尺寸约 `11px × 6px`，造成文件块堆叠感 |
| 34 | `apply_patch` | 增加 package shadow、白底 package card、左侧色条、package label/count，并给 file body/label/metrics 设置 minzoom | 成功 |
| 35 | `frontend-verify UA final smoke` | 首次验证 package overview LOD | 成功，默认 `73` package、`0` file body；后续发现通用 `PACKAGE` kicker 在小卡片上形成噪声 |
| 36 | `apply_patch` | 将 package kicker 推迟到 file body LOD，默认概览不显示重复 `PACKAGE` 文本 | 成功 |
| 37 | `node <<'NODE' ... require('playwright') ... NODE` | 尝试用 Playwright 复验截图和交互 | 失败，`web/app` 未安装 `playwright`，改用项目 `frontend-verify`/`puppeteer-core` |
| 38 | `frontend-verify` 依赖解析复验 | 在 worktree 中运行 harness | 前两次失败：`scripts/node_modules/puppeteer-core` 不存在、缺少登录凭证；随后用 `NODE_PATH=web/app/node_modules` 和 shell 内部 compose 凭证修正 |
| 39 | `frontend-verify` 页面状态与 camera 调试 | 排查等待 `window.__cscardsmap.map` 超时和早截图只见一个包的问题 | 成功，根因为 `window.__cscardsmap` 本身就是 MapLibre map 实例，且早期截图未等待 rendered features；真实 camera center 正常，默认可见 package 约 `72-73` |
| 40 | `frontend-verify final no-kicker smoke` | 终态症状级验证 Cards LOD、wheel、file reveal、click selected 和 console error | 成功，默认 `73` package、`73` shadow、`0` file body、`0` package kicker；wheel `100%→113%`；zoom `4.55` 后 `75` file body；点击 `pkg/storage/s3/client.go` 选中；`CONSOLE_ERRORS: 0` |
| 41 | `view_image /tmp/cards-maplibre-ua-final-no-kicker.png` | 查看终态 screenshot | 成功，默认画面为 package-first card overview，不再显示全部文件块 |
| 42 | `npm run test -- geojson-api cards-model && npx tsc --noEmit --pretty false && npm run build` | 最终单测、类型检查、生产构建 | 成功，2 个测试文件、6 个测试通过；TypeScript 通过；build 通过，仅仓库既有 lint warning |
| 43 | `npm run dev -- --hostname 0.0.0.0 --port 3002` | 构建后重新拉起 3002 供用户验收 | 成功，3002 ready |
| 44 | `curl -fsS http://127.0.0.1:3002/login` | 检查 3002 服务可访问 | 成功，返回 HTML `10263` bytes |
| 45 | `apply_patch` | 更新本任务需求、现状、设计、验证、交付与命令文档 | 成功 |
| 46 | `git status --short --branch` / `git diff --stat` / `git diff --check` / `ss -ltnp | rg ':3002'` | 提交前检查改动范围、whitespace 和 3002 监听状态 | 成功，8 个文件改动；无 whitespace 问题；3002 正在监听 |
| 47 | `git add ... && git commit ... && git push origin feat/graph-cards-view` | 提交并推送 package overview LOD 修复 | 成功，最终提交以 `git log -1` 为准 |
| 48 | `rg -n "relation|edge|path|line" .../graph/cards` / `sed -n ... cardsModel/cardsMapLibre` | 诊断 Cards 边缺失根因 | 成功，确认 `cardsModel` 有 `relations`，但 `cardsMapLibre` 没有生成 edge feature/layer |
| 49 | `apply_patch` | 补充关系边需求、现状和设计文档 | 成功 |
| 50 | `apply_patch` | 在 `cards-model.test.ts` 增加跨文件 relation fixture 和 `file-edge` feature/layer 断言 | 成功 |
| 51 | `npm run test -- cards-model` | 跑红灯测试 | 失败，`file-edge` 数为 `0`，符合缺陷预期 |
| 52 | `apply_patch` | 实现 `file-edge` 聚合 feature、曲线 LineString、base/selected edge layer 和 selected file 一跳高亮 | 成功 |
| 53 | `npm run test -- cards-model && npx tsc --noEmit --pretty false` | 修复后聚焦单测和类型检查 | 成功，1 个测试文件、5 个测试通过；TypeScript 通过 |
| 54 | `frontend-verify` Cards edge smoke | 验证 source edge、默认隐藏、file zoom、点击一跳高亮 | 第一次脚本找不到第一条边的可见端点；修正为查找可见端点后成功，`file-edge=662`、zoom `4.55` 后点击文件高亮 `11` 条边 |
| 55 | `view_image /tmp/cards-file-edge-selected.png` | 检查初版 edge 视觉 | 发现普通文件层级显示 `438` 条基础边，仍接近玻璃丝 |
| 56 | `apply_patch` | 收紧 base edge LOD：普通基础边更深层级才显示，一跳 selected edge 保持文件层级可见 | 成功 |
| 57 | `frontend-verify` selected-only edge smoke / `view_image /tmp/cards-file-edge-selected-only.png` | 验证普通文件层级无背景边，点击后只显示一跳边 | 成功，`edgeFeatures=662`、zoom `4.55` 后 `renderedBaseEdges=0`、点击后 `renderedSelectedEdges=2`、`CONSOLE_ERRORS: 0` |
| 58 | `npm run test -- geojson-api cards-model && npx tsc --noEmit --pretty false && npm run build` | 最终单测、类型检查、生产构建 | 成功，2 个测试文件、6 个测试通过；TypeScript 通过；build 通过，仅仓库既有 lint warning |
| 59 | `npm run dev -- --hostname 0.0.0.0 --port 3002` / `curl -fsS http://127.0.0.1:3002/login` | 构建后重新拉起并检查 3002 | 成功，3002 ready，login HTML `10263` bytes |
| 60 | `frontend-verify` restart edge smoke | 重启后复验 Cards edge 行为 | 成功，`edgeFeatures=662`、`renderedFiles=75`、`renderedBaseEdges=0`、`renderedSelectedEdges=2`、`CONSOLE_ERRORS: 0` |
| 61 | `apply_patch` | 更新验证、交付、命令文档 | 成功 |
