---
status: accepted
date: 2026-06-01
---

# 统一资产模型：属主 + 可见性 + Fork/Reference 双轨（Unified Asset Ownership / Visibility / Fork）

## 决策

把平台所有「资产」收敛到**同一个 GitHub 式所有权模型**：

1. **每类资产一律挂 `{owner + visibility}`**。资产分三层流水线：
   - **素材层（源）**：`Codeset`(=`Project`)——引入的原始代码、分析对象/输入。
   - **作品层**：`DiagramSet`（图）/ `Document`（文）——用户创造的新东西（常从 codeset 分析而来，或手写）；归属 **Studio**。
   - **方法论层**：各类**范式**——写作范式（文），及后续的图范式 / 表范式——对作品的提炼产物；归属**范式库**。
   - 另含 `Skill`，及未来的 `表(table)`。
2. **可见性二元脊椎**：`private`（私有，仅 owner）/ `public`（社区，全体可见）。**builtin/system = `public` 且由平台账户持有**，不单列一档。**团队/项目内共享走协作 ACL 层**（`DocumentCollaborator` / Project 成员），不进可见性枚举。
3. **版本化资产的「公共」= 快照发布（Model Y）**：`published 版本指针`指向冻结的某一版，最新态可为领先的私有草稿，再次 Publish 才更新公共版（半成品不漏）。`visibility=public` 即「存在 published 指针」的伴生表达。非版本快照资产（codeset）用简单 `public/private` 开关。
4. **社区交互双轨**（对 public 资产）：
   - **Fork（拷贝）**：在 fork 者名下生成**新副本**（新 id、属主=fork 者），**上游原件属主不变**（≠ transfer），记血缘 `forked_from`，fork 后**断开上游联动**、独立演化。取「当前 public 版本快照」。
   - **Reference（借用指针）**：不拷贝，按指针使用（doc 绑定社区某版范式、`@项目` 引用 public codeset 取证），**跟随上游**（漂移/可升级提示）。跟随 published 指针。
   - 两者并存、语义不同，不可互替。
5. **三层互为循环、绝不混淆界面/归属**：`Codeset → 分析 → 作品 → 蒸馏 → 范式 → 指导 → 新作品 → 发布`。Studio 管「作品」，范式库管「方法论」，`/codesets` 管「素材」，各有独立的家与可见性。

## 为什么

- **消灭「三套各表」的所有权/可见性冗余**：现状图用 `source_kind`+`published_version_no`、文用 collection.owner+`published_revision_id`、范式/codeset/skill 用 `visibility` 枚举——同一概念三种表达，跨资产逻辑无法复用。统一成一把梯子后，access policy / 公共库 / Studio / fork / reference 全部可跨类型共用一套实现。
- **GitHub 心智零学习成本**：private/public + fork + 引用，是开发者熟知的模型；用户无需学新概念。
- **快照发布（Y）已在图/文上线验证**：「社区只见定稿版、私下迭代不外泄」是已采纳且经真实端点验证的语义，统一沿用而非倒退回开关模型。
- **双轨支撑「创作↔提炼」循环**：reference 让用户跟随社区范式更新，fork 让用户魔改自立——两条路缺一不可。

## 考虑过的替代方案

- **可见性用简单开关（Model X）**：被否。整件资产即刻公开会泄漏半成品，且与已上线的快照发布倒退冲突。
- **保留分支的 `system/private/project` 三档可见性**：被否。`project` 与协作权限纠缠；`system` 可由「public + 平台账户」表达。收敛为二元 + ACL 更清晰。
- **范式并入 Studio 当第三类 Creative Asset**：被否（用户定调）。范式是「对作品的提炼」，与「作品本身」本质不同，循环依赖但绝不混淆归属。
- **只做 Fork 或只做 Reference**：被否。单 fork 无法跟随上游更新，单 reference 无法魔改自立。

## 后果

- **P 级数据模型重构（大）**：把图/文/范式/codeset/skill 的所有权与可见性收敛到统一 `{owner, visibility}` + published 指针；access policy 层跨类型统一。**远大于「合并两分支」**，须分期。
- **净新增**：图范式 / 表范式 / 表(table) 当前不存在，套同一模型作后续切片。
- **Fork 成本因类型而异**：codeset fork 涉及拷贝代码 + 是否复制分析图谱（neo4j），重；图/文/范式 fork 拷内容轻。各类型需定 fork 语义。
- **分期落地**（详见 `agentic/tasks` 对应任务的 03 设计）：
  - **Phase 1（已上线）**：Studio（作品层私有/发布 + 公共库 + 标签），图/文快照发布。
  - **Phase 2**：写作范式落地为「方法论层」独立范式库 —— 复用 `feat/doc-template-relation` 的蒸馏/范式实现，但**对齐北极星**（二元可见性 + 快照发布 + 丢弃与 Studio 重复的「文章视图」），不做原样 raw merge。
  - **Phase 3+**：统一 `{owner, visibility}` 重构跨所有资产；fork/reference 平台级原语；图范式/表范式/表 净新增。

## 备注：ADR 重号

`feat/doc-template-relation` 的 `0009-document-template-as-writing-paradigm` 与 `0010-document-ai-summary` 同 main 的 `0009-cody` / `0010-studio` 重号，合并时顺延为 **0011 / 0012**；本 ADR 取 **0013**。

---

## 修订（2026-06-01 R2）：Bucket / Market / 资产模块 / 混合存储 / 按需提升

本 ADR 主体（统一 `{owner,visibility}` + fork/reference 双轨 + 快照发布 + 三层流水线）不变；但「界面归属」与「存储/phasing」按后续 grill 大改，**以 `CONTEXT.md` 相应词条为准**：

1. **旧 Studio 资产聚合 / 公共库语义作废**，拆为三处家：
   - **Bucket**：每用户自动建的草稿暂存桶（仿 HF storage），存「未绑 codeset 且未发布」的独立 Document/DiagramSet；发布或归入 codeset 后移出。
   - **资产模块**：顶层 `/codesets`·`/doc-collections`·`/diagram-sets`·`/skills` = 我的资产管理（GitHub 式 private/public）。`/doc-collections` = 文档视图 + 文档范式视图**双视图**。Article/Diagrams **自动汇聚 codeset Space 内容 ∪ Bucket 独立物**。
   - **Market**（新 `/market`）：社区，陈列各用户已发布资产；公共浏览从「公共只读库」**移到 Market**。
2. **写作范式不另起独立路由**，落在 `/doc-collections` 的**文档范式视图**（与文档视图并列）；图范式/表范式同构后补。
3. **混合存储**：codeset 内容 = Space 文件（CAS，容器 fork 便宜、可见性继承 codeset）；Studio/Bucket 内容 = Document/DiagramSet 行（富语义）。**按需提升**：Space 文档仅在「单独发布/绑范式/单独 fork」时才建 Document 行。
4. **可见性单位** = 顶层可发布物（Codeset / 独立 Document / 独立 DiagramSet / 范式 / Skill）；Space 内文件继承所属 codeset。
5. **Phasing 修订**：
   - **Phase 1（已上线，部分需回调）**：图/文快照发布、access policy、标签 —— 保留；但旧资产聚合页与「公共只读库」要按新模型重构（旧聚合语义→Bucket/资产模块、公共→Market）。
   - **Phase 2**：文档 ↔ 文档范式（双视图）落地，复用 `feat/doc-template-relation` 蒸馏/范式实现，对齐二元可见性 + 快照发布。
   - **Phase Market（可并行子代理）**：`/market` 社区聚合 + fork/reference 入口，相对独立。
   - **Phase 3+**：统一 `{owner,visibility}` 跨所有资产；codeset↔Document 绑定 + 按需提升；图范式/表范式/表净新增。

---

## 修订（2026-07-08 R3）：Studio 路由与产品语言由 ADR 0032 冻结

R2 中对旧 Studio 的否定只指旧的 **资产归属聚合 / 公共库 / Creative Asset home** 语义，不表示 `/studio` 退役。当前 `/studio` 是正式全局创作工作台，承载个人草稿树、项目 Space 切换、类型化 Canvas 与 AI 协作；资产目录仍归资产模块，社区公共浏览仍归 Market，owner / visibility 仍归具体资产表。

`Workbench` 不再作为目标态产品词。历史 `/workbench` 路由、历史 Doc Workbench 文档和旧代码标识符只能作为 legacy alias / migration context 保留；新增端点、DTO、seed、prompt、文档必须使用 Studio / Space / Document / Diagram 等 canonical 词。
