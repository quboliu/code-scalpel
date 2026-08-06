# 02 现状分析：范式相关实现盘点

- **task-id**：202607142230-paradigm-bilink-redesign
- **核查方式**：本会话内直接读源码 + 引用 202606060044-vision-implementation-audit 的四路 Explore 审计结论

---

## 一、三套互不相认的「范式」现状

### 1. 图范式（DiagramTemplate）—— 后端最全，UI 空壳

- 后端：`pkg/api/diagramparadigm/`（完整 CRUD + 蒸馏 + 版本 + Fork，审计评级 95%）；模型 `internal/models/diagram_template.go`；绑定迁移 `internal/bootstrap/migrate_diagram_paradigm_binding.go`、`migrate_diagram_paradigm_reference.go`。
- 设计依据：ADR 0014（engine-bound 硬维度、五分节 body_markdown、不复用 DocumentTemplate 表）。
- 前端：`src/lib/api/domains/diagramParadigms.ts`、`diagramParadigmBinding.ts`、diagram-sets 模块少量入口。
- **用户裁决的症状**：入口粗糙、是空壳摆设——与创作动线脱节，无人使用。

### 2. 写作范式（DocumentTemplate）—— 有表有蒸馏，未收口

- 后端：`document_templates` / `document_template_versions` 表（CONTEXT.md「模板（写作范式）」词条），蒸馏能力散在 doccreation 域；审计评级 60%（「有表有蒸馏但未统一收口」）。
- 前端：**文章在 UI 上没有关联性的范式**（用户裁决）——文档编辑器与文档列表无范式入口，paradigm 绑定 UI 简陋（审计原话）。

### 3. Lexicon 被错当 codeset 的范式 —— 身位错置

- 后端：`internal/models/lexicon_term.go`——term/definition/usage/aliases/evidence 词条结构，scope 三级（project/module/file），是**字典**。
- 症状：它顶了「codeset 范式」的位子，但字典表达不了「按什么章法建成」的高一级抽象。2026-07-14 grill 定「各归其位」：册是册（保留一等产物身份），范式另立。术语册自身质量问题另行立项。

### 4. 架构范式（codeset 的范式）—— 完全空白

- 审计原话：「架构范式完全空白：0 表 0 API 0 代码」，补短板优先级第一（杠杆最高）。
- 能力三（新项目生成）评级 ≈5%，缺的正是这个前置。

## 二、相邻概念（本次划界，不推倒）

- **Project Profile（项目画像）**：系统生成只读讲解画像。与范式并存分工：内容归 Profile，章法归范式。
- **Lexicon（术语册）**：GOAL.md 四大产物之「册」，人机接口层。范式可引用术语，不吞并。
- **Skill**：流程配方（机械层/工作流层）；范式是章法参照。CONTEXT.md 已有「Skill ≠ 模板」界线，图域已有「引擎 Skill vs 图范式」两层之分——引擎 Skill 保留，不在本次推倒范围。

## 三、可复用的存量能力

1. **统一资产模型机制**（ADR 0013/0019）：owner+visibility、Fork/Reference、Market、版本化发布快照——paradigms 直接套用同一套语义。
2. **蒸馏管道经验**：diagramparadigm 的蒸馏 + 版本 + Fork 实现是新范式域最好的代码参照（实体模型换掉，管道手法保留）。
3. **图谱事实层**：codeset 逆向设计态的确定性输入（社区结构、依赖边、分层）已生产可用（Neo4j 客户端 + RAG 三路混合检索）。
4. **Hook / Routine 触发轴**：分析完成事件已有 hook 基建（`pkg/api/hookapi`），自动抽取挂此轴。
5. **统一 Agent Harness**（ADR 0016）：抽取/还原/融合的 LLM 任务全部走统一 tool-use 循环，可观测性免费获得。

## 四、已知问题清单（本次要根治的）

| # | 问题 | 根因 |
| --- | --- | --- |
| 1 | 三套范式实现互不相认 | 无统一契约，逐类型野蛮生长 |
| 2 | 范式入口全是摆设 | 落在独立页面，与资产详情/创作动线零交集 |
| 3 | codeset 无范式，lexicon 错位顶包 | 「资产必有范式」不变量从未确立 |
| 4 | 生成时范式注入形同虚设 | 无双选用器、无参照可见性，用户不知范式是否在场 |
| 5 | 范式无法沉淀复用 | 无双链、无融合、无 Market 类目，方法论资产成孤岛 |

## 五、上下游影响

- 上游：分析管道（analysis run 完成事件）触发自动抽取；资产 CRUD 触发保底。
- 下游：doccreation / drawchat / 未来 codegen 的参照注入；Market / My Assets 类目；composer `@` 解析。

## 六、S1 实施前现状补充（2026-07-15）

1. 统一 `Paradigm` / `ParadigmVersion` / `ParadigmAssetLink` 模型与 `pkg/api/paradigm/` 尚不存在；旧 `diagramparadigm` 域只作分层和测试写法参照，S1 不替换、迁移或删除它。
2. Server 已通过 `cmd/server/main.go` 调用 `internal/migrate` 的 ledger 化迁移链；`0100_gorm_automigrate` 已应用的环境不会重跑。因此 S1 需同时把三模型加入全新库清单，并注册新的幂等 AutoMigrate 步骤供已有库升级。
3. `api/openapi.yaml` 是手工维护的契约单一真源；`api/openapi-coverage-floor` 是只升不降的路径数棘轮。
4. `pkg/api/authz_route_gate_test.go` 与 `pkg/api/testdata/authz_routes.tsv` 对实际 Gin 路由做双向清单校验；新域 11 条路由必须全部分类为 `owner`，并取得当前 user ID。

## 七、S2a 实施前现状补充（2026-07-15）

1. 共享 `internal/models/job.go` 为 codeset 分析队列，`project_id` 是必填外键；直接复用会污染分析热路径并且无法表达 document / diagram 资产。`DiagramIndexJob` 已因同一原因使用独立表，是本批的队列与 runner 先例。
2. `diagram_index_jobs` 队列已提供 `FOR UPDATE SKIP LOCKED`、终态回写与 stale recovery，但它刻意接受重复入队，不能照搬去重语义。部分唯一索引的正确先例是 `MigrateProfileCardJobs` 的 `WHERE status IN ('pending', 'processing')`。
3. 迁移 ledger 当前最后一步为 `0134_paradigm_bilink_tables`；新表需加入 `0100_gorm_automigrate` 清单，并用全新 `0135_paradigm_extraction_jobs` 对已记账 0100 的存量库幂等补建。
4. Router 已以 `StartBackgroundTasks(ctx)` 统一管理 diagram index runner 等 goroutine 生命周期；自动抽取 dispatcher 应接入同一启停边界，不在 handler 内启长生命 goroutine。
5. Document 新建分散在 `doccollection` 的手创 / Space 提升 / Fork 与 `doccreation` 的草稿 / 历史版本 Fork / plan 物化路径；DiagramSet 的手创、AI 产物与 Fork 收口在 `diagramset.Service`。入队需放在这些创建成功点，不挂到所有 Update / Save 路径。
6. `runtimeconfig.DynamicCompletionProvider` 已实现 `generationruntime.CompletionProvider`，即使未配置也可安全调用 `Available()`。Router 目前只在 provider 可用时注入旧蒸馏服务；本批 dispatcher 必须始终启动，由抽取器将未配置记为 retryable failed。
7. 公开 `paradigm.Service.CreateLink` 当前允许完整 `ParadigmLinkOrigin` 枚举，因此客户端可伪造 `auto`；by-asset 则复用普通 `ParadigmList` DTO，尚无任务状态读模型。两处均只需扩展现有路由，无新 HTTP path，authz manifest 无需增加路由。
