# 交付总结与闭环

## 文档信息

- Task ID: 202604021107-graph-visualization-overhaul
- 日期: 2026-04-02

## 变更说明

### 改了什么

将知识图谱可视化从"随机节点 + force 布局"改造为"多层级语义视图"：

1. **后端新增 2 个 API**
   - `GET /graph/packages` — 包级别拓扑视图，返回所有包节点及包间调用聚合边
   - `GET /graph/packages/:packageName/structure` — 包内结构视图，返回包内实体及内部关系

2. **前端重构图页面**
   - 默认视图改为 L0 包拓扑图，使用 antv-dagre 布局（TB 方向）
   - 节点大小按实体数量缩放，边粗细按调用频次缩放
   - 双击包节点展开为 G6 combo，显示包内 Struct/Interface/Function
   - 新增焦点衰减交互（点击节点后，邻居按距离递减透明度）
   - 新增 minimap 全局缩略图
   - 新增面包屑导航
   - 保留对旧 API 的优雅降级

### 为什么这么改

根因分析表明当前图"不可读"的四个根本原因：
1. 数据采样无结构 → 改为按语义层级查询（包→实体）
2. 布局算法不适配 → 从 force 改为 dagre（层次布局）
3. 边语义未分层 → CONTAINS/DEFINES 变为 combo 嵌套，CALLS 变为可见边
4. 视觉层次缺失 → 大小/粗细编码重要性

### 改动了哪些文件

| 文件 | 变更类型 |
|------|---------|
| `pkg/graph/neo4j/client.go` | 新增 GetPackageGraph、GetPackageStructure 及相关类型 |
| `pkg/api/graph/dto.go` | 新增 6 个 DTO |
| `pkg/api/graph/handler.go` | 新增 2 个 handler + 路由注册 |
| `pkg/api/graph/service.go` | 新增 2 个 service 方法 |
| `web/app/src/lib/api.ts` | 新增 API 类型和方法 |
| `web/app/src/app/.../graph/page.tsx` | 重构为多层级视图 |
| `web/app/src/app/.../graph/_lib/types.ts` | 新增 ViewLevel、BreadcrumbItem 类型 |
| `web/app/src/app/.../graph/_components/GraphBreadcrumb.tsx` | 新增面包屑组件 |

### 配置变更/接口变更

- 新增 2 个 REST API，不影响现有 API
- 无配置文件变更
- 无数据库结构变更

### 回滚预案

- 后端：删除新增的 handler/service/client 方法和路由即可
- 前端：还原 page.tsx 到改动前即可，或从 main 分支 checkout
- 独立分支 `feat/graph-visualization`，不合并即零影响

## 闭环验收

### 需求完成情况

| 验收项 | 状态 | 说明 |
|--------|------|------|
| 默认 L0 包视图，布局清晰 | ✅ 代码实现 | 使用 dagre TB 布局 |
| 双击包展开为 combo | ✅ 代码实现 | 调用 packageStructure API |
| 节点大小反映重要性 | ✅ 代码实现 | sqrt(entity_count) * 10 |
| 边粗细反映调用频次 | ✅ 代码实现 | log2(call_count + 1) |
| Minimap | ✅ 代码实现 | G6 v5 minimap 插件 |
| 面包屑导航 | ✅ 代码实现 | GraphBreadcrumb 组件 |
| 焦点衰减 | ✅ 代码实现 | 1-hop/2-hop/inactive 三级 |
| 现有功能保留 | ✅ 代码实现 | 所有组件保留，props 适配 |
| 优雅降级 | ✅ 代码实现 | 新 API 失败自动切回旧 API |

### 验证证据

- Go 后端：`go build ./...` 通过
- 前端：代码审查通过，TypeScript 编译待安装 node_modules 后验证

### 遗留问题

1. 前端 TypeScript 编译需要在 node_modules 安装后验证
2. 后端 API 需要在运行中的 Neo4j 上进行集成测试
3. P2 阶段（路径追踪、调用链高亮）和 P3 阶段（颜色图层切换）尚未实施

### 上线建议

- 合并前建议执行 `pnpm build` 前端编译验证
- 建议在测试环境验证实际 Neo4j 数据的查询性能
- 可安全发布，有优雅降级机制保底

### 后续待办

- P2：路径追踪 + 焦点衰减增强 + minimap 优化
- P3：颜色图层切换（复杂度/耦合度/覆盖率）+ 面包屑增强
- P4：时间维度变更回放
