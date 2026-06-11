# 05 交付总结

## 文档信息

- Task ID: 202606111208-m7-map-layout-p2
- 需求标题: M7 地图级确定性布局 P2
- 日期: 2026-06-11
- 负责人: Codex

## 1. 变更摘要

本次完成 M7 P2 的 S3 前端消费与 S4 增量局部重排闭环。Graph API 现在返回 graph/layout 版本和节点顶层 layout 字段；新增 L1 communities API；V2 React Flow 在版本匹配且节点有坐标时消费预计算布局，版本缺失或落后时显示“布局生成中”并保留 ELK 降级。layout 库新增增量入口，worker 增量分析路径会把 `WriteIRIncremental` 变更节点集合传给 layout precomputer，仅重排受影响社区，未受影响社区坐标保持不变。

## 2. 实施内容

- API:
  - `GET /projects/:id/graph` 新增 `graph_version/layout_version`。
  - 节点响应新增 `layout_x/layout_y/community_id/layout_version` 顶层字段。
  - `GET /projects/:id/graph/layout/communities` 返回 L1 communities 与 community_edges。
- Neo4j:
  - 新增读取 `LayoutCommunity` 派生结构的 L1 查询。
  - 新增读取上一版 layout 的还原逻辑，供增量布局使用。
  - `IncrementalWriteStats` 新增 added/modified/removed 节点 id 集合。
- layout:
  - 新增 `ComputeIncremental`。
  - 小变更只替换受影响社区内部坐标；社区锚点冻结；包级结构剧变超过默认阈值 8 时全量重算。
- worker:
  - 增量写入后暂存 layout 变更统计。
  - job success hook 使用完成时间版本触发增量 layout；无统计或不支持增量时回到全量 layout。
- 前端:
  - V2 新增 L1 社区干线视图、L2 社区内文件聚合、L3 文件内符号显示。
  - 新增 deterministic edge 纯函数：L1 大弧、L2 曼哈顿折线、L3 固定曲率短贝塞尔。
  - 增加每视图边数上限与 `+N` 聚合提示。

## 3. 验证结果

- `GOCACHE=/tmp/go-build-cache-m7-p2 go build ./...`: 通过。
- `GOCACHE=/tmp/go-build-cache-m7-p2 go test ./...`: 通过。
- `cd web/app && npm ci --no-audit --no-fund`: 通过。
- `cd web/app && npx tsc --noEmit`: 通过。
- `cd web/app && npm run build`: 通过，有既有 lint warnings。

## 4. 闭环结论

本次任务已按 P2 目标闭环。未跑 git/docker，未碰 `pkg/artifact/pkg/lexicon` 与 legacy G6 页。完整报告已写入 `/tmp/m7-p2-report.md`。
