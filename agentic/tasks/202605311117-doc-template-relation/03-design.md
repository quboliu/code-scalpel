# 03 方案设计

## 文档信息

- Task ID: 202605311117-doc-template-relation
- 需求标题: 文章与文章模板关系的深度重设计（模板=写作范式）
- 日期: 2026-05-31
- 负责人: Claude（设计 + review），codex（实施）

> 本文只记决策（接口/schema/契约/交互级）。具体文件路径/代码片段随实现漂移，落在实施 commit 与 04-verification.md。概念与不可回退取舍见 ADR 0009。

## 1. 设计目标

- 把模板重定义为「写作范式」并以 versioned JSON 落地，预留 schema 演进逃生窗口。
- 建立稳定的文章↔模板绑定，与 per-revision 历史分离，支撑漂移/可升级提示。
- 让三项抽取成为"蒸馏范式"的原材料，给出安全蒸馏流程（只读源、产候选版本、不自动改绑）。
- 为「Document 知识库」单页双视图（文章视图/模板视图）铺数据/概念基础。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 模板=一行 Skill（namespace=doc 新 category） | 复用 skills 注册表 | Skill 为执行设计，方法论字段全空；双向稀释语义 | 否 |
| B | 进化 DocumentTemplate 为写作范式，paradigm_json 存 | 复用一对多+版本骨架；配方/方法论分层干净；可演进 | 两个注册表并存 | **是** |
| B-列 | 同 B 但范式四轴拆 typed 列 | 强约束 | 每次 schema 调整都要 DB migration、难兼容旧数据 | 否 |

## 3. 最终方案

### 3.1 方案说明

采用方案 B（详见 ADR 0009）。要点：

- `DocumentTemplateVersion` 新增 `paradigm_json`(jsonb) + `schema_version`(int)；范式四轴 + guidance + 可选 outline + `agent_meta` 落 `paradigm_json`，配 typed struct + 校验 + 归一化。
- `documents` 新增 `bound_template_version_id`(uuid, nullable, 0..1)，与 `DocumentRevision.document_template_version_id`（历史痕迹）分离。
- 蒸馏：读源文章抽取 → 人+AI 提炼 → 产候选模板版本；绑定为独立显式动作。
- IA：`/doc-collections`+`/document-templates` 合并为单页双视图；蒸馏工作室落模板视图。

### 3.2 选择理由

- 消灭"两套模板"冗余，给抽取元信息一个复用出口（蒸馏原材料）。
- 抬高模板抽象层级以承载方法论并供 agent 解析。
- versioned JSON 提供 schema 演进逃生窗口（用户硬性要求）。

## 4. 实施切片（Vertical Slices）

> 先数据/概念模型（后端），再蒸馏闭环，最后 IA 合并。优先 AFK；HITL 标注需人介入处。

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | DB+模型：`paradigm_json`/`schema_version`（template_version）、`bound_template_version_id`（documents）；AutoMigrate；旧数据归一化哨兵 schema_version=0 | AFK | — | 1,9,10 | 迁移后查列存在；旧模板读出归一化 |
| S-2 | `ParadigmDoc` typed struct + JSON schema 校验 + 归一化器（schema_version 路由 + 默认值 + 未知字段保留） | AFK | S-1 | 1,8,9 | 单测：v0 markdown / v1 JSON / 缺字段 / 未知字段 |
| S-3 | 模板 API 升级：create/update/version 接口读写 paradigm_json；body_markdown 降级 legacy；diagram_slots 废弃 | AFK | S-2 | 1,7 | curl 建/读模板带 paradigm_json |
| S-4 | 绑定 API：set/clear `bound_template_version_id`；模板反查绑定文档列表；文章查范式+漂移状态 | AFK | S-1 | 5,6,7 | curl 绑定后反查列表 + 漂移标志 |
| S-5 | 蒸馏后端：从 1..N 源文章抽取 → 产候选模板版本（新模板 v1 或目标 version_no+1）；写 sample_context 溯源；**不改源绑定** | HITL（蒸馏 prompt 设计） | S-2,S-3 | 2,3,4 | curl 蒸馏 → 得候选版本；源绑定不变 |
| S-6 | doc-creation 消费 agent_meta：doc_creation_agent 读 bound 范式的 agent_meta 指导产出；审计 body_markdown 不漏进正文 | HITL | S-2 | 8 | 创作时 trace 含范式指导；正文无方法论文字 |
| S-7 | 模板视图：范式四轴 + agent_meta + 版本列表 + 绑定文档反向列表 + 蒸馏工作室 | AFK | S-3,S-4,S-5 | 3,7 | 浏览器实测 |
| S-8 | 文章视图 + 入口合并：`/doc-collections` 接管，轻量蒸馏入口、范式标识、可升级提示；`/document-templates` 并入或重定向 | AFK | S-4,S-7 | 2,6,8 | 浏览器实测单页双视图 |
| S-9 | 右侧四卡调整：撤"框架"卡（framework 废弃）、保留 structure/format/reasoning 作蒸馏原材料、接蒸馏入口 | AFK | S-5 | 2 | 浏览器实测 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 数据（P 级） | template_version 增 paradigm_json/schema_version；documents 增 bound_template_version_id | 加法式、非破坏 |
| 数据 | sample_context 改作溯源；body_markdown/diagram_slots/documents.framework 降级或废弃 | 保留旧数据不删 |
| 接口 | 模板 CRUD/版本接口承载 paradigm；新增绑定/解绑/升级、反查绑定列表、蒸馏 | 见 §6.1 |
| 代码（模块级） | ParadigmDoc struct + 校验/归一化器；蒸馏 service；doc-creation 读 agent_meta | — |
| 配置 | seed_doc_templates 输出 paradigm_json（或 schema_version=0 兼容） | — |
| 文档 | ADR 0009、CONTEXT.md（已更新） | — |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 模板：`POST/PATCH /document-templates`、`POST /document-templates/:id/versions` 请求/响应体增 `paradigm`(对象) + `schema_version`；`body_markdown` 转可选 legacy。
- 绑定：`PUT /documents/:id/template`（body: `{template_version_id}` 或 null 解绑）；`GET /documents/:id/template`（返回 bound 范式 + 漂移状态 is_outdated/latest_version）；`GET /document-templates/:id/documents`（绑定文档反向列表）。
- 蒸馏：`POST /document-templates/distill`（body: `{source_document_ids[], target_template_id?, goal, tuning?}`）→ 产候选版本；明确**不**改源文档绑定。
- 升级：`POST /documents/:id/template/upgrade`（绑到模板最新默认版本，显式）。
- 兼容性: 旧接口字段保留；新增字段可空；前端渐进接入。

### 6.2 数据结构变更

`paradigm_json`（schema_version=1）形状（codex 议题 A 结论，`moves`/`review_checklist` 为可选）：

```jsonc
{
  "guidance": "总纲，自由文",
  "structure_paradigm": {"summary":"","progression":[],"section_roles":[{"title":"","purpose":"","must_include":[],"avoid":[]}]},
  "format_rules":       {"summary":"","tone":[],"heading_style":"","paragraph_style":"","lists_tables":"","must":[],"avoid":[]},
  "reasoning_pattern":  {"summary":"","claim_flow":[],"evidence_policy":[],"tradeoff_style":"","counterargument_handling":""},
  "outline":            {"enabled":false,"sections":[{"level":2,"title":"","purpose":"","required":true}]},
  "agent_meta": {
    "meta_version":1,"summary":"",
    "applicability":{"use_when":[],"avoid_when":[]},
    "priority":["reasoning_pattern","structure_paradigm","format_rules","outline"],
    "constraints":{"must":[],"should":[],"avoid":[]},
    "style_profile":{"tone":[],"format":[],"evidence":[]}
    /* 可选: "moves":[{"id","goal","inputs","outputs"}], "review_checklist":[] */
  }
}
```

- `version_no`（内容版本）≠ `schema_version`（存储协议版本）。`schema_version=0`=旧 markdown 模板兼容哨兵，读时归一化为 `NormalizedParadigm`（body_markdown 投影为 outline + guidance）。
- `documents.bound_template_version_id`：nullable uuid，0..1。

### 6.3 配置变更

- `seed_doc_templates.go`：两个内置模板改为输出 `paradigm_json`（schema_version=1），或暂以 schema_version=0 + 现有 body_markdown 兼容、后续切片补范式内容。

## 7. 兼容性影响

- 向后兼容: 旧模板 schema_version=0 归一化读取；旧接口字段保留。
- 前端兼容: 新字段渐进接入；旧模板页在切片完成前仍可用。
- 数据兼容: 加列均可空/有默认；不删旧列（body_markdown/diagram_slots/framework 仅降级）。
- 部署兼容: AutoMigrate 加列为加法式；遵守 AutoMigrate 锁死排查纪律。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| paradigm_json 退化 blob | 高 | typed struct+校验+归一化+未知字段保留 | 校验失败率 |
| body_markdown 方法论漏进正文 | 高 | 切换前审计 doc-creation 输出；body_markdown 仅 legacy | 创作产出抽检 |
| 蒸馏副作用改绑 | 高 | 只读源+候选版本+显式绑定+冲突确认 | 绑定变更审计 |
| migration 锁死 | 高 | 加法式非破坏；杀宿主机泄漏 idle-in-transaction | pg_stat_activity |
| 两版本轴混用 | 中 | 注释+归一化+测试覆盖 | 单测 |

## 9. 回滚方案

### 9.1 回滚条件

- migration 后服务异常、模板读写校验大面积失败、或创作链路把方法论渲染进正文。

### 9.2 回滚步骤

1. 前端切回旧 `/document-templates` + `/doc-collections`（feature flag 或路由回退）。
2. 后端关闭新接口（绑定/蒸馏）；模板读写回退到 body_markdown 路径。
3. 新增列为加法式、可空，**无需删列**即可回滚（保留数据）；必要时单独 drop column。

### 9.3 回滚影响

- 已写入的 paradigm_json / bound_template_version_id 闲置但无害；旧链路不受影响。

## 10. 验证方案

### 10.1 构建验证

- `go build ./...`；前端 `pnpm -C web/app build`（或对应命令）。

### 10.2 测试验证

- 单测：归一化器（v0/v1/缺字段/未知字段）、绑定/历史分离、蒸馏不改源绑定。
- 集成：模板 CRUD 带 paradigm、绑定反查、蒸馏产候选版本。

### 10.3 冒烟验证（真实数据，打 deployed endpoint）

- 浏览器走完整路径：模板视图查看范式+绑定列表+蒸馏；文章视图绑定+可升级；创作链读 agent_meta。
- 遵守"验证必须用真实数据非模拟"纪律。

### 10.4 监控观察点

- 模板校验失败率、绑定/升级动作量、漂移文档数、蒸馏运行成功率、创作产出方法论泄漏抽检。

## 11. 设计结论

- 是否可实施: 是。按 S-1..S-9 切片，先后端数据/概念模型，再蒸馏闭环，最后 IA 合并。
- 实施边界: 不动产品 Skill 模型；不进 /workbench；不启用 Plate。
- 需补充事项: S-5 蒸馏 prompt 与 S-6 agent_meta 消费契约为 HITL，需 Claude 设计/评审后再交 codex 实施。
- 实施分工: codex 写代码（fast+gpt-5.5+xhigh），Claude 逐切片 review + 把质量关。

---

## 修订 R2（2026-05-31，用户方向纠正）：IA 重定向到 /doc-collections + 丢弃 /document-templates 模块

用户决策：双视图改造**落在 `/doc-collections`**（文章库），**`/document-templates` 整个模块（UI 到 API）全部丢弃重设计**。本轮 Claude 亲自设计、codex 实现。

### 决策 1：前端 IA
- **`/doc-collections` = 统一「Document 知识库」双视图**（顶部 Tabs）：
  - **文章视图**（默认）：复用现有 859 行卡片画廊；每卡加「绑定范式」徽章；卡片/详情可设/换/解绑范式。
  - **模板视图**（新）：写作范式浏览器——范式列表 → 选中显示 四轴 + agent_meta + 版本 + 绑定文档反查 + 蒸馏工作室。S-7 已写的模板视图/蒸馏工作室组件**迁移**到这里复用，不浪费。
- **删除** `web/app/src/app/(dashboard)/document-templates/` 路由与页面，以及导航入口。

### 决策 2：后端模块
- **删除** `pkg/api/documenttemplate/` 整包 + router.go 注册。旧的「手工用 markdown body 建模板/建版本/改元数据」CRUD **一并废弃**——新模型里**写作范式只由蒸馏而生/精炼**，不再手工套版（这是「模板=写作范式 ≠ markdown 模板」的必然结果）。
- **迁移**到 doc-creation 包（已有 ListTemplates + distill 基建）：
  - `GET /doc-creation/paradigms`：列写作范式（按 template 聚合，带默认版本 paradigm 摘要 + 版本数 + 绑定文档计数）。
  - `GET /doc-creation/paradigms/:id`：详情（versions[] + 各版归一化 paradigm）。
  - `GET /doc-creation/paradigms/:id/documents`：反查绑定文档（从 S-4 documenttemplate 迁来）。
  - `POST /doc-creation/paradigms/:id/default-version`：设默认版本（绑定升级的前提）。
  - `POST /doc-creation/paradigms/:id/archive`：归档（可选保留）。
  - distill 路径从 `/document-templates/distill` **迁到 `/doc-creation/distill`**。
- **保留不动**：models（document_templates/versions + paradigm 列）；doccollection 的 `/documents/:id/template`（绑定/解绑/升级/查漂移，本就在 /documents 下）；doccreation distill/agent_meta 消费逻辑。

### 决策 3：受影响的已完成切片
- S-1/S-2/S-5/S-6（model/paradigm 包/蒸馏/agent 消费）**完全保留**——是核心地基，与本次 IA 无关。
- S-3（documenttemplate API 加 paradigm）：随包删除；其 paradigm 读写校验逻辑**迁入** doc-creation 新端点（复用 pkg/paradigm）。
- S-4：反查端点迁入 doc-creation；binding 端点（doccollection）保留。
- S-7：模板视图/蒸馏工作室**组件迁到 /doc-collections**；`/document-templates` 页删除。

### 切片重排（R2 之后）
- **S-8R**：后端——删 documenttemplate 包；doc-creation 新增 paradigms 端点 + distill 迁路径；lib/api.ts 改 `api.docCreation.*`（去 documentTemplates 命名空间）。
- **S-9R**：前端——/doc-collections 加 Tabs 双视图；模板视图组件迁入；文章视图加范式徽章+绑定；删 /document-templates 页。
- **S-10R**：联合浏览器验证（隔离栈 rebuild 双镜像）。

### 决策 4（用户确认）：范式来源 = 蒸馏 + 手工（方案 2）
范式可由两种途径产生/精炼：① 从文章**蒸馏**出候选版本；② **手工新建空白范式**逐字段填（给想完全手写范式的用户）。二者都经 `pkg/paradigm` Validate。故 doc-creation 需保留 paradigm 的手工 create/version 写端点（把 S-3 在 documenttemplate 的 paradigm 写校验逻辑 `prepareParadigmForWrite` 迁过来，而非删除）：
- `POST /doc-creation/paradigms`（body: name/slug?/description?/paradigm）→ 校验后建 template + v1（schema_version=1）。
- `POST /doc-creation/paradigms/:id/versions`（body: paradigm, set_default?）→ version_no+1（手工精修）。

---

## 修订 R3（2026-05-31，用户驳回 S-9R 模板视图，重新推导）

S-9R 的模板视图做成了"主从列表 + 一堆表单"，被用户驳回。重新设计：模板视图对标 `/workbench/doc` 的交互骨架（主区产物 + 右侧 AI 对话），不要表单堆。用户确认方向 + v1 即含「agent 自行选文档蒸馏」。原则：Claude 设计 UI，codex 写码。

### UI 设计（Claude 定稿）

**第一层 · 范式画廊**（模板视图根，复用文章视图卡片视觉语言）
- 卡片网格/列表：每个范式一张卡——名称、guidance 摘要(2 行)、version 徽章、绑定文档数、visibility 徽章。空态有「新建范式」大按钮。
- 顶部「+ 新建范式」→ 建空白范式并直接进工作台。
- 点卡片 → 进入范式工作台（整页路由或全屏覆盖；建议 `/doc-collections` 内部状态切换，URL 带 `?paradigm=<id>`）。

**第二层 · 范式工作台**（交互骨架 = DocWorkbenchShell）
- 布局：`flex h-[calc(100vh-3.5rem)] flex-col`；顶栏 + 主体(左画布 flex-1 + 右栏 360px)。
- **顶栏**：← 返回画廊；范式名（inline 可编辑）；版本下拉(切版本/设默认)；绑定文档数(点开抽屉看反查列表)；保存状态徽标；右上 AI 副栏开关(Sparkles)。
- **左主区 · 范式画布**：四轴 + outline + agent_meta 以**分节卡**呈现，每节标题 + 内容；预览(只读渲染)/编辑(就地编辑该节的字段，轻量，非大表单——summary 用 textarea，列表项用可增删的 chip/行)两档切换。候选范式到达时，画布顶部出现「AI 候选范式」条：采纳(存为新版本/覆盖草稿) / 丢弃。
- **右副栏 · 蒸馏对话**（= DocAiRail 模式）：
  - 消息流（user/assistant 气泡 + agent 过程可展开）。
  - composer：textarea + 发送；composer 上方 **@文档集托盘**——「浏览文档」打开弹层(全局文档列表+搜索+标签过滤+勾选+单篇预览)，已选文章以 chip 列出可移除。
  - 交互三态：① 勾了源文章 + 发指令 → 从这些蒸馏；② 没勾源、直接描述需求 → **agent 自选文档**蒸馏（回复里展示「我选了这几篇：…(理由)」可点开核对）；③ 已有范式 + 精修指令(不选源) → 在当前范式上精修。
  - 每轮 agent 回复 = 一段话 + 一个候选范式 → 候选落左侧画布待采纳。

### 后端契约（R3）
- **统一对话回合端点** `POST /doc-creation/paradigm-turn`（重构现有 distill）：
  body `{ current_paradigm?: <对象|null>, message: string, source_document_ids?: []，mode?: "auto" }`。
  - 有 source_document_ids → 按这些源蒸馏（+message 调侧重）。
  - 无源 + 有 current_paradigm + message → 精修当前范式。
  - 无源 + mode=auto（或无源无范式）→ **agent 自选文档**：先用一次 LLM 调用，喂"用户文档目录(id/title/tags/首段)"+ message，让 LLM 返回选中的 doc ids + 理由；再据选中文档蒸馏。
  - 返回 `{ assistant_text, candidate_paradigm（归一化）, selected_sources?: [{id,title,reason}] }`。**仍不写库、不改绑定**——候选由前端「采纳」后才调 `paradigms.create`(新建) 或 `paradigms.createVersion`(精修/已存在范式的新版)。
- `paradigms.*`（S-8R）+ 绑定端点 + paradigm 校验/归一化 复用不变。
- 文档目录供给：复用 doc-creation ListDocuments（id/title/tags + 摘要）。auto-select 的 LLM 选择是确定性两段式（选→蒸），非完整 tool-calling agent loop（v1 够用、可控）。

### 切片
- **S-10R**：后端——`paradigm-turn` 端点（蒸馏/精修/auto-select 三态统一），重构 distill.go；单测覆盖三态 + auto-select 文档选择。
- **S-11R**：前端——范式画廊 + 范式工作台（左画布 + 右对话 + @文档托盘），替换 S-9R 的 ParadigmWorkspace 表单实现。

---

## R4 修订（2026-05-31）：范式 = markdown 工作台，删表单（用户定调）

用户审完 S-11R 的实现后明确两点：

1. **范式本质 = 一篇带固定 schema 的 markdown**，不是结构化四轴 JSON 表单。
2. 编辑界面**照搬 `/workbench/doc`**：左 = markdown 编辑/预览（直接复用 `DocCanvas`），右 = AI 蒸馏对话。删掉所有表单。

并先用 `diagnose` 修掉「浏览文档只看到 1 个未命名文档」——根因是隔离前端栈 `NEXT_PUBLIC_API_URL` 未作 build arg 烤进镜像，浏览器实际打 main 栈 :8080（详见 commands.md diagnose 段 + memory `deploy_isolated_frontend_next_public_buildarg`），已修复并 puppeteer 症状层复验。

### R4 设计调整（推翻 S-10R/S-11R 的结构化 JSON 优先取向）

- **markdown 优先**：范式以 markdown 为编辑/消费源真相，固定 schema = 章节结构（总纲 / 谋篇布局 / 格式规范 / 论证范式 / 提纲(可选) / Agent 元信息(可选)）。`paradigm_json` 列保留作向后兼容/未来可选结构化，但 UI 与 agent 消费都走 markdown。
- **蒸馏/精修 prompt 改产 markdown**（不再产严格 JSON）；auto-select 仍产 JSON 选文档 id。
- **`paradigm-turn` 契约**：请求 `current_markdown` 替代 `current_paradigm`；响应 `candidate_markdown` 替代 `candidate_paradigm`。
- **落库**：create/createVersion 接受 `body_markdown` + `schema_version`，写 `DocumentTemplateVersion.BodyMarkdown`；`ParadigmJSON` 无结构化对象时存 `'{}'`。返回新增 `body_markdown`。
- **前端**：删 `ParadigmCanvas` / `ParadigmEditor` / `ParadigmPreview`（四轴表单）；工作台改为顶栏（切换器+保存徽标+版本/设默认+返回画廊）+ 中央 `DocCanvas`（复用）+ 右 `ParadigmAiRail`（蒸馏对话）；候选 markdown 走 DocCanvas 的 `review` 行内 diff → 采纳/丢弃，照搬 workbench proposal 交互。`ParadigmDocumentTray` 接 `listSourceDocuments`（已修）作 @源文章上下文，保留。

### 切片
- **S-12R**：后端 distill/paradigm markdown 契约改造 + 前端工作台 markdown 化（删表单、复用 DocCanvas）。codex 实施，组长 review + 隔离栈 headless 验证。
- **S-13R（待）**：文章详情页右侧四卡清理（去"框架"卡）+ 文章内蒸馏入口；agent 消费范式 markdown 注入点的端到端验证。

---

## R5 修订（2026-05-31，grill-with-docs 新 session）：选源模态重设计 + 文档 AI 摘要

用户验收 S-12R 后定调：**工作台骨架与 Obsidian+Cursor 方向是对的，但「选哪些文档蒸馏」的选源体验做得很差**——弹出的悬浮窗质感差（"像学生作业"）、左侧文档列表无法下拉滚动、右侧没有全文预览和基本属性。截图 `~/WorkSpace/DataVolume/pics/PixPin_2026-06-01_04-49-40.png` 佐证。

**根因（读码核实）**：`ParadigmDocumentTray`（`ParadigmWorkspace.tsx:789`）是钉在 360px 右栏里的绝对定位下拉（`absolute bottom-full right-0`），被祖先 `overflow` 夹住 → 拥挤 + 左列表 `ScrollArea h-full` 无界高度不能滚；右侧只渲染 `SourceDocumentItem.summary`（首段截断，正文空时返回"未提供"），无全文、无属性。

### 决策表（经 grill 逐条敲定）

| # | 决策 | 结论 |
| --- | --- | --- |
| 1 | 容器形态 | **居中模态大弹窗**（`fixed inset-0` 遮罩 + 居中卡片，~1040×720），脱离右栏 overflow，根治质感差+不能滚 |
| 2 | 预览属性 | 标签 + 字数 + 更新时间 + **已绑定范式名** + **AI 摘要**；全文走懒取 `markdown` |
| 3 | AI 产物 | AI 生成 2-3 句**文章摘要**（取代现首段截断） |
| 4 | 摘要存储 | `documents.attachments["summary"]`（+ `summary_source_hash`），免 migration，见 ADR 0010 |
| 5 | 生成方式 | **后台异步** + 仅 markdown 哈希变化才重生成；生成前 UI 降级首段，好了替换 |
| 6 | 存量回填 | **预览时懒触发**后台生成（叠加保存触发）；双触发均异步+缓存+降级 |
| 7 | 选择提交 | 模态**底部"已选 N 篇 [取消][确认]"显式提交** |
| 8 | 检索筛选 | 搜索框 + **标签 chip 筛选 + 排序**（更新时间/字数），对齐主文章视图力度 |

ADR：决策 4+5+6 落 `docs/adr/0010-document-ai-summary.md`（accepted）。容器改模态属易回退 UI，不立 ADR。CONTEXT.md 新增「文档摘要 / AI 摘要」「源文章选择器」两词。

### 后端契约变更（R5）

- `GET /doc-creation/source-documents`：`SourceDocumentItem` 增 `updated_at`（支持排序）；`summary` 优先取 `attachments["summary"]`（AI），缺失降级首段 `documentCatalogueSummary`。
- 新增**文档摘要生成器**（复用 doc-creation 既有 LLM 接线，prompt 走 DB skill 优先 + const fallback，对齐 distill 的 `resolveParadigmDistillerPrompt` 模式）：
  - 写路径钩子（create/update document）：markdown 哈希 ≠ `attachments["summary_source_hash"]` → 起后台 goroutine 生成 → 写 `attachments["summary"]` + 新哈希。**保存不阻塞、不因 LLM 失败而失败**。
  - 预览懒触发端点（或复用 getDocument 时旁路入队）：预览无摘要文档 → 后台入队生成。
- 预览的"已绑定范式名"：复用 `GET /documents/:id/template`（已返回 bound paradigm + drift）；全文复用 `GET /doc-creation/documents/:id`（`markdown`）。

### 前端变更（R5）

- 重写 `ParadigmDocumentTray` → 独立组件 `SourceDocumentPickerDialog.tsx`（建议抽文件，便于日后给 workbench `@` 机制复用，本轮**不**接 workbench）：
  - 居中模态：顶部搜索 + 标签 chip 筛选 + 排序下拉；左主从列表（有界高度 ScrollArea，row = icon/title/tags/AI摘要降级首段/已绑定徽标）；右全文预览（懒 `getDocument` 取 markdown + 属性栏 tags/字数/更新时间/已绑定范式/AI摘要）；底部"已选 N 篇 chip + [取消][确认添加]"。
  - 确认后才把选中集回写 composer 的 `selectedDocs`。
  - 确认模态内 `ScrollArea` 拿到有界高度（修复"不能滚"）。

### 切片（R5）
- **S-14R**：后端——`source-documents` 补 `updated_at` + summary 优先 attachments；文档摘要生成器（写路径哈希门控后台生成 + 预览懒触发）；单测覆盖哈希门控/失败不连累保存/降级。
- **S-15R**：前端——`SourceDocumentPickerDialog` 居中模态（搜索+标签筛选+排序+全文预览+属性栏+底部确认栏），替换 `ParadigmDocumentTray` 下拉。
- **S-16R**：隔离栈 rebuild 双镜像 + 联合浏览器验收（真实数据，遵守"真实数据非模拟"纪律）。

### 实施分工与审核纪律（用户强调）
- codex 实施（fast + gpt-5.5 + xhigh），**Claude 组长逐切片独立复验**：`go build`/`go test` 独立跑、读码核对契约、隔离栈 headless 症状层验证。用户警示"codex 极可能跑偏"——审核加强，偏离即组长接手改。
- 重点核验红线：① 保存路径**绝不**被 LLM 阻塞/连累（后台 goroutine，失败静默重试，不写脏）；② 哈希门控只在 markdown 变化时触发；③ 读取方全部容忍 `attachments["summary"]` 缺失并降级；④ 模态脱离 overflow 祖先、列表真能滚；⑤ 确认栏语义（取消不回写）。
