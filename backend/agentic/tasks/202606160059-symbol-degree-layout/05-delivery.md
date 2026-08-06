# 交付总结

## 变更摘要

本次已将文件色块内符号布局升级为“连接度中心优先 + 中心向外均匀扩散”的统一算法。

核心变化：

- 所有可见符号都进入同一套布局，包括有成员的容器符号。
- 连接数 degree 来自当前统一关系路网使用的 `RelEdge`，入边和出边都计入。
- 同一文件内按 degree 降序决定 layoutRank，degree 越高越靠近中心。
- rank 0 放在文件色块中心，后续 rank 通过多候选最大间距策略从中心向外铺开。
- 种子矩形以符号锚点为中心，避免边界 clamp 导致显示点漂移。
- GeoJSON symbol feature 新增 `degree` 与 `layoutRank`。
- 前端 MapLibre symbol 碰撞排序改为 degree 优先，layoutRank 作为次级稳定排序。

## 修改文件

- `pkg/api/graph/map_symbol_layout.go`
- `pkg/api/graph/map_geojson.go`
- `pkg/api/graph/map_geojson_test.go`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/style.ts`
- `agentic/tasks/202606160059-symbol-degree-layout/*`

## 验收结果

已完成并通过：

- 后端单元测试。
- 前端 lint。
- 前端生产 build。
- Docker 部署。
- API GeoJSON 契约验证。
- 真实前端浏览器冒烟。

## 闭环结论

本需求已闭环。当前线上地图已经使用新的 symbol 布局算法：文件内连接数更高的符号优先占据中心，低连接符号从中心向四周扩散，并且容器符号与普通符号采用同一套布局规则。

