# 现状分析

## 已确认根因

当前同文件符号关系路由路径为：

```text
buildRooms()
  -> symbolBackbone(symbolIDsByFile[file], symbolAnchorByID)
  -> pointsToBackbone()
  -> routeAlongBackbone()
  -> accumulatePolyWithStubDepth()
  -> buildBundleFeatures()
```

其中 `symbolBackbone()` 把文件内所有符号 anchor 都作为 backbone 节点，`pointsToBackbone()` 的 `gateFunc` 又直接返回符号中心。因此符号既是业务实体点，又是道路图节点。

当 `GetUploadURL` 落在 `NewHandler` 与 `Handler` 的 Gabriel 直径圆内时，Gabriel graph 会删除 `NewHandler -> Handler` 直接边，Dijkstra 只能得到：

```text
NewHandler -> GetUploadURL -> Handler
```

前端没有画错。前端读取 `relEdge.segmentIds` 后高亮已有 RoadSegment，而后端实际给出的 `relEdge.geometry` 已经包含 `GetUploadURL` 坐标。

## Claude 反馈摘要

Claude 认为问题比“线太直”更深：

1. 活跃渲染路径里没有真正的曲线/圆角。
2. `filletPolyline()` 与旧 `fileRouter` 目前基本是死代码，只被测试使用。
3. bundle RoadSegment 作为独立 2 点 LineString 输出，`line-join: round` 对它无效。
4. `pointsToBackbone()` 的 gate 是符号中心，导致路网穿过符号中心。
5. 旧 `FOCUS_SOURCE` / `focus-edge-*` / `FocusSubgraph` 存在死代码或隔离残留。
6. Claude 推荐近期先做 B 切片：复活 fillet、gate 移到徽章圆周、清死代码；终态再做 obstacle-aware corridor routing 与 Map Road Artifact。

## 对 Claude 方案的补充判断

Claude 的 B 切片能改善线条观感，但不足以彻底修复本 bug。

原因：如果 `symbolBackbone` 仍允许无关符号作为路径中转点，即使 gate 从中心移到圆周，路径仍会进入并离开无关符号的徽章边界，视觉上仍会暗示“这条关系经过 M”。所以根修必须先取消“非端点符号可作为中转节点”这个规则。
