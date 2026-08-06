# 01 需求分析

## 文档信息

- Task ID: 202606190238-ua-cards-navigation-history-semantics
- 需求标题: Cards 视图导航与访问历史语义对齐 UA
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: UA Cards 全量对标持续迭代

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在对标 Understand Anything 的原生 Dashboard 交互。UA 中“进入某一层级”和“浏览某个节点”是两个不同语义：前者控制主画布层级，后者控制侧栏详情和节点访问历史。

### 1.2 触发原因

当前本地 Cards 已有面包屑、Back、History Strip、搜索 reveal、文件 reveal、trail reveal 等能力，但这些动作共用同一个 `CardsNavigationContext` 栈。随着功能增多，层级 drill、节点访问、返回上一层、返回上一个节点容易互相污染。

### 1.3 当前痛点

- 同一个 history 栈同时记录层级和节点，用户难以预测“上一步”到底回到上一层还是上一个节点。
- 搜索、文件面板、reading trail 等 reveal 来源都可能把层级跳转和节点跳转混在同一个 context 里。
- 后续接入 UA 原生 DomainGraph / KnowledgeGraph 时，继续复用混合 context 会让 drill/back/history 更难维护。

## 2. 目标与非目标

### 2.1 目标

- 将层级导航和节点访问历史在域模型上分离。
- 保持现有入口行为：overview、layer、package、file、symbol 都能正常 reveal 和选中。
- 让 header/history strip 的“上一步”明确回到上一个访问节点；让面包屑和 Esc/back 明确做层级后退。
- 对齐 UA 的核心语义：`navigationLevel` / active layer 负责 drill，`nodeHistory` 负责节点访问历史。
- 增加单元测试覆盖语义边界。

### 2.2 非目标

- 不在本任务中重写 Cards 整体状态管理为 Zustand。
- 不改 KnowledgeGraph / DomainGraph 画布实现。
- 不改路由、后端接口或部署配置。
- 不做视觉样式大改。

## 3. 用户故事

1. 作为阅读大型代码图的用户，我希望进入包或层级后再点节点时，返回上一层和返回上一个节点不会混淆，以便稳定理解当前位置。
2. 作为使用搜索定位符号的用户，我希望搜索 reveal 会打开正确层级并把此前选中的节点记入访问历史，以便我可以回到刚才查看的节点。
3. 作为使用面包屑的用户，我希望点击项目或层级面包屑只改变层级，不把无意义的层级跳转塞进节点访问历史，以便历史条保持干净。
4. 作为后续维护者，我希望导航规则有纯函数测试覆盖，以便后续接入 DomainGraph / KnowledgeGraph 时不会继续堆叠隐式状态。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击画布节点、搜索结果、文件列表 reveal、reading trail、面包屑、header back、history back。
- 系统输入: `CardsGraphModel` 中的 layer/package/file/symbol selection 映射。
- 依赖输入: UA 参考源码 `agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/store.ts`。

### 4.2 输出

- 页面输出: Cards 视图层级、选中节点、history strip 行为更稳定。
- 数据输出: 新的导航域模型纯函数。
- 日志/指标输出: 无新增。

## 5. 影响范围

### 5.1 涉及模块

- Cards 导航 hook。
- Cards 导航历史/域模型 lib。
- Cards 导航历史相关单元测试。

### 5.2 涉及接口

- 无后端接口变更。

### 5.3 涉及配置

- 无配置变更。

### 5.4 涉及数据/存储

- 无数据库和持久化存储变更。

### 5.5 涉及部署/运维

- 前端构建部署到 3000 后需要做 live 冒烟。

## 6. 风险

- Cards 导航是核心交互，若规则设计不清晰，可能导致点击节点后视图不跳转或 history 不可用。
- 该区域和后续 DomainGraph / KnowledgeGraph 接入有关，必须保持模型扩展性。
- 并行 worker 正在做其他 Cards 切片，本任务必须避免修改它们的文件范围。

## 7. 验收标准

- AC-1: 纯函数测试证明节点访问历史只记录节点访问，不记录纯层级面包屑跳转。
- AC-2: 搜索 / reveal 到 file 或 symbol 时会进入正确 layer/package，并记录此前选中节点。
- AC-3: History back 回到上一个节点；层级 back 从 package 到 layer、从 layer 到 overview。
- AC-4: 现有 Cards 导航测试通过，TypeScript 编译通过。
- AC-5: 部署到 3000 后，Cards 页面可正常打开并完成基础点击/搜索冒烟。
