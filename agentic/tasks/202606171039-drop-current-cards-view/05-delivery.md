# 交付总结：撤掉当前 Cards 实现

本次确认当前 Cards 实现位于 `feat/graph-cards-view` 分支，尚未进入 `origin/main`。已移除旧 `view=cards` dispatcher 分支、`graph/cards/` 旧实现目录、Cards 专用模型测试，以及 feature 分支上与该旧实现直接对应的三组过期任务文档。默认 `/codesets/[id]/graph` 与隐藏 `?engine=rf` / `?engine=g6` 入口保持不变；`?view=cards` 现在不会加载旧 Cards，而是按未知 view 回落默认地图。

验证已完成：代码级 Cards 引用扫描无命中，`npm run test -- geojson-api` 通过，`npm run build` 通过。后续应在新的任务中按 Understand Anything 源码调研结果重新接入 UI 与交互，而不是复用本次删除的 MapLibre Cards 旧实现。
