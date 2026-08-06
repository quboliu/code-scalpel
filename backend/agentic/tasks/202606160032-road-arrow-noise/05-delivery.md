# 交付总结

本次修复的是点击态路网高亮的方向箭头噪声。用户截图中不是 RoadSegment 数据错误，而是视觉表达过重：`road-bundle-highlight-arrow` 使用大号实心三角 `▶`，间距较密且允许重叠，叠加宽淡黄 casing 后，局部道路看起来像粗大的箭头带。

已将高亮箭头改为轻量 `→`，字号从 `16 -> 28` 降为 `10 -> 15`，间距从 `120` 增加到 `360`，关闭 `text-allow-overlap`，并降低 halo 和透明度。遗留 `focus-edge-arrow` 也同步弱化，避免未来误用时再次出现大三角。

关于线条粗细：这是当前路网语义的一部分。`stub=true` 的符号接入段恒细，用来表示从节点接入主路；非 stub 的信道段按 `flow -> widthTier` 加粗，表示有多少条关系路径复用同一段道路。也就是说，粗线是共享度高的公共路，细线是接入段或低复用支路。

验证已完成：`npx tsc --noEmit --pretty false` 通过；frontend 已重新构建并部署；真实页面点击验证通过，`road-bundle-highlight` 仍有渲染，箭头样式为 `→`、间距 `360`、禁止重叠，Console errors 为 0。任务闭环。
