# 方案设计

采用 `grill-with-docs` 的 ADR 标准：

1. 先读取 `CONTEXT.md` 和相关 ADR，确认术语和决策上下文。
2. 判断是否满足 ADR 条件：难以逆转、没有上下文会让后来人疑惑、存在真实 trade-off。
3. 在 `docs/adr/` 中按最高编号递增新增 ADR。
4. 同步把长期术语补入 `CONTEXT.md`，避免后续文档漂移。

最终决策：新增 ADR 0025，确认 `FileRegion` 是 graph map 文件级唯一几何事实源。`buildingRects` 只保留为 territory seed 与 fallback；`box + province` 双事实源接口、`symbolSeedRect`、`newFileRouter` 这类旧矩形主链路必须迁移或退出主路径。

本任务只落 ADR 与术语，不开始业务代码改造。后续实现应在同一 feature 分支上继续创建实现任务文档，并按 ADR 切片推进。
