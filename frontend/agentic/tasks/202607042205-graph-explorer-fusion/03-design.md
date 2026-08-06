# 03 方案设计 — graph-explorer-fusion（A 级）

## 候选方案对比

| 方案 | 说明 | 取舍 |
| --- | --- | --- |
| A（选定）：新建 `explorer/` 子树，默认视图整体替换为三栏探索器 | GraphEntityView 的列表逻辑收编为左栏组件；G6 画布全新实现 | 结构清晰、旧代码可渐进吸收；工作量大但一次到位 |
| B：在 GraphEntityView 内嵌画布 | 改造旧组件 | 329 行硬编码组件承载不了探索器复杂度，屎山堆屎山，放弃 |
| C：基于 kg-graph 死代码复活 | 复用 488 行 GraphRenderer | 旧引擎语义（自带 expansionDepth 等）与新设计不匹配，按死代码清理原则不复活，放弃 |

## 架构（方案 A）

### 目录

```
src/app/(dashboard)/codesets/[id]/graph/explorer/
  ExplorerView.tsx            # 三栏 shell（默认视图入口，graph/page.tsx 指向它）
  components/
    ExplorerCanvas.tsx        # G6 v5 封装：初始化/数据同步/事件桥接/布局切换/minimap
    SchemaPanel.tsx           # 左栏上：类型/关系计数（schema+statistics，过滤基类 Entity），点击=图层开关
    EntityDirectory.tsx       # 左栏下：实体目录（收编 GraphEntityView 列表+分页）+ /graph/search 搜索
    InspectorPanel.tsx        # 右栏：选中节点属性/1跳关系/源码跳转/收藏(bookmarks)
    ExplorerToolbar.tsx       # 顶部：布局▾/过滤/路径/叠加▾/快照▾/导出▾/清空/fit
    FilterPanel.tsx           # 类型开关+属性条件+隐藏|置灰双模式
    PathFinderDialog.tsx      # 最短路(call-path)/全路径(all-paths)
    ConsoleDrawer.tsx         # CodeMirror Cypher + 模板下拉 + 结果表格/上图 + 本地历史 + 429 提示
    ContextMenu.tsx           # 右键：定向拓展/隐藏/共同邻居/在地图查看(任务③接)/收藏
  lib/
    explorerStore.ts          # zustand：画布图数据/选中集/过滤/置灰/叠加/undo-redo 栈/快照
    explorerApi.ts            # react-query hooks 包 api.graph 新旧端点
    g6Config.ts               # 主题：类型→颜色（与 SchemaPanel 一致）、度数→大小、布局注册
    overlays.ts               # 洞察叠加：complexity/dead-code/hotspots/circular-deps → 节点样式补丁
    cypherTemplates.ts        # 预置参数化模板（${param} 替换）
    urlState.ts               # 深链接编解码（seed/depth/rel/overlay/filter）
    snapshots.ts              # localStorage 快照 + JSON 导入导出
    graphAlgos.ts             # 画布内算法：共同邻居交集/孤立点/环检测（Tarjan）
```

### 关键决策

1. **ID 空间**：画布节点 id = element_id（贯穿六件套）；收藏时用 InspectorPanel 里的 qualified_name。
2. **状态**：单一 zustand store（探索器是强交互画布，服务端数据经 react-query 进 store 后由 store 驱动 G6）；undo/redo 记录「画布操作」（加节点/隐藏/展开），不记录布局微调。
3. **G6 数据流向单向**：store → G6 setData/updateData；G6 事件（双击/右键/框选）→ store action。禁止组件直接摸 G6 实例（经 ExplorerCanvas ref API）。
4. **冷启动**：`layout/communities` → 社区聚合节点（大小=node_count，边=community_edges）；**双击社区 → 后端配套小端点**（见下）取 top 成员上图。
5. **后端配套（S 级小任务，后端仓另立 task-id）**：`GET /graph/communities/:communityId/members?limit=&sort=degree`，返回 elementId 空间的成员节点（默认 top 60 按度数）。在成员端点上线前，探索器该交互降级为提示（不 mock）。
6. **叠加层**是纯前端映射：analysis 结果 → store.overlays → g6 样式补丁；同一节点多叠加按优先级（死代码 > 循环依赖 > 复杂度着色）。
7. **Console**：`api.graph.query`；模板=预填 Cypher + `${param}` 表单替换；历史存 localStorage（30 条）；429 → 顶部提示「查询过于频繁（限流 1 req/s）」。
8. **深链接**只编「重放指令」（seed/depth/rel/overlay/filterTypes），进页时按指令重建；与快照（完整画布状态）互补。
9. **i18n**：重写 `messages/*.json` 顶层 `graph` 块为探索器键组（en+zh），删除孤儿残留。

## 实施切片（垂直切片，每片可验证）

1. **S1 骨架+冷启动**：api.ts 六方法 + explorer 目录 + 三栏 shell + G6 画布 + 社区总览渲染 + fit/缩放/minimap。验证：页面可见社区图。
2. **S2 探索主环**：左栏目录/搜索上图、双击/右键定向拓展、Inspector、隐藏/撤销重做、补全一度边、布局切换。
3. **S3 分析环**：路径查找（双模式）、过滤面板（隐藏/置灰）、洞察叠加层。
4. **S4 生产力环**：Console+模板+历史、快照、深链接、导出 PNG/CSV、共同邻居+异常探测、快捷键。
5. **S5 收尾**：i18n 全量、空态/加载态/错误态打磨、回归（cards/map/列表功能）、frontend-verify 全路径截图。
6. **S-BE 配套**（后端仓）：社区成员端点（S 级独立 task-id）。

## 兼容性 / 回滚

- `graph/page.tsx` 默认分支指向 ExplorerView；GraphEntityView 文件保留至 S2 列表收编完成后删除（零功能损失原则）。
- 回滚 = revert 前端 commits；后端配套端点独立回滚。

## 验证方案

- 每切片：`npx tsc --noEmit` + vitest（store/urlState/graphAlgos/templates 纯逻辑单测）+ 部署 :3000 后 frontend-verify 走真实用户路径截图 + console error 门禁。
- 数据正确性：画布上的边数/邻居数与后端 curl 结果抽样比对（跨层对账）。
