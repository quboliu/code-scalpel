# 方案设计：删除旧 Cards 实现

## 候选方案

### 方案 A：仅隐藏入口，保留实现文件

优点是改动小。缺点是旧实现仍留在代码库中，后续接入 Understand Anything 时容易误用或继续修补旧路径。

### 方案 B：删除入口与旧实现文件

优点是边界清楚，后续新视图不会继承旧实现的布局和交互债务。缺点是 `view=cards` 暂时不再可用。

## 最终方案

采用方案 B。

## 变更点

- `page.tsx`：
  - 移除 `cards` 目标类型。
  - 移除 `view=cards` 解析。
  - 移除 `CardsGraphPage` dynamic import。
  - 移除 `target === 'cards'` 分支。
  - 未知 `view` 默认继续进入 MapLibre 地图。
- 删除旧 Cards 目录。
- 删除 Cards 专用测试。
- 删除 feature 分支上与旧 Cards 实现直接对应的过期任务文档，保留 PRD 与 Understand Anything 源码调研文档。
- 保留 `geojsonApi.ts` 的共享错误详情能力与对应测试。

## 兼容性

- `/codesets/[id]/graph`：不变。
- `/codesets/[id]/graph?view=map`：不变，仍进入默认地图。
- `/codesets/[id]/graph?view=cards`：不再进入旧 Cards，按未知 view 处理并回落到默认地图。
- `?engine=rf` / `?engine=g6`：不变。

## 回滚方案

如果需要恢复旧 Cards，可回滚本次提交，或从 `feat/graph-cards-view` 本次提交前的提交恢复 `graph/cards/` 与 dispatcher 分支。

## 验证方案

- 运行 `npm run test -- geojson-api` 验证共享 GeoJSON 错误处理测试仍通过。
- 运行 `npm run build` 验证前端构建不再引用已删除 Cards 文件。
- 检查 `rg "CardsGraph|view=cards|graph/cards"`，确认旧入口和实现引用已移除。
