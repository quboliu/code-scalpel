# 方案设计

## 切片

1. 新增 `FileRegion` 几何模块：从 `territories.file` + `buildingRects` 构造，提供 rings、bbox、area、visual center、contains、boundary exit、label anchor、interior samples。
2. 迁移符号布局：新增 `arrangeSymbolsInRegion`，只接收 `FileRegion`；候选点在 polygon 内按确定性中心外扩分布，degree 高者靠中心。
3. 迁移文件级路由：`buildRouteCtx` / `buildFileBackbones` 改接收 regions，文件中心使用 `FileRegion.VisualCenter`，file gate 使用 `BoundaryExit`。
4. 迁移文件内路由：用符号 anchor 构造符号级 backbone，复用 `routeAlongBackbone` 和 `accumulatePolyWithStubDepth`；删除主链路对 `newFileRouter` / `roomRectsByFile` 的依赖。
5. 补测试：偏移 fixture、所有 anchor 在 province 内、degree 距离排序、文件级 gate 不等于 rect edge、文件内路由对自由散点不退化。

## 算法

`FileRegion.VisualCenter` 使用近似 pole of inaccessibility：优先复用/推广 `ringInteriorPoint` 的“bbox 内撒点取离边界最远点”思路，确保中心在 polygon 内且离边界尽量远。多 ring 情况默认选择面积最大的外环作为布局主岛；province 缺失时回退到 `buildingRects`。

符号布局使用 deterministic sunflower / golden-angle 中心外扩：

- 排序：degree desc → kind priority → LOC desc → startLine → name → ID。
- scale 基于 `sqrt(region.Area / n)`，不是旧 `box.W/H`。
- 候选点从 `VisualCenter` 向外扩散；若落到 province 外，沿射线使用 `BoundaryExit` 回退到边界内侧。
- 低 degree 外圈可以用 best-candidate 在若干角度里选离已放点更远的位置，以改善均匀度。

路由：文件级 backbone 使用 file region centers 和 boundary gates；文件内关系使用同一 backbone 原语在符号 anchor 间走路径，schema 和前端字段保持不变。

## 回滚

本分支独立开发；若实现风险过大，可回滚到 ADR commit，重新分切片。业务数据库和公共 API schema 不在本任务中变更。
