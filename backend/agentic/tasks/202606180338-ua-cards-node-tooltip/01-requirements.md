# 01 需求分析

## 背景

Understand Anything 原生 `NodeTooltip` 会在鼠标悬停节点时显示节点类型、连接数、摘要和标签。Cards 当前节点主要依赖原生 `title` 与右侧信息栏，缺少 UA 式 hover 浮层。

## 目标

- 在 Cards 视图中加入 UA 风格节点 tooltip。
- Tooltip 跟随鼠标，悬停节点时显示，离开节点时消失。
- 展示当前节点的真实 Cards 数据：类型、标题、路径/详情、入边数、出边数、总连接数、节点 metric 和关系类型标签。
- 不改变节点点击、选中、路径高亮和缩放逻辑。
- 支持中文和 English 文案。

## 非目标

- 不新增后端接口。
- 不引入第二套关系计算。
- 不替代右侧信息栏。
- 不为没有数据的字段编造摘要。

## 用户故事

1. 作为用户，我希望在不点击节点的情况下快速扫一眼节点含义。
2. 作为用户，我希望 hover 信息能告诉我该节点当前可见的一跳入/出关系规模。
3. 作为开发者，我希望 tooltip 使用当前可见边数据，而不是另起一套关系统计。

## 输入输出

- 输入：`CardsGraphCanvas` 当前可见 `nodes` 和 `edges`。
- 输出：悬停节点时出现的浮层。

## 影响范围

- `CardsGraphCanvas.tsx`
- 新增 `CardsNodeTooltip.tsx`
- Cards locale 和 CSS
- 前端测试

## 验收

- hover 节点后出现 `ua-cards-node-tooltip`。
- tooltip 展示节点标题、类型、in/out/total 连接数。
- 鼠标离开节点后 tooltip 消失。
- Cards 页面真实浏览器验证 console error 为 0。
