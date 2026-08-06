# 交付总结

本任务完成 ADR 0024 的最小垂直切片：点击符号、文件或包时，不再生成独立 focus 连线，而是复用后端产出的 RoadSegment 路网进行高亮。

后端在 `bundle` feature 上公开 `segmentId` / `roadSegmentId`，在 `relEdge` feature 上公开 `pathId` / `segmentIds`；文件内 router 同时把符号中心到信道的 access stub 纳入 RoadSegment，保证高缩放点击符号时路从徽章中心亮起。前端改为根据一跳关系收集 `segmentIds`，设置 `road-bundle-highlight*` 图层过滤器；信息框继续显示符号信息、源码片段、关系说明，并新增每条关系路径的道路段数量。

已完成验证：`go test ./pkg/api/graph`、`npx tsc --noEmit --pretty false`、Docker 构建部署、服务健康检查、live API RoadSegment 对账、Puppeteer 真实页面点击验证。最终前端症状级证据显示旧 `focus-edge-line` 为 0，新 `road-bundle-highlight` 有渲染，信息框进入 `symbol` 态并显示道路段，Console errors 为 0。任务闭环。
