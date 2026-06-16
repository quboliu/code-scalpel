# 05 交付总结

本任务已在 `feat/graph-cards-view` 分支完成首条可演示切片：`/codesets/[id]/graph?view=cards` 进入 UA 风格 cards graph 视图；默认 `view=map` 和隐藏 `engine=rf/g6` 逃生口保持不变。cards 视图复用 MapLibre GeoJSON 事实源，前端新增 `cardsModel`、`cardsProjection` 和 `CardsGraphView`，把 Package Island、File Card、符号数量、LOC、主导关系、岛数量和 spread 指标投影成稳定 UI；缺包归属文件进入 `Loose Files`，不伪造成 `unknown package`。

追加反馈也已闭环：cards viewport 现在支持鼠标滚轮和触控板缩放，并以指针位置为锚保持视口稳定；右侧信息栏已临时移除，主画布占满横向空间；cards projection 已从“全局散点 + 弱 package bbox”升级为 package-first 两级投影，先用 package anchor 排布无重叠 package 容器，再在每个容器内部按文件重要度从中心向外做确定性散点布局。Package Island 视觉已改为明确容器，使用 2px 彩色边框、顶部标题带和低透明底色，避免全图像无序文件卡片堆放。

验证已闭环：`npm run test -- cards-model` 通过，1 个测试文件、4 个测试；`npx tsc --noEmit --pretty false` 通过；`npm run build` 通过；真实 3002 页面用 `frontend-verify` 验证 `?view=cards` 非空、右侧栏不存在、viewport 宽 `1484px`、wheel 缩放从 `28%` 到 `51%`、拖拽平移生效、`93` 个 package 容器全量重叠数为 `0`、抽样 `260` 张 file card 有 `251` 个不同 left 和 `252` 个不同 top、console error 为 0。最终 build 后重启 3002 再冒烟通过，页面有 `93` 个 package、`483` 个 file card、无右栏、zoom `28%`。截图 `/tmp/cards-graph-view-package-domains.png` 已人工检查，package 域可见。当前 3002 前端保留运行，便于人工验收。

GeoJSON 400 追加缺陷也已修复：后端对非法 project id 返回 `400 {"error":"Invalid project ID"}`，前端原先丢掉响应体并统一显示 `Cards Graph is not ready`；现在 `fetchMapGeoJSON` 会读取错误体并抛出 `MapGeoJSONRequestError`，cards 错误面板会显示 `Cards Graph cannot load`、`Invalid project ID` 和 UUID 提示。验证：dogfood UUID 直连 GeoJSON 返回 `200 OK`；非法 `%5Bxx%5D` 带 token 返回 `400 Invalid project ID`；`npm run test -- geojson-api cards-model` 通过，`npx tsc --noEmit --pretty false` 通过；`npm run build` 通过；真实 3002 合法 UUID cards 页面仍为 `483` 个 file card、`93` 个 package、`CONSOLE_ERRORS: 0`。3002 已重新拉起供人工验收。
