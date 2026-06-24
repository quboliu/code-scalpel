# 03 方案设计

## 文档信息

- Task ID: 202606240550-remove-graph-engine-escape-hatches
- 需求标题: 删除 graph `_legacy` / `_v2` 逃生口
- 日期: 2026-06-24
- 负责人: Codex

## 1. 最终方案

采用“搬迁正式基础 Module + 删除旧页面目录”的方案：

1. 新建 `web/app/src/lib/kg-graph/`。
2. 将 `_legacy/lib/types.ts`、`worldLayout.ts`、`lodPolicy.ts`、`zoomLevels.ts` 移入该目录。
3. 更新 `components/kg-graph` 与相关测试 import。
4. 删除 `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/` 和 `_v2/`。
5. 简化 `graph/page.tsx`：只解析 `view=cards`，其余情况进入 MapLibre map；删除 `engine=rf/g6` 分支和 dynamic import。
6. 更新现役文档中旧 engine 描述。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只删 dispatcher 分支，保留 `_legacy` / `_v2` 目录 | 风险低 | 旧代码仍留在仓库，R2 没闭环 | 否 |
| B | 直接删除 `_legacy` / `_v2` | 删除彻底 | 会破坏 `components/kg-graph` 和测试 | 否 |
| C | 搬迁仍有价值的 KG graph 基础 Module，再删除旧页面目录 | 删除彻底且保留正式消费者 | 变更稍多，需要测试 import 同步 | 是 |
| D | 保留 `engine` 但改为 404/提示页 | 用户更明确 | 仍保留旧 interface，不符合 R2 收口目标 | 否 |

## 3. 变更清单

| 类型 | 文件/目录 | 变更 |
| --- | --- | --- |
| 新增/移动 | `web/app/src/lib/kg-graph/types.ts` | 承接 KGNode/KGEdge/样式与 graph state 类型 |
| 新增/移动 | `web/app/src/lib/kg-graph/worldLayout.ts` | 承接确定性世界坐标函数 |
| 新增/移动 | `web/app/src/lib/kg-graph/lodPolicy.ts` | 承接 LOD 与 viewport culling |
| 新增/移动 | `web/app/src/lib/kg-graph/zoomLevels.ts` | 承接 zoom level 类型与元数据 |
| 修改 | `web/app/src/components/kg-graph/GraphRenderer.tsx` | import 改到 `@/lib/kg-graph/*` |
| 修改 | `web/app/src/components/kg-graph/useGraphState.ts` | import 改到 `@/lib/kg-graph/*` |
| 修改 | `web/app/src/__tests__/lib/*.test.ts` | import 改到 `@/lib/kg-graph/*` |
| 修改 | `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 删除 `engine=rf/g6` 支持，只保留 `view=map|cards` |
| 删除 | `web/app/src/app/(dashboard)/codesets/[id]/graph/_legacy/` | 删除旧 G6 页面实现 |
| 删除 | `web/app/src/app/(dashboard)/codesets/[id]/graph/_v2/` | 删除旧 React Flow 页面实现 |
| 修改 | 现役文档 | 移除旧 engine 可访问说明 |

## 4. Interface 与兼容性

新的 graph route interface：

- `/codesets/[id]/graph`：默认 MapLibre map。
- `/codesets/[id]/graph?view=map`：MapLibre map。
- `/codesets/[id]/graph?view=cards`：Cards Graph View Variant。
- `/codesets/[id]/graph?engine=g6`：不再特殊处理，等同默认 MapLibre map。
- `/codesets/[id]/graph?engine=rf`：不再特殊处理，等同默认 MapLibre map。

不新增 404 分支，理由是 graph route 本身仍存在；旧 query 只是无效参数，忽略后回到默认正式视图最稳。

## 5. 测试与验证方案

| 验证 | 命令/方式 |
| --- | --- |
| 旧目录删除 | `find .../_legacy .../_v2 -type f` |
| 活引用检查 | `rg "_legacy|_v2|engine=g6|engine=rf" web/app/src docs ...` |
| KG graph 单测 | `npm run test -- --run src/__tests__/lib/graph-types.test.ts src/__tests__/lib/world-layout.test.ts src/__tests__/lib/lod-policy.test.ts` |
| route drift | `bash scripts/check-routes-drift.sh` |
| 前端 lint | `npm run lint` |
| 前端 build | `npm run build` |
| 浏览器症状验证 | 本地 production server + puppeteer：默认 graph、`view=cards`、旧 `engine` query |

## 6. 回滚方案

- `git revert` 本提交即可恢复旧 engine 逃生口和旧目录。
- 如果只需恢复 `KGGraphRenderer` 基础 Module，可保留 `src/lib/kg-graph`，只恢复 dispatcher 与旧目录。

## 7. 结论

方案可实施。该切片加深了 graph route 的 interface：正式用户只需要理解 Graph View Variant，而旧 engine implementation 从外部 interface 中退出。
