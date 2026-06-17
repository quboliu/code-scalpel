# 05 交付总结

本任务已完成第一阶段迁移：`/codesets/[id]/graph?view=cards` 的主画布从 DOM scroll viewport + CSS transform 迁移到 MapLibre renderer。`CardsGraphPage` 仍复用 MapLibre GeoJSON 事实源、`cardsModel` 和 `cardsProjection`；新增 `cardsMapLibre` adapter 将 Package Island 与 File Card 投影成 MapLibre FeatureCollection，并新增 `CardsMapLibreView` 负责 MapLibre map 初始化、source/layer、toolbar camera、搜索 dimming、file 点击选中和 zoom 百分比。旧 DOM `CardsGraphView` 暂时保留作为回滚参考，但不再是 `view=cards` 的默认主 renderer。

迁移后的关键收益是把 camera、wheel/touch、drag、渲染循环和 hit-test 交给 MapLibre 深 Module，而不是继续在 Cards DOM 里自研地图交互。真实 3002 页面验证显示：Cards 页面现在有 `1` 个 MapLibre canvas，旧 DOM file card 为 `0`，旧 package DOM 为 `0`，MapLibre source 中有 `93` 个 package 和 `483` 个 file feature；DOM 节点约 `269`，而迁移前约 `9701`。Mac 触控板式小 delta 缩放从 `100%` 到 `149%`，大 delta 到 `224%`，点击真实 file `client.go` 后出现选中浮层，`CONSOLE_ERRORS: 0`。`view=map` 回归验证通过，仍为原 MapLibre 地图，不受 Cards renderer 影响。

验证已闭环：`npm run test -- geojson-api cards-model` 通过，2 个测试文件、6 个测试；`npx tsc --noEmit --pretty false` 通过；`npm run build` 通过，只有仓库既有 lint warning，新 Cards 文件无新增 warning；3002 已重启并保持运行，验收 URL 为 `http://192.168.67.3:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
