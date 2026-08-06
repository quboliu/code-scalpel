# 需求分析

## 背景

Cards 领域视图已经接入 ELK 布局，并支持单击选中、双击进入领域详情、返回总览。但现有筛选状态主要作用于结构视图；切换到领域模式后，顶部 `包 / 文件 / 符号`、复杂度、层级、边类别筛选没有完整作用到 domain / flow / step slice。

UA 的结构视图与领域视图共享 header 的过滤入口；虽然 UA 原生 domain view 当前主要消费 domain graph 本身，但对用户来说，同一个筛选面板在不同视图下应该有一致的收窄语义。

## 目标

- 让 Cards 领域视图响应现有筛选状态。
- 保持现有筛选 UI，不新增一套独立筛选系统。
- 让筛选映射规则清晰：
  - `包`：控制领域总览中的 domain 节点，以及详情中的 flow 节点。
  - `文件`：控制详情中的 step 节点。
  - `符号`：领域视图当前没有 symbol 粒度，暂不单独隐藏领域节点。
  - `层级`：控制可见领域范围。
  - `复杂度`：按 layer / package / file 的已有复杂度规则判断。
  - `边类别`：控制领域聚合边和 flow-step 边。

## 非目标

- 本任务不改搜索索引。
- 本任务不新增 domain / flow / step 专用筛选按钮。
- 本任务不改变结构视图筛选语义。
- 本任务不引入后端 domain graph。

## 用户故事

- 作为用户，我切到领域模式后关闭 `包`，希望领域总览节点被收窄。
- 作为用户，我进入领域详情后关闭 `文件`，希望步骤节点被收窄。
- 作为用户，我选择某些层级，希望领域总览只显示这些领域。
- 作为用户，我关闭相关边类别，希望不再看到对应领域边。

## 输入输出

- 输入：`CardsDomainSlice`、`CardsFilterState`、`CardsGraphModel`、当前领域模式 overview/detail。
- 输出：过滤后的 domain slice，进入 ELK 布局并渲染。

## 影响范围

- `cardsDomainGraph.ts`
- `CardsDomainGraphCanvas.tsx`
- domain mode 单测

## 风险

- 筛选后 active domain 可能被层级过滤排除，需要返回总览或展示空 slice。
- 若 flow 被过滤掉，其下 step 边需要一起移除。
- node kind 语义不是完全等同 domain/flow/step，需要文档化映射，避免后续误解。

## 验收

- 单测覆盖：
  - 关闭包后 overview domain 节点为空。
  - 层级筛选可收窄 overview。
  - detail 中关闭文件后 step 节点被移除，flow 节点保留。
  - 边过滤只保留可见节点之间且类别允许的边。
- 类型检查、构建通过。
- 3000 真实浏览器验证：领域模式切换、筛选后节点数量变化、详情仍可进入/返回、console error 为 0。
