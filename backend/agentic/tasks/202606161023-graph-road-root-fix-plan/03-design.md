# 最终执行方案

## 核心决策

彻底修复的核心不是“把线画弯”，而是：

```text
业务符号节点 != 道路中转节点
```

符号只能作为关系路径的 source / target / endpoint gate，不得默认作为其他关系路径的 transit node。道路中转点必须是独立的虚拟 road junction / corridor node。

## 不接受的方案

以下都属于修修补补：

1. 只调线条透明度、线宽、箭头大小。
2. 只把直线换成曲线，但仍允许路径经过无关符号中心。
3. 只把 `pointsToBackbone()` 的 gate 从中心改成圆周，但仍让无关符号作为 backbone 中转点。
4. 点击时另画一套漂亮 focus 线，绕开底层 Road Network。
5. 继续维护死代码路径上的测试，给未参与生产的 `fileRouter` / `filletPolyline` 盖绿。

## 推荐架构

新增一个符号级道路路由器，暂称：

```text
symbolRoadRouter
```

它替代同文件关系里当前的 `symbolBackbone()` 中转逻辑。

### 1. 路由对象分离

定义三类点：

```text
SymbolAnchor     业务符号中心，只用于图标定位和实体语义
SymbolGate       端点符号的接入口，位于符号圆周/安全圈边缘
RoadJunction     虚拟道路节点，可作为中转点，但不对应任何业务符号
```

约束：

- source / target 可以从自己的 `SymbolGate` 接入道路。
- 非端点符号是障碍物或避让对象，不可作为中转点。
- 任何 RelationshipPath 的中间点不得等于非端点符号中心。

### 2. 路由算法

第一阶段实现文件内 obstacle-aware symbol routing：

1. 对每个符号生成一个障碍圆，半径使用当前符号徽章视觉半径加 clearance。
2. 对 source / target 生成若干候选 gate。
3. 对非端点障碍生成确定性的绕行候选点，例如 8 方向圆周外切点或固定角度 clearance points。
4. 构建虚拟道路图：
   - 节点为 source/target gate 与虚拟绕行点；
   - 边必须在当前 FileRegion 内；
   - 边不得穿过任何非端点符号障碍圆；
   - 权重为长度 + 弯折惩罚 + 近障碍惩罚。
5. 用 Dijkstra / A* 求路径。
6. 对路径做几何级平滑或圆角化。
7. 把最终 polyline 累加为 bundle RoadSegment，生成稳定 `roadSegmentId`。

这比“符号 Gabriel backbone”更根本：它允许道路受符号位置影响而绕行，但不会把符号本身变成路口。

### 3. 文件内关系替换范围

替换 `buildRooms()` 中同文件关系分支：

当前：

```go
router := symbolBackbone(symbolIDsByFile[file], symbolAnchorByID)
path := router.pathDirected(si, di)
pts = compactPolyline(routeAlongBackbone(router, path, sp, dp))
```

目标：

```go
router := newSymbolRoadRouter(region, symbolAnchorsForFile, symbolRoadOptions)
pts = router.route(e.src, e.dst, e.rel)
```

如果路由失败，兜底也不能退回“经过无关符号”的路径。兜底策略应为：

1. 若 source-target 直线不穿过非端点符号障碍，使用端点 gate 到 gate 的直连平滑线。
2. 若直线穿障碍但路由失败，返回明确诊断并使用最保守的文件中心/安全走廊绕行，而不是回到 `symbolBackbone`。

### 4. 圆角与曲线

可以吸收 Claude 的建议，但作为新 router 的几何后处理，而不是掩盖旧 bug：

- 复活或重写 `filletPolyline()` 到活跃路径；
- 圆角化发生在 `accumulatePolyWithStubDepth()` 之前；
- 输出点必须量化，保证 `segmentId` 稳定；
- 所有共享段仍通过 `bundle` RoadSegment 表达，不另画 focus line。

### 5. 死代码处理

清理或明确归档：

- `FOCUS_SOURCE` / `focus-edge-line` / `focus-edge-arrow` 若确认无生产写入，应删除。
- `FocusSubgraph.tsx` 若已下线，应删除或移动到明确 archive，不保留假入口。
- 旧 `fileRouter` 若不复用，应删除测试与实现；若复用思想，应迁移为 `symbolRoadRouter` 的真实生产代码。

### 6. RoadSegment / RelationshipPath 契约

短期保持现有 GeoJSON 契约：

- bundle feature 继续代表 RoadSegment；
- relEdge 继续代表 RelationshipPath；
- `segmentIds` 仍是点击高亮事实源。

但新增测试要求：

- `relEdge.segmentIds` 中每个 id 都能命中一个 bundle feature。
- `relEdge.geometry` 中间点不得命中非端点 symbol anchor。
- 非端点 symbol 的安全圈不得被 RelationshipPath 穿过。

中长期再按 Claude 建议立项 Map Road Artifact 持久化。

## 实施切片

### Slice 1：回归测试先行

新增可复现 fixture：

```text
F = NewHandler
S = Handler
M = GetUploadURL
```

断言：

1. `F -> S RETURNS` 的路径不能包含 M 坐标。
2. 路径不能穿过 M 的 symbol clearance circle。
3. `segmentIds` 全部能命中 bundle features。
4. 点击 F 时高亮路径仍只包含 F 的一跳关系。

### Slice 2：实现 `symbolRoadRouter`

在后端新增真实参与生产的路由器：

- 输入：FileRegion、file 内 symbol anchors、source/target id、关系类型。
- 输出：世界坐标 polyline。
- 约束：避开非端点符号安全圈；中转点只来自虚拟 junction。

### Slice 3：替换 `symbolBackbone` 同文件关系路径

只替换同文件符号关系，不先动跨文件、文件级和 package 级道路，降低爆炸半径。

### Slice 4：几何平滑与 segment 稳定

接入 fillet / smoothing，并补 segmentId 稳定性测试。

### Slice 5：清死代码

确认无生产入口后删除独立 focus line 残留和未被生产使用的旧路由器/假测试。

### Slice 6：症状级验证

在 `3000/8080` 或专门预览端口部署，做真实浏览器验证：

1. 打开截图同项目同文件。
2. 点击 `NewHandler`。
3. 断言高亮 `RETURNS` 路径不经过 `GetUploadURL`。
4. 截图对比：M 不再像中间节点。
5. 验证其他符号一跳高亮仍可用。

## 分支与流程

这是 A 级 bug fix，建议新建 worktree 分支：

```text
fix/graph-symbol-road-router
```

实施前确保 `main` 已包含 Claude 输出与本最终方案文档；实施完成后在分支部署预览给用户验收，再合并回 `main`。

## 后续终态

本 bug 修复后，另起 P 级任务推进 Claude 建议的终态：

```text
obstacle-aware corridor routing + Map Road Artifact 持久化 + ADR 0026
```

那是全局路网算法升级，不应塞进当前 bug fix 的第一闭环。
