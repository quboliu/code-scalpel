# 04 验证记录

## 文档信息

- Task ID: 202606170242-maplibre-cards-renderer
- 需求标题: 将 Cards Graph 迁移到 MapLibre renderer
- 日期: 2026-06-17
- 负责人: Codex

## 1. 待验证项

- Cards MapLibre adapter 单测。
- TypeScript。
- 生产构建。
- 3002 `?view=cards` 真实页面冒烟。
- 3002 `?view=map` 回归冒烟。

## 2. 实际验证结果

| 验证项 | 命令 / 工具 | 结果 |
| --- | --- | --- |
| Adapter 单测 | `npm run test -- cards-model` | 通过，1 个测试文件、5 个测试 |
| 聚焦回归单测 | `npm run test -- geojson-api cards-model` | 通过，2 个测试文件、6 个测试 |
| TypeScript | `npx tsc --noEmit --pretty false` | 通过 |
| 生产构建 | `npm run build` | 通过；只有仓库既有 lint warning，新 Cards 文件无新增 warning |
| 迁移后真实页面首验 | `frontend-verify withPage /graph?view=cards` | 首次发现 canvas 高度只有 `300px` 且 wheel 不 zoom；修正 map container flex sizing 后通过大 wheel zoom |
| 资源错误复查 | `frontend-verify` + response 监听 | 定位到 `Noto Sans Bold,Noto Sans Regular` glyph 404；改为单一 `Noto Sans Regular` 后重跑无坏响应、`CONSOLE_ERRORS: 0` |
| Cards MapLibre 交互验证 | `frontend-verify withPage /graph?view=cards` | 通过，canvas `1`，旧 DOM file card `0`，旧 package DOM `0`，MapLibre source stats：`93` package、`483` file、`483` file strip、`483` file label、`483` metrics；DOM 节点约 `269`；小 delta zoom `100%→149%`，大 delta `→224%` |
| File 选中验证 | `frontend-verify` + `queryRenderedFeatures` 点击真实 file | 通过，命中 `client.go`，出现 `cards-selected-file` 浮层，`CONSOLE_ERRORS: 0` |
| Map 视图回归 | `frontend-verify withPage /graph?view=map` | 通过，`cardsGraph=false`、`cardsHost=false`、MapLibre canvas 存在、`window.__csmap` 存在 |
| 截图验证 | `frontend-verify shot /tmp/cards-maplibre-renderer.png` + `view_image` | 通过，页面非空，Cards MapLibre 图层可见；随后调整 package label collision，减少首屏文字重叠 |
| UA 参考图能力复查 | `view_image ~/WorkSpace/DataVolume/pics/PixPin_2026-06-17_15-16-51.png` | 确认目标是保留大卡片、白底、左侧彩色条、标题/统计和留白层次 |
| 默认层级密度诊断 | 真实页面 feature 密度脚本 | 初版默认层级会渲染 `483` 个 file body，中位尺寸约 `11px × 6px`，造成文件块堆叠感 |
| Package overview LOD 终验 | `frontend-verify` 自定义脚本打 3002 `?view=cards` | 通过：默认 `100%` 为 `73` 个 package、`73` 个 shadow、`0` 个 file body、`0` 个 package kicker；wheel 后 `100%→113%`；zoom `4.55` 后 `75` 个 file body 出现；点击 `pkg/storage/s3/client.go` 出现选中浮层；`CONSOLE_ERRORS: 0` |
| 关系边红灯测试 | `npm run test -- cards-model` | 首次失败，新增断言要求 `file-edge` feature 存在，当前实现返回 `0`；确认关系边确实未接入 adapter |
| 关系边 adapter 单测 | `npm run test -- cards-model` | 修复后通过，样例跨文件 relation 聚合成 `file-edge`，并验证 `sourceFileId`、`targetFileId`、`relationCount`、`selected` 和 `LineString` geometry |
| Cards 边真实冒烟 | `frontend-verify` 自定义脚本打 3002 `?view=cards` | 通过：source 中 `file-edge=662`；默认概览 `renderedEdges=0`；zoom `4.55` 后 `renderedFiles=75`、`renderedBaseEdges=0`；点击有关系的 `tests/graphtest/facts.go` 后 `renderedSelectedEdges=2`；`CONSOLE_ERRORS: 0` |
| Cards 边截图检查 | `view_image /tmp/cards-file-edge-selected-only.png` | 通过，普通背景没有满屏玻璃丝，只显示选中文件的一跳高亮边 |
| 重启后 Cards 边冒烟 | 重新拉起 3002 后 `frontend-verify` | 通过：`edgeFeatures=662`、`renderedFiles=75`、`renderedBaseEdges=0`、`renderedSelectedEdges=2`、`CONSOLE_ERRORS: 0` |
| 3002 服务检查 | `curl -fsS http://127.0.0.1:3002/login` | 通过，服务重启后可访问 |

## 3. 已知观察

- 迁移前证据：`?view=cards` 是 DOM viewport，dogfood 页面约 `9701` 个 DOM 节点。
- 迁移后证据：`?view=cards` 使用 MapLibre canvas，主画布不再依赖 DOM scroll/transform camera；真实页面 DOM 节点降至约 `269`。
- 本切片保留旧 `CardsGraphView` 文件作为短期回滚参考，但 `CardsGraphPage` 默认已接入 `CardsMapLibreView`。
- LOD 修复后，默认 Cards 不再提前显示全部 file body；file card 要放大到文件层级才出现，避免 package 域内文件块叠加导致全图混乱。
- 关系边修复后，Cards source 保留 file-level 聚合边，但默认和普通文件层级不显示基础边；点击文件后才显示该文件的一跳高亮边，避免重新引入密集玻璃丝。
- MapLibre 的 `map.loaded()` 在 dev/HMR 或 glyph 加载阶段可能不适合作为前端验证唯一等待条件；本次终验改用 source/layer 就绪并等待 `queryRenderedFeatures` 达到阈值。
