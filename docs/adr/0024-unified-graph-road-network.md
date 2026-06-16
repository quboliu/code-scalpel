# ADR 0024：统一图谱路网与关系高亮事实源

状态：accepted（2026-06-16，grill-with-docs 逐分支确认）

## 背景

ADR 0023 已确认知识图谱应按真实地图心智呈现：节点是建筑，边是道路，MapLibre 负责地图底盘，路由和道路层由本项目自研。后续实现中出现了一个架构分叉风险：常显路网、符号 focus 线、文件级连线、点击态箭头和信息框路径说明可能各自生成一套几何或解释。

这个分叉会导致三个问题：

1. 点击态连线与底层路网不重合，用户看到的是两套互相矛盾的“边”。
2. 公共路只能显示总流量，无法回答某个选中节点的一跳关系到底走过哪几段路。
3. 信息框和道路高亮各自推断路径，LLM 解说可能脱离确定性图谱事实。

因此需要把“边在地图上的表达”收敛成一个统一事实源。

## 决策

1. **路网是边在地图上的唯一表达载体**  
   图谱地图上所有边都必须通过 Road Network 表达。点击 symbol、file 或 package 后，只能高亮既有道路，不能另画一套与路网脱节的 focus line、临时 overlay 连线或独立箭头线。若路径难看、折返或方向混乱，应修路网本身。

2. **RoadSegment 是最小高亮单位**  
   公共路不是不可切分的大 LineString，而是一组 RoadSegment。RoadSegment 至少在道路交叉/汇合/分叉点、关系起止接入点、LOD 接入/展开点、package/file 边界穿越点、道路等级或主导关系类型变化点切分。每段拥有稳定 `segmentId`、几何、流量、主导关系类型和道路分级。

3. **RelationshipPath 是关系归属事实源**  
   每条具体图谱关系生成一条 RelationshipPath，记录 source/target symbol、source/target file、关系类型、方向，以及经过的 `segmentIds`。点击实体时，先查该实体的一跳 RelationshipPath，再合并这些路径的 `segmentIds`，高亮对应 RoadSegment。

4. **公共路按当前路径集合局部高亮**  
   公共路常显；点击态只高亮当前一跳 RelationshipPath 实际经过的 RoadSegment。若同一段被当前路径集合多次经过，视觉强度更高；未被当前集合经过的公共路段不高亮。

5. **symbol / file / package 点击共用同一模型**  
   点击 symbol：取该符号的一跳 RelationshipPath。点击 file：聚合文件内符号的一跳 RelationshipPath。点击 package：聚合包内文件和符号的一跳 RelationshipPath，包内关系用较弱高亮表达内部结构，包外关系用较强高亮表达依赖边界。

6. **符号级与文件级道路是同一关系路径的 LOD 表达**  
   符号级道路与文件级道路不是两套关系。文件级道路是文件内符号 RelationshipPath 的聚合视图；拉远时以文件级道路承载，拉近时展开为符号级道路。点击高亮应覆盖当前可见 LOD，并在存在上下级承载关系时一并高亮。

7. **方向归属 RelationshipPath，而非共享 RoadSegment**  
   常显路网默认不画强方向箭头。点击态沿被高亮 RoadSegment 贴合显示流向。若同一段在当前高亮集合中同时承载正反方向路径，则显示双向或弱化方向，不能把共享道路段固定成一个错误单向箭头。

8. **地图路网产物绑定分析版本持久化**  
   路网作为 `Map Road Artifact` 随 codeset 分析版本生成和持久化，包含 `RoadSegment[]`、`RelationshipPath[]` 与实体索引。前端刷新、缩放、点击时复用稳定 `segmentId` 与路径归属；分析版本变化后再重新计算。

9. **关系信息框读取同一事实源**  
   信息框展示当前实体基本信息、内聚性/耦合性指标、命中的一跳 RelationshipPath 列表，以及每条路径的关系类型、source/target、经过的 file/package 与关键 RoadSegment 摘要。LLM 解说只能解释已有 RelationshipPath 与指标事实，不创造路径、不补画道路。

## 后果

- 旧的独立 `focus-edge-line` / `focus-edge-arrow` 只能作为过渡实现存在，目标架构中应被 RoadSegment 高亮和 RelationshipPath 方向样式取代。
- 后端路由产物必须保留“每条关系走过哪些段”的可追踪性；只存道路 `flow`、`domRel`、`dir` 等聚合属性不足以支持点击态和信息框。
- 前端不能在点击时临时生成关系线；它应根据实体索引请求或读取 RelationshipPath，再对既有 RoadSegment 图层做高亮。
- 公共路需要先 segmentize，再做局部高亮；若实现成整条主路一个 feature，会无法精确表达一跳路径。
- LLM 相关说明必须位于确定性事实之后，不能成为路网关系或路径归属的来源。

## 非目标

- 本 ADR 不规定具体路由算法（A*、bundling、力导向后的 corridor 规划等），只规定路由产物的数据契约和交互语义。
- 本 ADR 不规定视觉皮肤的具体颜色、线宽、动画形式；这些可在不改变 RoadSegment / RelationshipPath 契约的前提下调整。
- 本 ADR 不改变 IR 词表；关系类型仍以 ADR 0001 的 proto enum 为准。

## 相关

- ADR 0023：知识图谱地图化：世界坐标固化 + 道路路由 + deck.gl / MapLibre 演进
- ADR 0021：地图级确定性布局
- `CONTEXT.md`「图谱地图化可视化」词条：Road Network、Road Highlight、RoadSegment、RelationshipPath、Map Road Artifact、Relationship Info Panel
