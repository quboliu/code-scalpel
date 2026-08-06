# 交付总结

## 任务目标

排查截图 `~/WorkSpace/DataVolume/pics/PixPin_2026-06-16_18-41-23.png` 中的连线现象：`NewHandler`（F）与 `Handler`（S）是关系端点，但紫色 `RETURNS` 线在 `GetUploadURL`（M）旁边折了一下，视觉上像 M 是中间节点。

## 关键发现

截图中的现象不是前端临时 focus 线画错，也不是关系端点数据错。当前前端点击符号时会读取 `relEdge.segmentIds`，再高亮已有 `bundle` RoadSegment。实际 GeoJSON 中，该关系的 `relEdge.geometry` 已经是三点折线：

```text
NewHandler -> GetUploadURL 坐标 -> Handler
```

对应两个 `segmentIds`，因此信息框显示“道路段：2”，前端也按这两个 RoadSegment 正确高亮。

## 证据

`pkg/api/upload/handler.go` 中相关符号坐标：

```text
Handler       Struct   [0.1116279, 1.1520558]
NewHandler   Function [0.1945608, 1.3824653]
GetUploadURL Method   [0.1476342, 1.3782039]
```

`RETURNS NewHandler -> Handler` 的 GeoJSON：

```text
coordinates:
  [0.1945608, 1.3824653]  NewHandler
  [0.1476342, 1.3782039]  GetUploadURL
  [0.1116279, 1.1520558]  Handler
segmentIds: 2
scope: intra
relType: RETURNS
```

## 根因

根因在后端符号级路由算法：

1. `buildRooms()` 对同文件关系调用 `symbolBackbone(symbolIDsByFile[file], symbolAnchorByID)`。
2. `symbolBackbone()` 把文件内所有符号 anchor 都作为 backbone 节点。
3. `pointsToBackbone()` 的 `gateFunc` 直接返回符号中心点。
4. `newBackbone()` 用 Gabriel graph 建边。若第三个点落在两个端点的直径圆内，端点之间的直接边会被删除。
5. 该截图中 `GetUploadURL` 落在 `NewHandler` 与 `Handler` 的 Gabriel 直径圆内，因此 `NewHandler -> Handler` 的直接边被删除。
6. `pathDirected()` 在符号 backbone 上求最短路，只能得到 `NewHandler -> GetUploadURL -> Handler`。
7. `routeAlongBackbone()` 又把 backbone 节点直接织进几何路径，所以无关的 `GetUploadURL` 符号中心成为视觉拐点。

数学验证：

```text
d2(NewHandler, GetUploadURL) + d2(Handler, GetUploadURL)
  = 0.054659682090819936
d2(NewHandler, Handler)
  = 0.059966403592659964
```

前者小于后者，说明 `GetUploadURL` 位于以 `NewHandler-Handler` 为直径的圆内，触发 Gabriel 规则删除直接边。

## 结论

这是一个路由算法设计 bug，不是关系数据 bug，也不是前端渲染 bug。符号节点被同时用作“业务实体点”和“道路骨架中转点”，造成无关系的符号看起来像路径中间节点。

彻底修复方向应是把“道路骨架节点/交叉点”与“符号业务节点”分离：符号只作为路径端点或接入点，不应默认作为其他关系路径的中转点。否则同类误读会在全局所有文件内出现，只要某个无关符号落在 Gabriel 中转路径上，就会被视觉误认为关系中间节点。
