# 05 交付总结：范式镜像空间

- **task-id**：202607160057-paradigm-mirror-space
- **状态**：已闭环（实现 + 部署 + 症状级验证全绿）

## 变更说明

用户诉求：范式没有体现出一等公民的样子——能浏览实例（codesets/文档/图），却不能以同样方式浏览它们的范式。本任务落地「镜像空间」：

1. **翻转开关 `ParadigmSpaceFlip`**（共享组件，四处挂载）：`/codesets`、`/doc-collections`、`/diagram-sets` 工具栏出现「{实例} ⇄ ✦范式」分段开关，一键翻入对应范式空间，空间页同一开关切回，双向对称。
2. **范式空间页 `/paradigms/{codeset,document,diagram}`**：范式为主体的卡片网格（与货架同源卡面），每卡带绑定数徽章 + 「⇄ 绑定实例 (N)」展开钮，展开懒加载内嵌实例列表直达实例页；origin 过滤、圈选融合与货架对等；面包屑回全类型货架。
3. **文档详情灵魂条补挂**：`/doc-collections/[documentId]` header 加 `headerStrip` 插槽挂 ParadigmSoulStrip（compact），补齐三类资产的最后一角。
4. **共享抽取（反复制）**：`hydrateShelfItem` → `modules/paradigms/model.ts`；`hydrateLinkedAsset`/`fetchLinkedAssets`/`LinkedAsset` → `components/paradigms/linked-assets.ts`；`instanceListHref`/`paradigmSpaceHref`/`shortAssetId` → `paradigm-ui.ts`；货架页/详情页改为消费共享实现（行为保持，gate 全量测试过）。
5. i18n `paradigms.space.*`（zh/en）；单测 5 条新增。

## 闭环验收

- `npm run gate` 全绿；部署 live 后 frontend-verify 走用户真实路径 8/8 验收点过、console error 0（详见 04）。
- 用户四项决策全部落实：视图翻转开关 ✅ / 卡片网格＋展开 ✅ / 旧图范式 Tab 本期原样保留（strangler 保留期）✅ / 暂不上顶导 ✅。

## 遗留与后续（另立任务）

- **第二批（P 级）**：旧图范式（DiagramTemplate）「汲取内容 → 融合进统一范式 → 彻底丢弃」收编——数据迁移、绑定语义对等（version-pin/快照 vs paradigmreference 合参）、drawchat 消费切换、Market 资产类型退役、删表删路由删 UI（含 diagram-sets 旧「图范式」Tab）。用户 2026-07-16 已裁决方向：不做适配层、不双轨长存。
- **第三批**：写作范式（DocumentTemplate）同原则收编（前端已是孤儿组件，面更小）。
- 细案见本任务 03-design「后续批次」；新任务 02 现状必须以运行产物取证存量数据与消费频度。
