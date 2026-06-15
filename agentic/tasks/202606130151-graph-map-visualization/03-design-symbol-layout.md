# 设计：文件内符号重排——容器聚合 + treemap 铺满 + 大小∝LOC（语言无关）

- 任务：202606130151-graph-map-visualization
- 级别：A（后端读取 + 布局 + 前端渲染，多文件）

## 目标 / 非目标

目标：把文件色块内"等大方块拼成的丑矩阵"换成——
1. **容器聚合**：方法归到它的类/结构体/接口（语言无关，用统一 IR 的 `DEFINES`/`CONTAINS` 边，非 Go 专属字符串解析）；无容器的符号（自由函数、常量、变量、Rust 全部方法）按 **Kind** 分组。
2. **treemap 铺满**：squarified treemap 空间填充 → 元素均匀铺满整块、不挤一侧、无大片空白。
3. **大小∝LOC**：每个符号面积按代码行数，大函数/方法一眼变大（复杂度信号）；最小尺寸兜底防缩没。
4. **四通道区分元素**：位置（分区）+ 颜色（kind 配色）+ 图标字形 + 两行标签。

非目标（本切片不做，后续）：热度上色、深景签名、圈复杂度、Rust impl→method 边补齐（数据所限优雅降级）。

## 现状（有据）

- 房间 = 全部符号（Method2283/Function1629/Struct1133/Const674/Var410/Interface82/…，真实 dogfood）。
- `map_layout.go::layeredLayout` 本意按调用分层，多数文件无密集内调 → 退化**均匀网格**（等大 + 挤一侧 + 留白）。
- 大小**未**∝LOC（service.go 房间 loc 1..80 面积全等）。
- 容器数据：统一 IR 有 `(类/结构体/接口)-[:DEFINES|CONTAINS]->(成员)` 边。实测覆盖：Go/Java/Python/TS/C++/C 可用，**Rust 无（0）→ 降级按 Kind**。Java 采样 `SpringProperties→[setFlag,getProperty…]` 语义正确。

## 方案

### 后端
1. `neo4j.ReadProjectMembership(pid) map[string]string`：`(c)-[:DEFINES|CONTAINS]->(m)` 且 c ∈ {Struct,Class,Interface,Enum}、m 有 file → member_id→container_id（确定性，多容器取字典序最小）。
2. `computeMapGeoJSON` 加第 4 个并行读，传入 `buildMapGeoJSON`→`buildRooms`。
3. 新 `map_symbol_layout.go::arrangeSymbols(syms, container, box)`：
   - 分组：成员→"C:容器"（容器须同文件且有≥1 成员）；其余按 kind → "G:func"/"G:type"/"G:const"/"G:var"。
   - L1 squarified treemap：组 → box 内矩形（权重=组内符号 LOC 和，floored）。
   - L2：容器组——组矩形=容器"楼"frame，留标题条 + 内缩，成员 treemap 填入；kind 组——符号 treemap 填入。
   - 返回 leafRects（方法/函数/常量/变量/独立类型）+ containerRects（有成员的类/结构体 frame）。
4. `buildRooms`：leaf 出 `kind:room`（rect 来自 leafRects）；容器出 `kind:container`（frame + memberCount）；room 面积∝LOC。routing/roomRectByID 用 leaf + container 中心（边可指向类型）。

### 前端
- 新增 `container-fill/outline/label` 图层（画在 room 之下 → 方法卡片叠在容器楼上），容器楼标题=类名、type 色描边。
- room 卡片保留两行标签 + kind 描边色；加 **kind 图标字形**（ƒ/m/▢/◇/c）。
- 点击：container 也可点（focus 该类型）；room 点击不变。**点击连线保留**。

### 兼容/回滚
纯读时派生，不动 worker/schema；回滚=还原 buildRooms 调 layeredLayout。Rust/无容器文件自动走 kind 分组。

## 验证
- 单测 `arrangeSymbols`：全放置、不越界、组内不重叠、铺满（覆盖率高）、容器含其成员、面积随 LOC 单调。
- geojson：container 要素 > 0、成员落容器 frame 内、room 面积有差异。
- 多语言：Go/Java/Python/TS/C++ 见容器聚合；Rust 见 kind 分组（不报错）。
- puppeteer 截图：文件内铺满均匀、类楼带名、方法在内、不挤一侧。console error 0。
