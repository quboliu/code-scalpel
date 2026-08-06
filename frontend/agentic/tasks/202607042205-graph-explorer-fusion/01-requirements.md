# 01 需求分析 — graph-explorer-fusion（A 级）

task-id：`202607042205-graph-explorer-fusion`
分支：`feat/graph-explorer-fusion`（v1 前端 `code-scalpel`）
> 本仓库首个 agentic 任务目录；结构与后端仓 `agentic/tasks/` 同构。

## 背景

`/codesets/[id]/graph` 默认视图目前是纯列表的实体目录浏览器（无图引擎）。经调研 Nebula Graph Explorer 与 Neo4j Browser 并与用户 grill 敲定（决策全录见会话记录 + 后端任务 `202607041311-graph-explorer-api` 文档），将默认视图升级为融合两家精髓的**图探索器**。后端六件套端点（schema/statistics/search/neighbors/subgraph/all-paths）+ `/graph/query` 限流已上线（部署线 feat/studio-nodes）。

## 目标（grill 敲定范围）

1. **三栏探索器**替代默认列表视图：左栏（schema 面板 + 实体目录 + 全文搜索）/ 中央 G6 v5 画布 / 右栏（属性 + 关系 + 源码跳转 + 收藏）。现列表功能全部保留（变成左栏），无损失。
2. **画布交互骨架**：种子上图、双击/右键按方向-边类型-步数拓展、框选多选、隐藏（Dismiss）、撤销重做、补全一度边、布局切换（force/dagre/circular/radial/grid）、minimap、fit、基础快捷键。
3. **冷启动 = 社区总览**：`/graph/layout/communities` 聚合节点开局，双击社区钻进成员。
4. **路径查找**：最短路（call-path）+ 全路径（all-paths）。
5. **过滤降噪**：类型开关 + 属性条件 + 隐藏/置灰双模式。
6. **Console + 预置参数化模板**：CodeMirror Cypher 编辑器 + 结果表格/上图双视图 + 本地历史。
7. **洞察叠加层**：复杂度着色 / 死代码标记 / 调用热点大小 / 循环依赖高亮（analysis 端点现成）。
8. **画布快照**：localStorage + JSON 导入导出。
9. **URL 深链接**：种子/深度/过滤/叠加编进 query 参数。
10. **共同邻居 + 异常探测**（孤立点/环路，画布内前端计算）。
11. 样式映射：类型→颜色、度数→大小；导出 PNG/CSV。
12. **i18n**：接入全局 next-intl（messages/{en,zh}.json），替换遗留孤儿 `graph` key 块。

## 非目标

- Cards / Map 两个 tab 不动（三视图并存是有意设计；Map 重做是任务 ③）。
- 不做多画布 tabs、GRASS 样式表导出、3D、引导教程（二期）。
- 后端仅允许小型配套端点（社区成员分页），其余缺口落盘 `docs/backend-requests`。

## 用户故事

- 打开 graph 页即见社区总览图，双击 tsdb 社区看到内部核心成员，双击函数节点沿 CALLS 拓展上下游。
- 搜索 `chunkenc` 上图当种子，右键选「只看 CALLS 出边，拓展 2 步」。
- 选 A、B 查全部调用路径；开「复杂度叠加」一眼看到红色重灾区；把第三方包置灰只看业务代码。
- 摆好的调查现场存快照/导出 JSON 发同事；复制 URL 贴进 PR 直接还原视图。
- 会 Cypher 的同事打开 Console 抽屉跑模板「查 ${函数} 的 3 层调用链」，结果一键上图。

## 输入输出 / 影响范围

- 新增 `src/app/(dashboard)/codesets/[id]/graph/explorer/**`（视图与逻辑）；改 `graph/page.tsx` 默认分发；扩 `src/lib/api.ts` 的 `api.graph.*` 六方法；`messages/{en,zh}.json` 增 explorer 键组。
- 不改 cards/map 子树；不改后端既有端点。

## 约束与风险

- 探索器一律用 **element_id**（后端 05-delivery 对接要点）；statistics 的 nodes_by_type 需前端过滤基类 `Entity`。
- demo 图边密度低（2877 边/9006 节点），交互设计不能假设处处有边。
- `/graph/query` 限流 1rps/burst3，Console 需做 429 友好提示。
- G6 v5 API 与仓内 g6 死代码（GraphRenderer.tsx 是 v5 先例）风格对齐但不复用死代码。

## 验收标准

1. `npx tsc --noEmit` + `npm run test` 通过。
2. 部署 :3000 容器后 frontend-verify 症状级验证：页面加载 console error=0；社区总览可见；双击展开、搜索上图、路径查找、过滤置灰、叠加层、快照、Console 各走一遍用户路径截图留证。
3. 现列表浏览器功能在左栏可用（类型分面 + 搜索 + 分页 + 关系跳转）。
4. Cards / Map tab 行为不变（回归）。
