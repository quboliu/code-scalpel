---
status: accepted
date: 2026-07-08
---

# Studio 产品语言与 Workbench 历史命名冻结

## 决策

当前产品语言冻结如下：

1. **Studio = `/studio` 正式全局创作工作台**。它承载个人草稿树、项目 Space 切换、Document / Diagram 等类型化 Canvas 与 AI 协作面板。
2. **Studio 不再表示资产归属聚合层**。旧 “Studio 创作之家 / Creative Asset home / 跨类型资产总入口” 语义作废；资产目录归资产模块，社区公共浏览归 Market，owner / visibility 归具体资产表。
3. **Space = Codeset-scoped 项目空间**。Space 页面负责查看、上传、删除项目文件，并提供该项目内的 Cody 上下文；编辑和新建跳入 Studio 的项目空间上下文。
4. **Bucket = 用户级草稿暂存桶**。它存 Studio 个人空间中未绑定 Codeset 且未发布的独立 Document / DiagramSet；发布或 Export to Space 后移出。
5. **Workbench = 历史命名**。`/workbench`、Doc Workbench、旧 seed key、旧代码符号只可作为 legacy alias / migration context 保留，不可作为新增正式领域名。

## 为什么

2026-07-05 的 Space x Studio 统一任务已经把前端目标态落成：Space 页面只保留项目文件查看、上传、删除和 Cody；编辑动作跳入 `/studio?space=<project_id>&path=<path>`，Studio 内有个人空间和项目空间切换器。因此，继续让后端正式文档把创作域称为 Workbench，会把后续端点、DTO、seed、prompt 和 OpenAPI 继续带回旧命名。

同时，2026-06-01 的资产模型修订里对 Studio 的否定表达过宽。正确收窄是：旧的资产聚合/公共库语义作废，当前 `/studio` 作为创作工作台保留并成为 canonical。

## 迁移规则

- 新后端端点不得命名为 `/workbench/*`；如需兼容旧路由，必须标注 legacy alias，并有 Studio canonical 路径或迁移计划。
- 新 DTO、事件、seed key、skill prompt、测试名和文档标题不得把 `workbench` 当正式领域词。
- 现有 `workbench` 命中要进入迁移表，按 `legacy_route_alias`、`legacy_doc_history`、`product_copy_to_rename`、`seed_key_to_migrate`、`dto_or_operation_to_alias`、`test_or_script_legacy` 分类。
- `/workbench` 前端入口可以作为兼容重定向存在，但产品文案、导航和新文档以 Studio 为准。
- 旧 ADR 保留历史上下文，不回写伪历史；需要在顶部或修订段标明当前语义已由本 ADR 冻结。

## 后果

- TODO-003 可以在此 ADR 基础上建立后端 `workbench` 命名迁移表和新增冻结门禁。
- `CONTEXT.md` 成为短词表真源，本 ADR 解释为什么这样命名。
- 文档读者不应再把 “Studio 作废” 理解为 `/studio` 退役，也不应把 `Workbench` 扩散为新的后端正式域。
