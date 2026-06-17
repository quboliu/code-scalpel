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

## 3. 已知观察

- 迁移前证据：`?view=cards` 是 DOM viewport，dogfood 页面约 `9701` 个 DOM 节点。
- 迁移后证据：`?view=cards` 使用 MapLibre canvas，主画布不再依赖 DOM scroll/transform camera；真实页面 DOM 节点降至约 `269`。
- 本切片保留旧 `CardsGraphView` 文件作为短期回滚参考，但 `CardsGraphPage` 默认已接入 `CardsMapLibreView`。
