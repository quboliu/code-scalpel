# 交付总结：M7 地图级确定性布局

**状态：已闭环**

## 交付内容

- `pkg/graph/layout`：确定性分层布局库（字典序钉死的 Louvain + 包社区/文件 shelf-pack/符号网格三层分治；1e5 合成图基准 0.59s）
- 坐标固化管道：keyset 分页流式读 + UNWIND 批写 layout_x/y/community_id/layout_version + LayoutCommunity 社区对聚合干线；分析成功自动触发 + rebuild 端点手动触发双通道
- 前端三级语义缩放（L1 社区干线 → L2 曼哈顿折线 → L3 短贝塞尔），边几何纯函数分类定形，视图边数硬上限；版本不匹配显式降级
- 增量局部重排（变更集→受影响社区，锚点冻结，未受影响社区坐标逐字节复用，单测固化）

## 验证结论

性能预算双过（226s/824MiB vs 300s/4GB）、确定性 md5 实证、降级-重建-对齐全链路实战、前端门禁通过。详见 04-verification.md。

## 实施过程

P1/P2/rebuild 端点/视口修复共 4 个 codex 任务（gpt-5.5 xhigh），Claude 设计、live 验收与两个缺陷的根因定位（布局触发被并发限流跳过属预期设计；L1 视口未适配预计算坐标为真缺陷已修）。

## 遗留 follow-up

帧率仪器化测量（随 perf 套件）；增量重排 live 实测与阈值调参；legacy G6 页面退役评估。

M7 关闭。执行序下一站：M4 记忆与沉淀。
