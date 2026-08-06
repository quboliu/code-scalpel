# 01 需求分析：范式体系推倒重做（双链模型）

- **task-id**：202607142230-paradigm-bilink-redesign
- **任务级别**：P（分析+设计定案阶段原为 A 级；本次 S1 新增三表与公共 API，按 P 级实施与验证）
- **需求来源**：2026-07-14 用户与 Claude 的 grill-with-docs 对齐会话（全程决议已同步 `CONTEXT.md`「范式（Paradigm）双链模型」簇与 `GOAL.md` 设计原则七）

---

## 一、背景

1. **GOAL.md 层面**：2026-07-14 新立设计原则七「范式先行：基于范式的确定性生成」，将「范式 + 基于范式的确定性生成」定为一等公民；能力三明文「架构范式是能力三的前置一等公民」。
2. **现状层面**（详见 02）：范式在系统里有三套互不相认的残缺实现——写作范式（DocumentTemplate，有表无 UI 关联）、图范式（DiagramTemplate，CRUD 齐全但 UI 空壳）、lexicon 被错当成 codeset 的范式（实际是术语字典）；架构范式完全空白（0 表 0 API 0 代码，见 202606060044 愿景对账审计）。
3. **用户裁决**：现状全部推倒重做。范式体系是**除知识图谱外整个项目的第二灵魂设计**，UI/UX 必须按此规格投入，不许做成摆设。

## 二、目标与非目标

### 目标

1. 按**双链模型**重建统一范式子系统：单一范式对象、资产↔范式多对多、系统自动+用户手创双入口、融合、Market 发布。
2. 落实**抽取公理**：成品 → 逆向设计态 → 范式；codeset 的逆向工程资产族八件套一步做到位。
3. UI/UX 达到「第二灵魂」规格：反摆设三落点、双选用器、参照可见，体验对标 Vercel/Stripe 亮色基调。
4. 旧三套实现按 strangler 原则迁移收口，对等才切，零功能损失。

### 非目标

1. **不做范式符合度门禁**：范式是指导性参照，不编译为 lint/图检卡生成（2026-07-14 用户明确裁决）。
2. **不动术语册（lexicon）的质量重设计**：只摘掉它「范式」的错误帽子，其自身重设计另行立项（用户点名后续深谈）。
3. **不实现表格资产类型本身**：仅在范式 target_kind 留 `table` 插槽。
4. 不新建 JSON 派生索引（落地形态两层定案，真出现子文档级查询需求再补）。

## 三、用户故事

1. 我上传一个 codeset，分析完成后系统自动为它生成第一份范式（经逆向设计态八件套），我在 Space 的灵魂面板里能看到「这个项目按什么章法建成」，每条断言可跳证据。
2. 我觉得这几个项目/这几篇文章思路很像，圈选它们，AI 起草一套范式草稿，我修改后保存——每个被选资产即刻挂上这条范式链。
3. 我创作新文档/新图/新项目时，最直接的动作是「我想参照这张图/这篇文章/这个项目」——选资产即可，系统沿双链取其全部范式由 LLM 合参；进阶用户可直接选范式；也可以选「自由发挥」。
4. 我在范式详情页能看到关联此范式的全部资产（反链），能 Fork、发版本、导出 .md、发布上 Market（可只发范式，也可范式+配套实例同发）。
5. 一个资产挂了多个范式（不同人的理解/不同角度/版本迭代），使用时 LLM 自动融合；我也可以手动把它们融合成一个新范式。

## 四、决议总账（需求基线，2026-07-14 grill 定）

1. **双链模型**：范式是单一对象类型，全员同权（owner/visibility/版本/Fork/Market），差别只在出身（系统自动/用户手创/融合）；「实例范式/库范式」二分与「升格」操作退役。
2. 资产↔范式**多对多**；硬不变量：任何资产至少一个范式（系统自动保底，最终一致）；孤立范式合法；范式页有反链面板。
3. **边界**：Lexicon 各归其位（册是册，范式引用不吞并）；Project Profile 并存分工（内容归画像，章法归范式）。
4. **壳统一、核放开**：统一契约（双链生命周期+五问+UI 骨架），四类内容 schema 按各自领域独立设计（软件工程/思维修辞/审美呈现/数据建模）。
5. **抽取公理**：成品→逆向设计态→范式；codeset 逆向工程资产族八件套（需求定位/架构设计/数据设计/接口设计/测试策略/部署运维/工程过程/UI·UX 设计）一步到位；还原文档本身是 Space 一等「文」产物；断言挂图谱证据。
6. **构建双入口**：系统自动 + 用户手创（单资产或圈选多资产）；融合出新范式。
7. **指导性参照，非强制门禁**：确定性 = 有参照的确定性预期。
8. **双选用器**：选资产（默认、低心智负担）/选范式（进阶）；多范式全取、LLM 使用时自动融合（临时合参，不落库）。
9. **落地两层**：Table 管身份（paradigms + versions + 双链表），分节 Markdown 管灵魂（唯一事实源，形态类比 SKILL.md，证据内嵌链接，可导出 .md）；不建 JSON 索引。
10. **UI 反摆设**：无顶层朝拜页；三落点（资产页灵魂面板/创作双选用器/My Assets+Market 货架）+ 融合动线。

## 五、输入输出

- **输入**：已有资产（codeset/Document/DiagramSet）、图谱事实层、用户圈选与创作行为。
- **输出**：paradigms 资产（表行+markdown 正文）、双链关系、逆向设计态文档族（Space「文」产物）、创作时的合参参照。

## 六、影响范围

- 后端：新增 paradigm 域（表、API、蒸馏管道、hook）；doccreation/diagramset/drawchat 的范式注入路径重接；lexicon/profile 文案摘帽。
- 前端：codesets/documents/diagram-sets 详情页新增灵魂面板；studio 创建流程新增双选用器；My Assets/Market 新增范式类目；旧图范式入口迁移退役。
- 数据：document_templates/diagram_templates 存量数据迁入 paradigms（strangler 过渡）。

## 七、约束

- 遵守统一资产模型（ADR 0013/0019）：owner+visibility、Fork/Reference 双轨、Market 语义。
- Composer `@` 候选恒 owner-scoped（CONTEXT.md 既定原则）。
- 渲染类组件 DOM id 全局唯一；UI 亮色基调。
- studio 相关改动门禁 `npm run test:st:smoke`；后端 `make gate`。
- 分工：Claude 方案/设计/评审/验收；脏活累活派 codex（gpt-5.6-sol ultra）；不确定处可与 codex 讨论。

## 八、风险

1. **codeset 八件套逆向还原质量参差**（LLM 长文档任务）→ 每件带证据链接 + 分件验收清单，低质件退回重做。
2. **自动范式生成的 LLM 成本**（每资产至少一份）→ hook 异步排队 + 失败重试 + 面板占位态，不阻塞资产使用。
3. **迁移期双轨混乱** → strangler：旧表只读保留，新面板对等验收后才下旧入口。
4. **多范式合参质量不可控** → 合参 prompt 沉淀为 skill，参照内容对用户可见（「参照中」chip 可展开）。

## 九、验收标准

1. 任一资产详情页可见灵魂面板，新建资产在有限时间内自动获得第一份范式（失败可重试）。
2. 双选用器在 studio 创建流程与 composer 中可用：选资产可解析出其范式合参；选范式可直接参照；自由发挥可选。
3. 范式详情页：正文分节渲染、证据可跳转、反链面板列出全部关联资产、Fork/版本/导出/发布可用。
4. 圈选多资产 → 手创范式 → 双链落库全流程可走通。
5. 旧写作范式/图范式数据迁入且旧功能对等；lexicon 不再以「范式」出现在任何文案。
6. 全部验证走真实部署端点（frontend-verify），后端 gate 绿，studio 相关 ST smoke 绿。

## 十、S1 后端骨架本次验收边界（2026-07-15）

1. 仅实施 `paradigms` / `paradigm_versions` / `paradigm_asset_links` 三表、AutoMigrate 注册与 `/api/v1/paradigms` 后端 API；不实施前端。
2. Create 是手创入口：服务端固定 `origin=user`、`visibility=private`、`user_edited=false`，不允许请求伪造 owner / origin / 发布与 Fork 指针。
3. List 仅列当前 owner，可按 `target_kind` 和 `origin` 单独或组合过滤；Get / Update / Delete / 版本 / 链接均 owner-scoped。
4. Update 仅允许 `title` / `summary` / `body_markdown` / `applicability`；`origin=system` 的范式在首次实际人工修改时置 `user_edited=true`。
5. FreezeVersion 把当前 `body_markdown` 冻结为新版本，`version_no` 在同一范式内从 1 递增；不改 `published_version_id`。
6. CreateLink 同时校验范式与资产均归当前 owner；资产映射为 `codeset -> projects`、`document -> documents`、`diagram -> diagram_sets`。
7. 不实施自动抽取 / hook / LLM、Market / Fork、旧表迁移或前端；`table` 只保留 target kind 插槽，不扩大双链资产枚举。

## 十一、S2a 后端自动抽取本次验收边界（2026-07-15）

1. 仅为 `document` / `diagram` 两类资产提供系统自动抽取；不实施 codeset 八件套、前端灵魂条、Market / 旧数据迁移或用户确认草稿流。
2. 独立任务表 `paradigm_extraction_jobs` 只含裁决的八列，不改共享 `jobs` 表及其 `project_id NOT NULL` 热路径约束。
3. 资产创建成功后最佳努力入队；守护 backfill 持续补扫无 system 范式的存量资产，以最终一致方式守住「资产 ≥1 范式」。
4. 抽取器通过 `generationruntime.CompletionProvider` 注入；输出必须通过严格结构与五分节 Markdown 验证才可写库。解析失败不得产生范式、版本或双链半成品。
5. LLM 未配置或调用失败时，任务进入 `failed` 并可由 backfill 重试；进程不 panic，资产创建不因异步入队失败而回滚。
6. 无 system 范式时事务内创建范式与 `auto` 双链；已有且 `user_edited=false` 时先冻结旧正文再更新；`user_edited=true` 时不调 LLM、不覆盖，任务记为 `skipped_user_edited`。
7. 公开 CreateLink 不接受 `link_origin=auto`（HTTP 400）；`auto` 仅允许内部抽取事务写入。
8. `GET /api/v1/paradigms/by-asset` 在保留 `paradigms` / `total` 的同时附带最近一条任务的 `extraction: {status, error?}`；无任务（包括本批不抽取的 codeset）明确返回 `null`。
9. 验收以 fake CompletionProvider 单测覆盖成功、解析 fail-closed、幂等/去重、旧版本冻结、用户编辑跳过及 LLM 未配置失败可见；最终 `make gate` 全绿。
