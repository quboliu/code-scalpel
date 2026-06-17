# 04 验证记录

## 文档信息

- Task ID: 202606161422-graph-cards-view-implementation
- 需求标题: 实现 UA 风格 cards graph 视图首条可演示切片
- 日期: 2026-06-16
- 负责人: Codex

## 1. 待验证项

- 文档空白检查：已完成。
- 前端静态检查/构建：已完成。
- cards model/projection 稳定性：已完成。
- `/codesets/[id]/graph?view=cards` 真实页面冒烟：已完成。
- `view=map` 和缺省行为未破坏：已完成。

## 2. 实际验证结果

| 验证项 | 命令 / 工具 | 结果 |
| --- | --- | --- |
| 聚焦单测 | `npm run test -- cards-model` | 通过，1 个测试文件、4 个测试 |
| TypeScript | `npx tsc --noEmit --pretty false` | 通过 |
| 生产构建 | `npm run build` | 通过；输出既有 lint warning，未见 cards 相关 warning |
| 3002 前端 | `npm run dev -- --hostname 0.0.0.0 --port 3002` | 通过，服务 ready |
| cards 页面截图 | `frontend-verify shot /codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 通过，截图 `/tmp/cards-graph-view.png`，`CONSOLE_ERRORS: 0` |
| cards DOM | `frontend-verify withPage` | 通过，检测到 `93` 个 package island、`483` 个 file card、缩放百分比和回地图入口，`CONSOLE_ERRORS: 0` |
| map dispatcher | `frontend-verify withPage /graph?view=map` | 通过，无 cards DOM，MapLibre canvas 存在，`CONSOLE_ERRORS: 0` |
| wheel 缩放 | `frontend-verify withPage` + `page.mouse.wheel` | 通过，缩放从 `16%` 变为 `39%`，`CONSOLE_ERRORS: 0` |
| geometry layout | `frontend-verify withPage` DOM 几何统计 | 通过，前 200 张 File Card 有 194 个不同 left 和 194 个不同 top；不再是少量列/行网格 |
| geometry layout 截图 | `frontend-verify shot ... /tmp/cards-graph-view-geometry.png` + `view_image` | 通过，截图显示 cards 按地图坐标铺开 |
| package-first 回归测试 | `npm run test -- cards-model` | 通过，新增断言 File Card 落入所属 Package 容器，Package 容器不重叠 |
| package 容器页面量测 | `frontend-verify withPage` DOM 几何统计 | 第一次失败，package 容器仍有 `84` 组重叠；增加最终无回拉 settle 后通过，`93` 个 package、抽样 `260` 张 file card、package overlap `0`、zoom `28%→51%`、拖拽滚动变化、`CONSOLE_ERRORS: 0` |
| package 容器截图 | `frontend-verify shot ... /tmp/cards-graph-view-package-domains.png` + `view_image` | 通过，截图显示 package 容器边界、标题带和内部文件归属清楚 |
| 最终 build 后重启冒烟 | `frontend-verify withPage` | 通过，3002 重启后 `93` 个 package、`483` 个 file card、右栏不存在、zoom `28%`、`CONSOLE_ERRORS: 0` |
| GeoJSON 400 直连诊断 | `curl /api/v1/projects/{id}/graph/map/geojson` | dogfood UUID 返回 `200 OK`；非法 `%5Bxx%5D` 带 token 返回 `400 {"error":"Invalid project ID"}` |
| GeoJSON 错误单测 | `npm run test -- geojson-api cards-model` | 通过，2 个测试文件、5 个测试 |
| GeoJSON 错误页面 | `frontend-verify withPage /codesets/%5Bxx%5D/graph?view=cards` | 行为通过，错误面板显示 `Cards Graph cannot load`、`Invalid project ID` 和 UUID 提示；浏览器预期记录 400 resource console error |
| cards 正常路径复查 | `frontend-verify withPage /codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | 通过，`483` 个 file card、`93` 个 package、无错误面板，`CONSOLE_ERRORS: 0` |
| GeoJSON 错误修复后 build | `npm run build` | 通过；仍只有既有 lint warning，未见 cards/geojson 相关 warning |
| build 后 3002 冒烟 | `frontend-verify withPage` | 通过，`483` 个 file card、`93` 个 package、无错误面板，`CONSOLE_ERRORS: 0` |
| Mac 触控板小步缩放复现 | `frontend-verify withPage` + 80 次 `deltaY=-1` | 修复前复现失败，zoom `28%→28%`，说明小 delta 被吞掉 |
| Mac 触控板小步缩放修复 | `frontend-verify withPage` + 80 次 `deltaY=-1` | 通过，zoom `28%→31%`，transform 为高精度 `scale(0.308213)`，`CONSOLE_ERRORS: 0` |
| zoom/pan 回归 | `frontend-verify withPage` + 大 delta wheel + drag | 通过，大 delta zoom `28%→51%`，拖拽 scroll 变化，`483` 个 file card、`93` 个 package，`CONSOLE_ERRORS: 0` |
| Mac 触控板 build 后最终冒烟 | `npm run build` + 重启 3002 + `frontend-verify withPage` | 通过，重启后 80 次 `deltaY=-1` 仍为 `28%→31%`，高精度 transform `scale(0.308213)`，`483` 个 file card、`93` 个 package，`CONSOLE_ERRORS: 0` |

## 3. 已知观察

- 真实页面使用 dogfood codeset：`971fb8c1-fad7-4a8a-b181-33132db7f064`。
- worktree 前端运行在 `http://192.168.67.3:3002`。
- 本切片只实现 Package Island + File Card 首屏；完整 In-Card Reveal、符号卡片铺开和详细关系说明留给 Issue #47 后续切片。
- 追加反馈已验证：wheel / 触控板缩放可用，cards projection 已改为基于 GeoJSON geometry anchor，而非顺序网格。
- 最新追加反馈已验证：右侧信息栏已移除；package-first 两级投影已避免 package 容器视觉重叠，文件卡片被所属 package 容器包住。
- GeoJSON 400 追加缺陷已验证：非法 project id 不再被误报为 `not ready`，后端真实错误可见；合法 dogfood UUID 正常渲染 cards。
- Mac 触控板缩放已从两位小数 React state 改为高精度 camera；小 delta 真实页面验证已能连续累积。
- Mac 触控板缩放最终冒烟已在 build 后重启的 3002 页面上复查，确认不是 dev 热更新中的偶发现象。
