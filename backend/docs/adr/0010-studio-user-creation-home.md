---
status: accepted
---

# Studio：用户级跨类型创作之家

> 2026-07-08 语义冻结：本文的 **Studio 作为创作入口**方向被 ADR 0032 保留，但“集中归属 / 浏览 / 整理 / 发布之家”表述已收窄为 **Studio = `/studio` 正式全局创作工作台**。资产目录、公共浏览和 ownership 容器分别由资产模块、Market、具体资产表承载；Studio 不再被描述为跨类型资产归属聚合层。

## 决策

新增一个用户级概念 **Studio（工作室）**，作为当前用户跨 Draw（图）与 Doc（文档）创作的**集中归属、浏览、整理、发布**之家。经 Claude × Codex 合议，定下以下架构：

1. **模型 = 聚合视图（A+），不是新存储容器**：`DiagramSet` 与 `Document` 仍是各自的权威类型化存储；Studio 按 `owner` 跨两类聚合呈现，**不持有内容所有权**。不新建 ownership 容器表（避免多态归属反模式），也**不复用** `ProjectSpaceItem`（避免把富类型实体降维成文件树、并把项目级/用户级两种 scope 焊进一张表）。

2. **命名不复用 Space**：本仓库 `Space` 已专指**某个 Codeset 的文件目录树**（`ProjectSpaceItem`，归属 Project）。用户级创作之家 canonical 命名为 **Studio**，与 Space 严格区分。

3. **可见性 = 默认私有 + 显式发布**：用户创作的 Asset 默认私有、仅本人 Studio 可见；显式 **Publish** 后才进入公共库（`/diagram-sets`、`/doc-collections`）对全用户可见。隔离落在归属层。

4. **Publish 采快照/版本发布语义**：发布把当前版本冻结为「已发布版本」；公共库始终显示「最后一次发布的那一版」，用户后续编辑产生**私有草稿版本**、未发布前只有本人可见，再次 Publish 才更新（半成品不漏）。复用现成版本基建（`DiagramSetVersion` + `LatestVersionNo` / `DocumentRevision`）。一期同时提供 **Unpublish（下架）**。

5. **「Publish」一词消歧**：旧 `PublishDraftToSpace`（文档 → Codeset 文件树，与可见性无关）canonical 改称 **Export to Space**；新动作（私有→公共）独占 **Publish**。

6. **跨类型组织 = Label + 强搜索，不做文件夹树**：Studio 内整理靠 owner-scoped **Label**（多对多）+ 类型/状态筛选 + 搜索；不做唯一父节点的层级目录。Label 为**新实体**（标签名唯一性带 `owner_id`），**不复用** `TagMetadata`（其 `Name` 全局 PK，多用户会撞）。Label 列为二期。

7. **入口模型**：Studio 是「我的创作」总入口（浏览全部 / 「+ 新建」选画图或写文档 / 点进去改）；**Draw / Doc 编辑能力进入 Studio 的类型化 Canvas**（服务端自动存 + 编辑器内 Publish 按钮），不再各自维护「我的列表」。Studio 是**顶级导航同级项**，**非**强制登录落地页（登录仍落 `/`，用户自主选路由）。

8. **Draw 持久化对齐服务端**：草图从诞生即为服务端 owner-scoped 的 `DiagramSet`（status=draft 私有）、服务端自动存（IndexedDB 退化为离线/性能缓存，非真源），与 Doc 的服务端 `Document` 一致——这是 Studio 能跨设备显示「我的图」的前提。

## 为什么

- **聚合视图而非容器（A 而非 B/C）**：用户给的三条约束（大用户量 / 大创作量 / 用户隔离）本质是 scale + 多租户，靠「行级归属 + 索引 + 分页 + 搜索」满足，而两类创作物已 owner 可定位（Document 经 `DocumentCollection.owner_id` 间接归属）。新容器表会引入多态归属（丢外键完整性或退化为按类型 fan-out）这一长期一致性负担；复用 `ProjectSpaceItem` 则会丢失富类型结构并污染 scope 不变式。**「无迁移成本」只降低现在把基础打正的成本，不消除错误抽象的长期成本**，故不改 A/B/C 排序。
- **快照/版本发布而非状态翻转**：状态翻转（同一份 draft↔active）会让「编辑已发布物」实时把半成品漏给全用户；快照语义把「公共可见」与「私有编辑」解耦，符合「我发布的是定稿」的直觉，且顺着现成版本基建走。
- **Label 而非文件夹**：文件夹（唯一父节点 + 层级 + 路径 + 递归删除 + 拖拽移动）在大创作量下维护成本最高；Label 多对多更灵活，且大创作量真正的刚需是「搜得到」而非「分得细」。
- **Studio 非强制首页**：用户明确要求登录落地 `/` 自主选路由；Studio 作为顶级目的地之一，不抢首页。

## 考虑过的替代方案

- **B 新容器实体（`user_spaces` + 归属关系）**：被否（仅在「分组需独立分享/授权/计费/审计，或要成为 Agent 执行边界」时才反超 A，本期无此需求）。
- **C 复用 `ProjectSpaceItem` 底座**：被否（富类型降维 + 用户级/项目级 scope 焊死，`project_id` 被迫 nullable 破坏不变式）。
- **沿用「Space」一词**：被否（与 Codeset 文件树撞名，硬抢需给旧概念改名或长期用「用户 Space / 项目 Space」前缀解释）。
- **创作即公共（无私有草稿区）**：被否（与用户隔离诉求相悖，无真正私有工作区）。
- **发布动作复用旧 Publish 名**：被否（与 Export to Space 语义完全不同，UI 会出现两个「发布」按钮致用户混淆）。
