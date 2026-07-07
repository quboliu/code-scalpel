# Cards Structural Projection 重构需求

## 背景

`CardsGraphView` 仍直接编排结构图投影流水线：节点本地化、过滤、package detail 可见性、function subtoggle、edge projection、focus mode、selection/search/path/diff/tour 装饰。

## 范围

- 只改正式前端 Cards 模块。
- 不改变结构图视觉语义、filter 语义、focus mode、diff/path/tour 装饰。
- 不新增后端接口，不触碰正式前端 `:3000` 服务。

## 验收

- 新增纯函数 Module，集中 structural graph projection。
- `CardsGraphView` 只组装输入、消费 projection 输出，不再直接调用底层 visible graph helper 链。
- 补充 projection 单测覆盖 hidden/toggle、selection/search/path/diff/tour 装饰、focus 不可见状态。
- 跑过 typecheck、Cards 子集、全量测试、lint、build。
