# 03 方案设计

## 候选方案

### 方案 A：继续 treemap，只把函数组放中心

优点是改动小，LOC 面积和非重叠特性保留较好。缺点是仍然像块状分区，中心外扩观感不足，也难以处理不规则 file province。

### 方案 B：力导向或 Poisson disk 松弛

优点是均匀性好，可以自然避免碰撞。缺点是实现和验证成本高，确定性和性能需要额外约束，且对当前读时 GeoJSON 派生链路风险偏大。

### 方案 C：确定性黄金角径向布局 + polygon 射线裁剪

优点是实现局部、确定性强、性能为每文件 O(n log n) 加少量几何计算；视觉上从中心向外铺开，不是整齐网格。通过从文件中心向各角度发射射线，点放在中心到首个边界交点之间，可保证中心在 polygon 内时 symbol 点落在文件色块内。没有 province 或 province 不可用时回退到矩形边界。

缺点是仅保证 symbol 中心点在 polygon 内，不保证 seed rect 四角都在复杂 polygon 内；关系路由的网格观感可能变化。

## 最终方案

采用方案 C。

## 算法说明

1. 保留现有容器识别和分组：
   - 有成员的容器不作为 leaf。
   - 方法/成员归入 `C:<containerID>`。
   - 自由符号按 kind 归组。
2. 对 leaf symbol 建立稳定排序：
   - `Function` / `Method` 优先。
   - 类型其次。
   - 常量、变量再后。
   - 同优先级内 LOC 大者更靠中心。
   - 再按 start line、name、id 打破平局。
3. 计算中心：
   - 有 province 时，优先使用最大外环面积质心。
   - 若质心不在 province 内，回退到 province bbox 中心，再回退到文件矩形中心。
4. 生成点位：
   - 第一个 leaf 放在中心。
   - 后续 leaf 使用黄金角螺旋，半径按 `sqrt(rank/(n-1))` 递增。
   - 对每个角度计算从中心到 polygon 或 rectangle 边界的距离，点位取该距离的某个比例，留出边缘安全边距。
   - 角度加一个由 leaf id 集合派生的稳定 phase，避免所有文件呈同一方向纹理。
5. 生成 seed rect：
   - 以点位为中心。
   - 面积仍按 LOC 加权。
   - 矩形保持近似正方形，并裁剪到文件矩形内。
6. `buildRooms` 改为把当前文件 province 传入 symbol 布局；没有 province 时走矩形 fallback。

## 实施切片

1. 新增 `arrangeSymbolsInProvince(...)`，保留旧 `arrangeSymbols(...)` 作为 wrapper，降低测试和调用风险。
2. 将 `buildRooms` 调用切到 `arrangeSymbolsInProvince(syms, membership, box, fileProvinces[file])`。
3. 增加 helper：
   - symbol 排序优先级。
   - province centroid / point-in-polygon。
   - ray 到 polygon / rect 边界距离。
   - LOC seed rect 尺寸计算。
4. 更新 focused tests：
   - `TestArrangeSymbols` 改断言中心优先、LOC 面积、确定性、分组不变。
   - 新增 province 测试，断言 symbol 中心在不规则 province 内。

## 兼容性

- GeoJSON schema 不变。
- 前端无需改动。
- `arrangeSymbols` 仍可被旧测试或未来代码调用。

## 回滚方案

回滚 `pkg/api/graph/map_symbol_layout.go` 和 `buildRooms` 调用点，即可恢复嵌套 treemap 布局。

## 验证方案

- `go test ./pkg/api/graph -run 'TestArrangeSymbols|TestBuildRooms|TestComputeSymbolTerritories'`
- `go test ./pkg/api/graph`
- 视时间运行更大范围 `go test ./...`。
