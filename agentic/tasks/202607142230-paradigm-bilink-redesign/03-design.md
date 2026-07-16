# 03 方案设计：范式双链子系统（第二灵魂）

- **task-id**：202607142230-paradigm-bilink-redesign
- **决策依据**：CONTEXT.md「范式（Paradigm）双链模型」簇（2026-07-14 grill 定案）、GOAL.md 设计原则七、ADR 0033
- **定位**：范式体系是除知识图谱外整个项目的**第二灵魂设计**；UI/UX 按此规格投入

---

## 一、设计总览

```mermaid
graph TB
    subgraph 资产层
        C[Codeset] 
        D[Document 文章]
        G[DiagramSet 图]
        T[表格·未来]
    end
    subgraph 双链层
        L[paradigm_asset_links 多对多]
    end
    subgraph 范式层
        P1[范式·出身=系统]
        P2[范式·出身=手创]
        P3[范式·出身=融合]
        P4[孤立范式]
    end
    subgraph 消费层
        S1[选资产选用器 默认]
        S2[选范式选用器 进阶]
        F[LLM 使用时合参]
        GEN[生成/创作 Agent]
    end
    C -->|分析完成 hook| R[逆向设计态八件套<br/>Space 一等文产物]
    R -->|抽象提取| P1
    D & G -->|自动蒸馏| P1
    C & D & G -.双链.- L -.双链.- P1 & P2 & P3
    用户圈选多资产 --> P2
    P1 & P2 -->|融合| P3
    S1 -->|沿双链取全部范式| F
    S2 --> F
    F -->|指导性参照 非门禁| GEN
    P1 & P2 & P3 & P4 --> M[Market 发布<br/>可只发范式或范式+实例]
```

核心不变量与性格：

1. **资产侧硬不变量**：任何资产 ≥1 范式（系统自动保底，最终一致——生成中/失败有占位态，不阻塞资产使用）。
2. **范式侧软约束**：0..n 资产，孤立合法。
3. **指导性参照**：注入提示层，不编译校验，不做符合度门禁。
4. **两层落地**：表行管身份，分节 markdown 管灵魂（唯一事实源）。

## 二、数据模型

### 1. `paradigms`（身份层，全类型一张表）

| 列 | 类型 | 说明 |
| --- | --- | --- |
| id | uuid PK | |
| owner_id | uuid | 统一资产模型 |
| visibility | enum(private/public) | Market 语义同 Document |
| target_kind | enum(codeset/document/diagram/table) | `table` 为插槽，UI 隐藏至表格资产上线 |
| origin | enum(system/user/fusion) | 出身标记 |
| title / summary | text | 列表卡片用 |
| body_markdown | text | 当前草稿正文（唯一事实源） |
| engine | text nullable | 仅 diagram 类：engine-bound 硬维度（ADR 0014 保留） |
| applicability | text | 适用边界/防漂移声明（front-matter 冗余列，供选用器过滤展示） |
| user_edited | bool | 出身=系统的范式被人工改过 → 跟随更新降级为「出草稿待确认」 |
| forked_from | uuid nullable | Fork 链 |
| published_version_id | uuid nullable | Market 冻结快照指针 |
| source_meta | jsonb | 生成 run 引用、源资产快照、蒸馏参数（管道溯源，非内容索引） |
| created_at / updated_at | | |

### 2. `paradigm_versions`（版本层）

`(id, paradigm_id, version_no, body_markdown, label, created_by, created_at)`——发版冻结快照；Market 发布指向某版本（版本化物=冻结 published 快照，沿用既有资产模型语义）。

### 3. `paradigm_asset_links`（双链层，多态）

`(id, paradigm_id, asset_kind enum(codeset/document/diagram), asset_id uuid, link_origin enum(auto/manual/fusion-inherit), created_by, created_at)`
UNIQUE(paradigm_id, asset_kind, asset_id)；`(asset_kind, asset_id)` 建索引（资产页取范式），`paradigm_id` 建索引（反链面板）。

**融合的链继承**：融合产生的新范式默认继承全部源范式的资产链（link_origin=fusion-inherit），创作画布内可勾除。

### 4. 明确不建的东西

- 不建派生 JSON 内容索引（决议 9）；筛选走表列。
- 不复用 `document_templates`/`diagram_templates`（迁移后退役，见第七章）。

## 三、Markdown 本体规范（核）

### 1. Front-matter（全类型统一壳字段）

```yaml
---
name: <短名>
target_kind: codeset | document | diagram | table
origin: system | user | fusion
engine: <仅 diagram 类必填，如 mermaid>
applicability: <适用边界一句话：适合什么，不适合什么>
source_assets: [<资产引用>]   # 出身溯源，孤立范式为空
---
```

### 2. 分节骨架（按 target_kind 各自约定，指导性而非强制）

- **codeset**（从逆向设计态八件套提炼，抽掉项目专名）：`定位与理念` / `架构章法`（模块切分逻辑、依赖方向规则）/ `数据与接口章法` / `工程惯例`（命名、错误处理、测试组织）/ `部署运维章法` / `UI·UX 章法`（前端类：设计令牌哲学、组件惯例、交互模式）/ `适用边界`。
- **document 文章**：`立意与视角` / `谋篇布局` / `论证与逻辑手法` / `语言风格` / `适用边界`。
- **diagram 图**：沿 ADR 0014 五分节收编——`意图与抽象层级`（画到什么程度）/ `信息组织与布局逻辑` / `视觉风格`（配色/结构）/ `引擎能力边界`（防漂移声明）/ `适用边界`。
- **table 表格**（插槽，随类型上线细化）：`schema 设计逻辑`（有哪些列、为什么）/ `每列呈现语义` / `适用边界`。

### 3. 证据内嵌

断言后内嵌平台内路由链接：`（[证据](/codesets/{id}/visual?node=...)）`、指向文件/还原文档的相对链接。渲染层识别为可点跳转。**系统生成的范式每个章法断言至少挂一条证据**；手创不强制。

## 四、抽取与构建管道

### 1. 系统自动（保底，出身=system）

- **触发**：资产创建/分析完成 hook 入队（异步 job，复用 `internal/models/job.go` 队列语义）；失败重试，面板显示占位态。存量资产一次性 backfill 例程。
- **codeset 管道（两跳）**：
  1. **逆向设计态还原**：八件套按 SDLC 铺开，各件的确定性输入——需求定位（README/对外接口面）、架构设计（图谱社区/依赖边/分层）、数据设计（模型/migration）、接口设计（路由/proto/OpenAPI）、测试策略（测试代码组织）、部署运维（Dockerfile/compose/CI）、工程过程（git 惯例/hooks/lint 配置）、UI·UX 设计（前端类头号成员：tailwind config/CSS 变量→设计令牌，组件引用统计，路由树→信息架构，交互模式）。每件落为该 codeset Space 的一等「文」产物，断言挂证据。**八件一步做到位，不分批。**
  2. **抽象提取**：从八件套抽掉项目专名，提炼可迁移章法 → 范式正文。
- **document/diagram 管道（一跳半）**：逆向设计态轻量内联（文章=立意说明+大纲；图=绘图意图说明），作为提取的中间推理产物记入 source_meta，正文直接产出范式。
- **跟随更新**：宿主重分析完成 → 若该资产的 origin=system 范式 `user_edited=false`，自动重抽落新版本（旧版本保留）；若 `user_edited=true`，生成新草稿版本标「待人工确认」，不覆盖用户劳动。

### 2. 用户手创（出身=user）

单资产（灵魂面板「+ 提取新范式」）或多资产圈选（列表批量操作）→ 创作画布：AI 依源资产起草，用户改稿保存 → 双链挂到全部选中资产。

### 3. 融合（出身=fusion）

从灵魂面板或范式货架多选范式 → AI 融合草稿 → 确认落库，链继承可编辑。

### 4. LLM 任务沉淀

抽取/还原/融合的 prompt 与流程沉淀为系统 Skill（`skills/` 注册表），走统一 Harness——符合「一切皆沉淀」与可观测性要求。

## 五、参照解析与注入

1. **选资产路径（默认）**：解析 = 沿双链取该资产全部范式的当前版本 → 注入生成上下文，由生成 Agent **使用时自动融合**（临时合参，不落库）；资产本体可勾选一并作为样例上下文。
2. **选范式路径（进阶）**：直接注入所选范式正文。
3. **自由发挥**：一等选项，仅注入高层抽象指导原则（GOAL.md 基座六）。
4. **composer 集成**：`@` 引用新增两类候选——资产（既有）与范式；候选恒 owner-scoped（既有原则）。`/` 命令可声明必带 `@范式` 槽位。
5. **参照可见**：生成过程 UI 常驻「参照中」chip，点击展开实际注入的合参内容——用户必须能看见范式在场。

## 六、UI/UX 细设计（第二灵魂规格）

### 6.0 体验原则

1. **反摆设**：范式无顶层导航，只出现在使用点；每个入口都必须有动线流量（资产页天天路过、创作时必经选用器）。
2. **低心智负担**：用户默认不需要理解「范式」这个词也能用——「参照这个项目/这篇文章/这张图」就是入口；范式概念随使用逐步显影。
3. **参照可见**：范式何时在场、注入了什么，全程可见可展开，绝不黑盒。
4. **亮色基调**，对标 Vercel/Stripe 亮模式卡片风；深色只上局部组件。
5. 渲染组件 DOM id 全局唯一；悬浮/fixed 元素用长滚动页面验收。

### 6.1 灵魂面板（落点一）——【定案：灵魂条 SoulStrip，2026-07-15 原型走查验收】

> 原型走查（ui-prototype.html，三变体）后定案：**变体 2「灵魂条」为主形态**——范式内联进资产头部，章法即资产身份的一部分，在「第二灵魂」定位下存在感最强且不占独立版面；变体 1（侧栏卡）、变体 3（范式 Tab）保留在原型中作回退选项。深读体验不由面板承担，统一走范式详情页（6.2）。

挂载点与形态自适应：**codeset 详情**（full-bleed workspace）在资产头部 meta 行下方挂完整灵魂条；**文档编辑器 / 图集详情**等头部紧凑场景降级为 chips 簇（无背景胶囊条，仅 ✦ + chips）。统一组件 `ParadigmSoulStrip`，内容渲染按 target_kind 分发，DOM id 全局唯一。

```
资产标题
Go · 1,284 文件 · 分析于 2h 前
(✦ 范式  [系统|分层单体·证据驱动 v3] [手创|契约先行 v1] [融合|×hermes v2] [＋提取])
   ↓ 点击 chip 就地展开抽屉（不跳页）
┌ 系统 · 分层单体·证据驱动工程 · v3 ──────────── 关闭 ✕ ┐
│ 定位与理念 │ 正文分节渲染，断言带证据链接 ↗           │
│ 架构章法   │ …                                      │
│ 工程惯例   │ [查看详情页] [以此为参照创作 →]           │
└──────────────────────────────────────────────────┘
```

状态设计：**生成中**（条内骨架 chips + 「正在提炼范式…」，不打扰）；**失败**（条内一行内联错误 + [重试]，绝不空白）；**就绪**（如上）。chips 数量即双链数，兑现「至少一个」的可视承诺。「⇌ 融合」入口在抽屉底部操作区。

### 6.2 范式详情页（`/paradigms/{id}`）

```
┌──────────────────────────────┬───────────────┐
│ ✦ 分层单体·证据驱动工程        │ 元信息卡        │
│ origin·系统  kind·codeset     │  版本 v3 ▾     │
│ ──────────────────────────── │  适用边界摘要   │
│ ▸ 定位与理念                  │  Fork 自 …     │
│ ▸ 架构章法                    │ ───────────── │
│   · 依赖方向：internal←pkg    │ 反链 · 关联资产 │
│     （证据↗）                 │  [codeset A]  │
│ ▸ 工程惯例 …                  │  [文章 B] …    │
│                              │ ───────────── │
│                              │ [编辑][Fork]   │
│                              │ [导出.md][发布]│
└──────────────────────────────┴───────────────┘
```

- 左：分节 markdown 渲染，证据链接跳图谱节点/文件/还原文档；右：元信息卡 + **反链面板**（按资产类型分组的卡片，点击即达）+ 操作区。
- 编辑态：markdown 编辑器 + 按 target_kind 的分节骨架辅助（插入章节模板，不强制）。系统范式被编辑即置 `user_edited=true` 并明示后果（「后续自动更新将改为出草稿待你确认」）。
- 发布：走统一 Market 语义；发布对话框提供「附带配套实例」多选（把关联资产一并展示在 Market 详情的「配套实例」区）。

### 6.3 双选用器（落点二）——【定案：Composer-first，2026-07-15 原型走查验收】

> 原型走查（三变体）后定案：**变体 3「Composer-first」为主路径**——与现有统一 Composer（registry 驱动的 `@` 引用 / `/` 命令、arm-the-turn 语义）零冲突、复用投资最大、创作零仪式感。变体 2 的「合参预览」透明性收编进「参照中」chip；变体 1 的浏览体验收编为 @ 面板的「浏览全部」完整模态。变体 1/2 保留在原型中作回退。

- **创作起点即 Composer**：工作室新建从对话框开始，提示语「@ 引用一个资产或范式作参照 · 什么都不 @ 就是自由发挥」——自由发挥不再是选项按钮，而是自然缺省（不 @ 即是）。
- **`@` 面板两组候选**：「范式 · 你拥有的」与「资产 · 沿双链取其范式」（资产项显示 ✦N 徽标）。候选恒 owner-scoped（既有 composer 原则）；选中落 chip，arm-the-turn，Enter 才发。
- **选资产 = 低心智负担默认路径**：chip 副文案直接写「✦N 合参」，把双链解析翻译成人话；资产本体可作为样例上下文一并注入。
- **「浏览全部」发现面**：@ 面板底部入口打开完整选用模态（资产/范式卡片网格 + 搜索），选毕回填 chip——服务不知道自己要什么的用户。
- **参照可见**：生成过程顶栏常驻 `✦ 参照中：资产A（N 范式合参）` chip，点开显示实际注入的合参内容全文。
- `/` 命令可声明必带 `@范式` 槽位（沿用既有命令-槽位机制）。

### 6.4 手创与圈选流程

资产列表（codesets/文档/图集）进入多选态 → 底部批量操作栏出现「✦ 提取范式」→ **创作画布**：左栏源资产参考流（可滚动预览各资产/其还原文档），右栏 AI 起草的范式草稿（流式生成，分节可改），顶部一句话意图输入（「我觉得它们像在哪」，作为起草提示）。保存 → toast「已挂到 N 个资产」，各资产灵魂面板徽标 +1。

### 6.5 融合流程

灵魂面板或货架多选范式 → 「⇌ 融合」→ 画布同 6.4（左栏为源范式们）→ 确认落库（origin=fusion，链继承默认全选可勾除）。

### 6.6 My Assets / Market 货架（落点三）

- My Assets 新增「范式」类目：卡片 = 名称 + target_kind 徽标 + 出身图标 + 关联资产数 + 更新时间；支持按类型/出身筛选（表列查询，无需索引层）。
- Market 新增范式分区；范式详情页的 Market 形态附「配套实例」区（发布时勾选的关联资产快照）。Fork 语义沿统一资产模型。

### 6.7 空态与文案基调

空态永远指向动作而非解释概念：货架空态——「圈选几个你喜欢的项目或文章，提炼出你的第一个范式」+ 直达按钮；选用器无范式可选时自动引导到「参照资产」tab。文案讲人话（「按什么章法建成」而不是「paradigm metadata」）。

## 七、迁移与推倒范围（strangler，对等才切）

1. **新建**：paradigms 三表 + `/api/paradigms` 域 + 前端 paradigms 模块。
2. **迁移**：document_templates → paradigms(target_kind=document)；diagram_templates → paradigms(target_kind=diagram, engine 列)；既有绑定关系 → paradigm_asset_links。迁移脚本幂等、可重跑、带对账（行数+抽样 diff）。
3. **旧路保留期**：旧表转只读，旧 API 兼容期保留；**新灵魂面板/双选用器对等验收通过后**才下线旧图范式入口与旧绑定 UI——保留期是补对等的窗口，不是提前切的许可。
4. **摘帽**：lexicon 与 Profile 的所有文案/文档中不再以「范式」出现；功能不动。
5. **退役**：兼容期满删旧表旧 API（单独 P 级切片，带回滚脚本）。

## 八、实施切片（tracer-bullet 垂直切片）

| 切片 | 内容 | 分工 | 级别 |
| --- | --- | --- | --- |
| S1 骨架 | 三表 + AutoMigrate + `/api/paradigms` CRUD + 范式详情页（最小可用）+ My Assets 类目 | 设计 Claude / 实施 codex / 验收 Claude | P（新表+公共接口） |
| S2 文章+图自动抽取 | hook 入队 + 蒸馏 skill + 灵魂面板（文档/图集挂载）+ backfill 例程 | 同上 | A |
| S3 codeset 管道 | 逆向设计态八件套（拆 8 个 codex 子任务，逐件验收）+ Space「文」产物落位 + codeset 灵魂面板 + 二跳提取 | 八件套 codex 并行 / Claude 逐件验收 | A |
| S4 双选用器与注入 | studio 选用器 + composer `@` 范式/资产 + 合参注入 + 「参照中」chip | 同 S1 | A |
| S5 手创/圈选/融合 | 多选批量操作 + 创作画布 + 融合 | 同 S1 | A |
| S6 Market/迁移/退役 | 发布（含配套实例）+ Fork + 旧数据迁移 + 对等验收 + 旧入口下线 | 迁移脚本 codex / 对等验收 Claude | P |

每片独立可交付、可验证；S3 与 S4 可并行。codex 档位：gpt-5.6-sol ultra；不确定的设计点先与 codex 讨论再定稿。

## 九、验证方案

1. 后端每片 `make gate`（含覆盖率棘轮）；集成测试 fail-closed，隔离栈 `CS_TEST_STACK=1`。
2. 前端每片走 frontend-verify skill：真实部署端点截图 + 量 DOM + console error 门禁；灵魂面板/选用器用长滚动页面验收。
3. studio 创作动线改动（S4/S5）：门禁 `npm run test:st:smoke`，验收全量 `npm run test:st`；先在 COVERAGE.md 登记范式选用相关用例编号。
4. 症状级验收脚本：上传样例 codeset → 等待八件套+范式生成 → 断言灵魂面板可见、证据可跳、选资产创作可走通——打真实部署栈，绝不模拟。
5. 迁移对账：旧表行数 = 新表迁入行数 + 抽样 10 条正文逐字 diff。

## 十、回滚

- S1/S6（P 级）：迁移脚本配 down 脚本；新表独立、不改旧表结构，回滚 = 下线新路由 + 旧入口恢复（保留期内旧路一直在，天然回滚位）。
- 数据卷纪律照旧：验证栈 named volume/tmpfs，绝不 `./.data*` 相对 bind。

## 十一、S1 后端骨架实施映射（2026-07-15）

### 1. 路由契约

| 方法 | 路由 | 行为 |
| --- | --- | --- |
| GET / POST | `/api/v1/paradigms` | owner 范式列表（`target_kind` / `origin` 过滤）/ 手创范式 |
| GET / PATCH / DELETE | `/api/v1/paradigms/:id` | 详情 / 限定字段更新 / 删除 |
| GET / POST | `/api/v1/paradigms/:id/versions` | 版本列表 / 冻结当前正文 |
| GET / POST | `/api/v1/paradigms/:id/links` | 反链列表 / 创建双链 |
| DELETE | `/api/v1/paradigms/:id/links/:linkId` | 删除指定双链 |
| GET | `/api/v1/paradigms/by-asset?asset_kind=...&asset_id=...` | 资产页按双链取 owner 范式 |

全部路由均过 auth middleware，handler 取得当前 user ID，service / repository 将范式与资产查询收窄到该 owner。资产不存在与不属于当前 owner 对外统一为 not found，避免暴露跨 owner 资产。

### 2. 持久化与事务边界

1. 三模型加入 `0100_gorm_automigrate` 清单供全新库回放；另新增单调迁移 ID，对既有 ledger 库幂等执行同一组 AutoMigrate。
2. FreezeVersion 在事务内锁定 owner 范式行后计算 `MAX(version_no)+1`，保证同一范式的并发冻结串行化。
3. Delete 在一个事务中删除该范式的双链、版本与身份行；模型不新增设计外的软删除列。
4. 图范式创建要求非空 `engine`；非 diagram target 的 `engine` 必须为 null。`source_meta` 在手创入口固定为空 JSON 对象。

### 3. P 级发布附加要求

- **风险评估**：风险集中在新表创建失败、路由遗漏 owner 收窄、并发冻结版本号冲突与重复链。以迁移 fail-closed、授权路由门、owner 隔离回归、行锁与唯一索引缓解。
- **回滚方案**：先下线新路由，备份并确认可丢弃新表数据后，执行 `rollback.sql`；脚本按 `paradigm_asset_links -> paradigm_versions -> paradigms` 顺序删除独立新表，并撤销 `0134_paradigm_bilink_tables` ledger 记录，保证再部署可重建。旧范式表与路由未修改，无需数据回填。
- **灰度建议**：先在单实例执行迁移并只向内部账户暴露新 API，确认 CRUD / 版本 / 双链症状级冒烟后再扩大流量；S1 不开启任何自动生成流量。
- **监控观察点**：迁移失败数、`/api/v1/paradigms` 4xx/5xx 比例与延迟、唯一索引冲突数、版本冻结失败、跨 owner 访问的 404 回归。

## 十二、S2 自动抽取实施映射（2026-07-15 方案，Claude 出）

### 1. 范围切分

S2a（本批，后端）：document / diagram 两类资产的系统自动抽取 + backfill + 抽取状态查询。S2b（随 S4 前端一并）：灵魂条在文档/图集页挂载。codeset 八件套仍归 S3。

### 2. 管道设计

1. **专用任务表 `paradigm_extraction_jobs`**（2026-07-15 实施修订：原定「共享 jobs 表 + JobType」，codex 实施前核查发现 `jobs.project_id` NOT NULL 且外键 projects——该表属代码分析域；仓库先例 `diagram_index_jobs` 已为无 project 上下文的域明确选择独立表并注释了理由。裁决沿先例走独立表，不动共享分析热路径的表约束）。列：id / asset_kind / asset_id / status(pending|processing|success|failed|skipped_user_edited) / error / attempts / created_at / updated_at；「同资产同时至多一个 pending|processing」以局部唯一索引保证（去重）。独立 dispatcher goroutine，模式对齐 diagramsets.runner；by-asset 的 extraction 状态即读此表。回滚脚本同步覆盖此表。
2. **触发双路**：① document / diagram_set 创建点入队（只碰创建路径，不碰全部保存路径）；② **守护 backfill**：定时扫描「无 origin=system 范式的 document/diagram」入队——不变量「资产≥1范式」的最终一致保底，天然覆盖存量资产。**（2026-07-15 修订）**backfill 带环境开关 `CS_PARADIGM_BACKFILL_DISABLED=true`（关守护、创建点入队不受影响）：部署实测存量语料 500+ 资产会触发全量 LLM 抽取，用户裁决「验证抽样 ~30 个成功即可，不全量烧 token」；dev 栈经 `deployments/.env` 置 true，生产语义默认开。
3. **抽取器**（fail-closed）：LLM 走 `generationruntime.CompletionProvider` 注入（同 diagramparadigm distill 模式）。document 输入=标题+正文（超长截断保结构骨架），中间产出立意说明+大纲记入 source_meta，正文=五分节（立意与视角/谋篇布局/论证与逻辑手法/语言风格/适用边界）；diagram 输入=图源码+engine，正文=ADR 0014 五分节，engine 继承宿主图（engine-bound）。**输出解析失败 = job failed（retryable），绝不落半成品范式。**
4. **落库语义**：资产无 origin=system 范式 → Create（owner=资产 owner，visibility=private，source_meta 记 job/model/输入摘要）+ CreateLink(link_origin=auto)；已有且 user_edited=false → FreezeVersion 旧正文后更新（跟随更新）；已有且 user_edited=true → **本批跳过并记 skipped_user_edited**。
5. **收紧项落实**：CreateLink API 拒绝客户端传 link_origin=auto（S1 验收登记项）——auto 仅抽取管道内部可写。
6. **状态可见**：`GET /paradigms/by-asset` 响应附 `extraction: {status, error?}`（该资产最近一个 paradigm_extraction job），支撑灵魂条「生成中/失败」态。

### 3. 两个诚实的范围裁决（不糊弄）

1. **user_edited=true 的「出草稿待确认」流**（grill 定案的跟随更新完整语义）需要 UI 承接确认动线，机制随 S5 手创/融合一并实现；S2a 先 skip 并显式记录，不静默覆盖用户劳动，也不伪装已实现。
2. codeset 的 auto 抽取完全不在 S2（八件套是 S3 的两跳管道），backfill 扫描仅覆盖 document/diagram。

### 4. 验证

fake CompletionProvider 单测（解析 fail-closed / 落库幂等 / 去重 / user_edited 跳过）+ gate 全绿；部署后真实 LLM 症状级冒烟：新建文档 → 系统范式在有限时间内出现 → by-asset 的 extraction 状态流转 pending→success，失败路径重试可见。

## 十三、S2b 前端实施映射（2026-07-15 方案，Claude 出）

### 1. 范围

S2b = 范式的前端「看得见」三面：灵魂条（§6.1 定案规格）、范式详情页（§6.2）、My Assets 范式类目（§6.6 管理面）。**不含** Composer 双选用器与生成注入（S4）、手创/圈选/融合画布（S5）、Market 发布（S6）——「以此为参照创作」按钮先落占位（disabled + tooltip「S4 开放」）。仅消费 S1/S2a 已上线 API，后端零改动。

### 2. 集成点

1. **API 域**：`src/lib/api/domains/paradigms.ts`（list/get/update/versions/links/by-asset 含 extraction 状态）；OpenAPI 规格按仓库既有同步机制从后端 `api/openapi.yaml` 更新并 `npm run gen:api`。
2. **`ParadigmSoulStrip` 统一组件**：完整条（codeset 详情头部 meta 行下）与紧凑 chips 簇（文档编辑器 / 图集详情头部）两形态；三态（就绪 chips / 生成中骨架+文案 / 失败内联错误+重试=重新拉 by-asset）；chip 点击就地抽屉（分节导航 + markdown 渲染 + 证据链接可点 + 底部操作区）。DOM id 全局唯一。
3. **详情页**：范式作为独立前端 module（manifest/runtime 遵循模块系统），路由 `/paradigms/[id]`：左分节正文、右元信息卡 + 反链面板 + 操作（编辑=四字段 PATCH、版本列表/冻结、导出 .md=下载 body_markdown；Fork/发布按钮 S6 前隐藏）。编辑系统范式前明示「后续自动更新将改为出草稿待你确认」。
4. **My Assets 范式类目**：按 §6.6 卡片规格（名称/类型徽标/出身三色徽标/⇄关联数/版本/时间），空态指向动作文案。
5. **像素参照**：`code-scalpel/agentic/tasks/202607142230-paradigm-bilink-redesign/ui-prototype.html`（壳已对齐正式前端的 v2 版）——灵魂条取 soul/2 变体、详情页取 detail 屏、货架取 shelf 屏；亮色、蓝 accent、出身三色（系统=蓝/手创=绿/融合=琥珀）。
6. **i18n**：zh/en 双语词条；产品文案用「范式 / 按什么章法建成」语汇，不用技术黑话。

### 3. 验证

`npm run gate`（studio 相关路径触发 ST smoke 属正常门禁）；验收由 Claude 走 frontend-verify（真实部署栈截图 + 量 DOM + console error 门禁，灵魂条用长滚动页面）。

## 十四、S4 双选用器与合参注入实施映射（2026-07-15 方案，Claude 出）

### 1. 范围切分

S4a（后端）：生成请求的参照契约 + 服务端双链解析 + 合参注入 + 参照可见元数据 + S2b 登记改进项（空草稿触发修正）。S4b（前端）：Composer `@` 两组候选 + chips + 「参照中」chip + 「浏览全部」模态。`/` 命令范式槽位与 Cody 表面后置。

### 2. S4a 后端设计

1. **参照契约**：doccreation 生成流（plan/proposal/文档生成）与 drawchat 请求体新增可选 `paradigm_references: [{kind: "paradigm"|"asset", id}]`。
2. **服务端解析**（双链逻辑不外泄给前端）：paradigm → 当前正文；asset → 沿双链取其全部范式正文（owner 校验，越权即 404 语义拒绝）+ 资产本体可选作样例。解析结果注入生成 prompt 的独立「参照章法」分节，带「融合以下范式作为章法参照，指导性非强制」的合参指令——**使用时融合 = 生成 LLM 在生成中自然合参，不额外调用**。总注入量封顶（约 24k 字符，超限按范式等比截断并在元数据标注）。
3. **参照可见**（裁决修订）：resolved_references 记 `{paradigm_id, title, origin, latest_version_no（最近冻结版号，无则 0，语义=基于该版后的当前草稿）, via_asset?: {asset_kind, id}, truncated?}`；随既有 run/会话详情接口返回。
4. **空草稿触发修正**（S2b 验收登记项）：创建点入队仅当内容 ≥ 阈值（默认 200 字符）；document/diagram 保存路径补「一次性触发」——内容首次达阈值且无 system 范式且无在途/耗尽任务时入队。消除空草稿必失败的红条与 LLM 浪费。
5. 指导性纪律不变：不做符合度校验；注入内容进入 prompt 层。

#### 五项裁决勘误补录（2026-07-15，S4a 实施前）

> `c1a5189` 的提交说明称五项裁决已写入本章，但实际 diff 只覆盖第 2、3 项。以下按用户裁决作只增补勘误，并覆盖本节中冲突的旧措辞；S4a 实施以此补录为准。

1. `paradigm_references` 的单项契约固定为 `{kind: "paradigm"|"asset", asset_kind?, id}`。`kind=asset` 时 `asset_kind` 必填且仅接受 `codeset|document|diagram`；缺失或非法一律 HTTP 400。服务端不得通过三张资产表探测类型。
2. `resolved_references.latest_version_no` 只取最近冻结版本号；没有冻结版本时为 `0`。不得用 `MAX(version_no)+1` 拟造草稿版号，也不得用当前正文与冻结正文的等值比较推断版号。
3. 资产路径的溯源元数据固定为 `via_asset: {asset_kind, id}`；直接范式路径不带 `via_asset`。
4. doccreation 计划流在 Create Plan / Update Plan 时把 `paradigm_references` 持久化进 `plan_json`；GeneratePlan 每次从 `plan_json` 读取，并重新执行引用与 owner 校验。直接文档生成与 drawchat 不经计划持久化，直接读取各自请求体中的 `paradigm_references`。
5. 文档 / 图集保存路径的一次性触发沿用 S2a 既有抑制语义：只有该资产已存在 `origin=system` 且对应 `link_origin=auto` 的管道自有链时，才以“已有系统范式”为由抑制入队；手工或融合链入的 system 范式不得抑制。任务在途 / 尝试耗尽等队列约束继续独立生效。

### 3. S4b 前端设计（§6.3 定案规格落地）

Composer registry 新增两组候选（「范式 · 你拥有的」/「资产 · 沿双链取其范式」，资产项 ✦N 徽标，候选 owner-scoped）；chips arm-the-turn；生成中/后顶栏「✦ 参照中」chip 点开显示 resolved_references（复用 S2b 卡片与详情页链接）；@ 面板底部「浏览全部」开完整选用模态（复用货架卡片组件）。

### 4. 验证

S4 动 studio 生成流：门禁 `test:st:smoke`，**交付前全量 `npm run test:st`（ST 纪律）**；后端 gate + 症状级（@ 范式与 @ 资产各生成一次，检查参照章法进入 prompt 元数据、参照中 chip 内容正确）；frontend-verify 截图（补 S2b 留白的抽屉 in-situ）。

## 十五、S5 手创/圈选/融合实施映射（2026-07-15 方案，Claude 出）

### 1. 范围切分

S5a（后端）：AI 起草端点（手创草稿 + 融合草稿，均不落库）+ Create 扩展（接受 origin=user|fusion + 批量 links 事务）。S5b（前端）：创作画布（圈选手创 + 融合），复用 S2b/S4b 组件。

### 2. S5a 后端设计

1. **手创草稿** `POST /paradigms/draft`：请求 `{target_kind, source_asset_refs?: [{asset_kind,id}], intent?}`（source 与 intent 至少一非空）。服务端 owner 校验各源资产 → 取源资产正文（文档/图源码/codeset profile 摘要）作 LLM 输入，按 target_kind 五分节骨架 + 用户 intent 起草 → **返回 `{title, summary, body_markdown, applicability}` 草稿，不落库**。engine（图类）从首个源图继承或请求体显式给。
2. **融合草稿** `POST /paradigms/fuse/draft`：请求 `{paradigm_ids: [≥2]}`（全部 owner 校验、同 target_kind 否则 400）。取各范式当前正文 → LLM 按节合并（同节融合、冲突处标注）→ 返回 `{title, summary, body_markdown, applicability, source_paradigm_ids, inherited_asset_links: [{asset_kind,id}]}`（继承 = 源范式们的双链并集），不落库。
3. **Create 扩展**（S1 的 `POST /paradigms` 扩展，不新增端点）：请求体新增可选 `origin`（仅接受 `user|fusion`，**缺省 user，永不接受 system**——system 只由抽取管道内部写）+ 可选 `asset_links: [{asset_kind, id, link_origin}]`（link_origin 仅 `manual|fusion-inherit`，**拒绝 auto**，沿 S2a 收紧）。事务内：建范式 + 批量建链（各资产 owner 校验，去重按既有唯一索引）。origin=fusion 时 source_meta 记 `source_paradigm_ids`。
4. **纪律**：草稿端点 LLM 未配置 → 503 明确错误不 panic；解析失败 fail-closed 不返回半成品；指导性纪律不变（不做符合度校验）。
5. 单测：手创草稿（源资产/intent 两种输入、owner 越权 404、engine 继承）、融合草稿（并集链、跨 owner 拒绝、异 target_kind 400）、Create 扩展（origin=fusion、批量链事务、拒 system/auto）。fail-closed。

### 3. S5b 前端设计（§6.4/§6.5 定案规格落地）

1. **圈选手创**：资产列表（codesets/文档/图集）多选态 → 批量操作栏「✦ 提取范式」→ 创作画布：左源资产参考流、顶部意图输入、右 AI 起草分节（调 draft 端点，流式或一次性）、可改；保存 → Create(origin=user, asset_links=选中资产 manual) → toast「已挂到 N 个资产」。
2. **融合**：灵魂条抽屉「⇌ 融合」或货架多选 → 融合画布（左源范式们、右融合草稿、冲突标注）→ 调 fuse/draft → 确认 → Create(origin=fusion, asset_links=inherited 可勾除 fusion-inherit)。
3. 复用 S2b 的 ParadigmMarkdown/徽标/货架卡片、S4b 的选择交互；亮色，出身三色。i18n zh/en。

### 4. 验证

后端 gate + 症状级（手创草稿→保存→双链落全部资产、融合草稿→保存 origin=fusion+继承链、拒 system/auto/跨owner）；前端 gate（studio 路径触发 ST smoke）+ 全量 test:st（动 studio 创作动线）+ frontend-verify（圈选画布 + 融合画布截图）。

## 十六、S3 codeset 逆向管道实施映射（2026-07-15 方案，Claude 出）

### 1. 定位与两跳公理

S3 是抽取公理的完整两跳（§4.1），codeset 太大不能像 document/diagram 那样一跳半内联：
```
代码事实（图谱 + Space 源文件 + 配置/git）
  ── 跳①逆向还原 ──▶ 逆向设计态八件套（Space 一等「文」产物，断言挂图谱证据）
  ── 跳②抽象提取 ──▶ codeset 范式（origin=system，抽掉项目专名，7 分节骨架）+ auto 双链
```
这是能力三「架构范式」的核心，填 GOAL.md 杠杆最高的空白。

### 2. 事实来源（确定性输入，复用现有 API，不新造图谱能力）

| 八件套 | 事实来源（现有接口） |
| --- | --- |
| 需求与定位 | Space README/文档（`space.GetContent`/`ListTree`）+ 对外接口面 |
| 架构设计 | `graph.GetProjectInsights` / `GetLayoutCommunities` / `GetPackageStructure` / 依赖边 |
| 数据设计 | `graph.GetCatalogEntities`（模型/表节点）+ migration/schema 文件 |
| 接口设计 | 路由/proto/OpenAPI（Space 文件 + 图谱 endpoint 节点） |
| 测试策略 | Space 测试目录结构（`ListTree`）|
| 部署运维 | Space Dockerfile/compose/CI 文件 |
| 工程过程 | Space git 配置/hooks/lint 文件 |
| UI·UX 设计（前端类头号成员）| Space tailwind/CSS→设计令牌、组件引用、路由树 |

事实攒取失败（图谱不可达/Space 空）→ 该件降级为「证据不足」占位段，不 fail 整个管道；但范式提取需至少 N 件成功（阈值待定，建议 ≥5）。

### 3. 管道设计（新包 `pkg/codesetreverse`）

1. **跳①**：按八件套逐件——攒确定性事实 → LLM 合成还原文档（断言内嵌图谱/文件证据链接）→ 落为 codeset Space 的 Document（`doccreation`/`space.PublishGeneratedMarkdown`，归入 codeset，tag=逆向设计态）。**幂等**：同 codeset 重跑覆盖同名还原文档，不堆积。
2. **跳②**：读回八件套正文 → LLM 抽掉项目专名提炼 7 分节 codeset 范式 → 复用 `pkg/api/paradigm` 的范式创建（origin=system）+ auto 双链到 codeset。**复用 S5a 修复**：applicability 从末节派生。
3. **接入 S2a 队列**：扩展 `supportedAssetKind` 收 codeset；dispatcher 按 asset_kind 分流——document/diagram 走 S2a 一跳，codeset 走本两跳管道。复用 queue 的 lease/MaxAttempts/heartbeat/fail-closed。
4. **触发**：codeset 分析完成事件入队（**不改分析热路径**，只在 run success 点 best-effort 入队）。
5. **fail-closed**：任一还原文档合成失败不落半成品到 Space；范式提取失败 job failed 可重试；LLM 未配置 job failed 不 panic。

### 4. 成本护栏（用户裁决：测试只用 3 个 codeset）

1. **codeset backfill 默认关**：codeset 逆向是 8+1 次 LLM/资产，远贵于 document/diagram。新增开关 `CS_PARADIGM_CODESET_BACKFILL_DISABLED`（**默认 true**，即默认不自动扫存量 codeset），与 S2a 的 `CS_PARADIGM_BACKFILL_DISABLED` 并列。
2. **测试**：手动触发 3 个 codeset（或分析完成自然触发前 3 个），验证八件套落 Space + 范式生成 + 灵魂条显示；**不全量跑存量 codeset**。
3. 八件套内部：数据/接口/部署等偏确定性件可少调甚至不调 LLM（直接从图谱/文件枚举 + 轻量 LLM 叙述），降低单 codeset 成本；需求定位/架构/理念件需 LLM 合成。

### 5. 前端（S3b，多数复用）

S2b 的 `ParadigmSoulStrip` 已挂 codeset 详情——一旦 S3 产出 codeset 范式，灵魂条自动显示，无需新组件。增量仅：Space 里八件套还原文档的分组呈现（若 Space 已按 tag/目录展示则零改动）。S3b 待 S3a 落地后按实际差距评估，可能并入验收无需单独派工。

### 6. 验证

后端 gate + 症状级（3 个真实 codeset：触发→八件套落 Space→codeset 范式生成 origin=system+auto 链→灵魂条显示）；成本护栏实证（codeset backfill 默认不自动跑）。**先核对第 2 节事实来源 API 与第 3 节 Space 落地 API 的真实签名，对不上或不可组合即停手请裁，再实施。**

### §16 裁决补录（2026-07-15，codex 现状核对后）

codex 核对通过三点（codeset=Project、owner 可由 project 行受控派生、worker 发布 `analysis.completed` 可订阅入队不改热路径），仅一处请裁——八件套还原文档的落地形态。**裁决如下**：

1. **落地形态 = Space Markdown 文件（选项一），非扩展 Document/tag**。依据资产模型（CONTEXT.md）：「codeset 内容 = Space 文件（ProjectSpaceItem）... 当且仅当需要单独发布 Market / 绑范式 / 单独 fork 时按需提升为 Document」。八件套是本 codeset 的描述性内容，天然属其 Space，不独立需要 Market/fork——Space 文件正是「一等文产物」的正确形态（用户在 Space 可读可改可导出），日后若要发布/绑范式某一件，走既有 lazy-promotion（`CreateFromSpaceFile`）提升。**不扩展 Document/tag 契约，不扩大范围**。
2. **分组用固定路径约定**（如 Space 下 `逆向设计态/01-需求定位.md … 08-UIUX设计.md`），路径即分组标记，`ProjectSpaceItem` 无需加 tag 列；来源 job / 分节 / reverse_design 标记走 `PublishGeneratedMarkdown` 的 metadata（若支持）或文件 front-matter。同 codeset 重跑幂等覆盖同名路径。
3. **pipeline-only 持久化入口**：公开 `CreateParadigm` 拒 system/auto 是对的（防伪造）；S3a 在 `pkg/api/paradigm` service 层加**内部方法**（非公开 handler）供管道写 origin=system + auto 链，与 S2a extractor 写范式同款内部路径（参照 S2a 如何写 system 范式）。
4. owner 派生：project loader 读 project 行取 OwnerID，管道全程用该 owner 做图谱/Space 读取与范式归属。

其余 §16 不变。据此恢复实施。
