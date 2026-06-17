# 05 交付总结

本任务已完成第一阶段迁移：`/codesets/[id]/graph?view=cards` 的主画布从 DOM scroll viewport + CSS transform 迁移到 MapLibre renderer。`CardsGraphPage` 仍复用 MapLibre GeoJSON 事实源、`cardsModel` 和 `cardsProjection`；新增 `cardsMapLibre` adapter 将 Package Island 与 File Card 投影成 MapLibre FeatureCollection，并新增 `CardsMapLibreView` 负责 MapLibre map 初始化、source/layer、toolbar camera、搜索 dimming、file 点击选中和 zoom 百分比。旧 DOM `CardsGraphView` 暂时保留作为回滚参考，但不再是 `view=cards` 的默认主 renderer。

迁移后的关键收益是把 camera、wheel/touch、drag、渲染循环和 hit-test 交给 MapLibre 深 Module，而不是继续在 Cards DOM 里自研地图交互。真实 3002 页面验证显示：Cards 页面现在有 `1` 个 MapLibre canvas，旧 DOM file card 为 `0`，旧 package DOM 为 `0`，MapLibre source 中有 `93` 个 package 和 `483` 个 file feature；DOM 节点约 `269`，而迁移前约 `9701`。Mac 触控板式小 delta 缩放从 `100%` 到 `149%`，大 delta 到 `224%`，点击真实 file `client.go` 后出现选中浮层，`CONSOLE_ERRORS: 0`。`view=map` 回归验证通过，仍为原 MapLibre 地图，不受 Cards renderer 影响。

验证已闭环：`npm run test -- geojson-api cards-model` 通过，2 个测试文件、6 个测试；`npx tsc --noEmit --pretty false` 通过；`npm run build` 通过，只有仓库既有 lint warning，新 Cards 文件无新增 warning；3002 已重启并保持运行，验收 URL 为 `http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。

针对用户追加的 Understand Anything 参考图要求，本轮已把默认 Cards 层级改回 package-first 的可读卡片概览：package 使用白底卡片、彩色边线/左侧色条、标题与文件数量表达；默认 `100%` 不再渲染 `483` 个 file body，终验 rendered count 为 `0`，从根上避免“文件块互相叠加且全图很乱”。放大到文件层级后，file body 再渐进出现，点击真实文件仍能选中。若后续要逐像素接近参考图的圆角、长描述和富文本卡片，应在 MapLibre 底座上继续增加自定义 canvas layer 或少量选中态 HTML overlay，而不是退回 DOM 主画布。

针对关系边遗漏，本轮已把 `cardsModel.relations` 接回 MapLibre Cards adapter：symbol relation 会聚合成 file-to-file `file-edge` feature，dogfood source 中当前有 `662` 条聚合边。为避免重新出现满屏玻璃丝，普通概览和普通文件层级不渲染基础边；点击有关系的文件后，只高亮该文件的一跳边。重启后的 3002 冒烟验证为：zoom `4.55` 时 `renderedBaseEdges=0`，点击 `tests/graphtest/facts.go` 后 `renderedSelectedEdges=2`，`CONSOLE_ERRORS: 0`。
