# 01 需求分析

## 文档信息

- Task ID: 202605311117-doc-template-relation
- 需求标题: 文章与文章模板关系的深度重设计（模板重定义为「写作范式」）
- 日期: 2026-05-31
- 负责人: Claude（组长 / 掌舵 + review），codex（实施）
- 关联需求/工单: ADR 0009；CONTEXT.md「文档创作」簇

## 1. 需求背景

### 1.1 业务背景

- Code Scalpel 的文档创作（Doc Workbench）支持「以模板指导、AI 辅助创作文章」。模板原是「可复用、带版本的 markdown 骨架」。
- 文章详情页（`/doc-collections/<id>`）右侧另有四个功能模块：框架（`documents.framework`）+ 三项 agent 抽取（structure / format / reasoning，存 `documents.attachments`）。

### 1.2 触发原因

- 用户提出：文章存在**两个模板入口**——`/doc-collections` 与 `/document-templates`——冗余繁复。
- 用户希望合并为**一个页面、两个视图**（文章视图 / 模板视图），并重新定义模板的本质。

### 1.3 当前痛点

- **两套"模板样"的东西且互不相连**：共享的 markdown 模板（`document_templates`）vs 文章私有骨架（`documents.framework`）。
- **抽取出的元信息无复用出口**：右侧三项抽取只孤立长在单篇文章上，"提取到的东西不知道怎么管理和复用"。
- **模板抽象层级太低**：markdown 骨架承载不了"谋篇布局 / 思考角度 / 思维方式"这类高层方法论，也不便被其他 agent 参考。
- **缺少稳定的文章↔模板绑定**：`documents` 表无任何 template 字段，只有 `DocumentRevision.document_template_version_id` 的弱历史痕迹，模板侧看不到"绑定了哪些文章"。

## 2. 目标与非目标

### 2.1 目标

- 把"模板"从「markdown 骨架」**重定义为「写作范式」**：高层写作方法论（谋篇布局+思考角度+思维方式），skill 形态，可选附大纲；详见 ADR 0009。
- 升级 `DocumentTemplateVersion` 存储为 versioned JSON（`paradigm_json` + `schema_version`），并预留 schema 演进逃生窗口。
- 建立稳定的文章↔模板绑定（`documents.bound_template_version_id`，0..1，绑到具体版本），与 per-revision 历史痕迹分离。
- 让三项抽取成为「蒸馏写作范式」的原材料，给出从文章蒸馏范式的安全流程（只读源、产候选版本、绝不自动改绑）。
- 为合并「Document 知识库」单页双视图（文章视图 / 模板视图）铺好数据/概念基础。

### 2.2 非目标

- 本任务**不**改产品 `Skill`（`skills` 表）模型；模板与 Skill 保持正交。
- 本任务**不**把蒸馏工作室塞进 `/workbench/doc`（创作台保持纯消费端）。
- 本任务**不**启用 Plate / `documents.content`（沿用 ADR 0008，markdown 为真源）。
- 大纲（outline）只作为模板**可选**附属，不强制；不退回"模板=大纲"的旧心智。
- 模板版本升级**不**自动重写已生成文章正文（只做漂移提示 + 显式升级）。

## 3. 用户故事（User Stories）

1. 作为**内容作者**，我希望模板是一套"怎么写这类文章"的高层方法论而非死板大纲，以便我能像调用一位资深作家的写作 skill 那样复用它。
2. 作为**内容作者**，我希望从我正在读/写的一篇文章直接发起"蒸馏成模板"，以便把这篇文章的谋篇思路沉淀为可复用资产。
3. 作为**内容作者**，我希望在模板视图里挑选并浏览多篇文章作为蒸馏源、和 AI 对话微调，最终产出一个候选范式版本，以便协作式提炼范式。
4. 作为**内容作者**，我希望蒸馏只把被选文章当"参考源"而**不**擅自改动它们已绑定的模板，以便不被意外副作用破坏既有归属。
5. 作为**内容作者**，我希望一篇文章只绑定一个写作范式（可不绑），以便范式指导是连贯一致的。
6. 作为**内容作者**，我希望当我绑定的范式出了更新版本时得到"可升级"提示并由我显式决定，以便升级可控、不偷偷漂移。
7. 作为**模板维护者**，我希望在模板视图看到一份范式的四轴内容、`agent_meta`、版本列表，以及**绑定了哪些文章**，以便集中管理范式资产。
8. 作为**其他 agent（如 doc_creation_agent）**，我希望能稳定解析模板的 `agent_meta`（适用场景 / 优先级 / 约束 / 风格画像），以便在写/改文章时按范式指导产出。
9. 作为**平台维护者**，我希望模板 schema 日后可演进而不破坏已有数据，以便低成本迭代范式模型。
10. 作为**老用户**，我希望旧的 markdown 模板与已生成文章在升级后仍可用，以便平滑过渡。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 蒸馏源文章选择、对话式微调指令、绑定/升级确认、范式字段编辑。
- 系统输入: 文章的 structure/format/reasoning 抽取结果（attachments）、文章正文。
- 依赖输入: 生成类 doc-skill（doc_creation_agent 等）读取的 `agent_meta`。

### 4.2 输出

- 页面/接口输出: 模板视图（范式四轴 + agent_meta + 版本 + 绑定文档列表 + 蒸馏工作室）、文章视图（范式标识 + 可升级提示 + 轻量蒸馏入口）。
- 数据输出: `paradigm_json` / `schema_version`（`document_template_versions`）、`bound_template_version_id`（`documents`）、蒸馏溯源（`sample_context`）。
- 日志/指标输出: 蒸馏运行 trace、绑定/升级动作审计、漂移文档计数。

## 5. 影响范围

### 5.1 涉及模块

- 后端：`internal/models`（Document / DocumentTemplate / DocumentTemplateVersion）、`pkg/api/documenttemplate`、`pkg/api/doccreation`、`internal/bootstrap`（seed + AutoMigrate + 旧数据归一化）。
- 前端：`web/app/src/app/(dashboard)/document-templates`、`.../doc-collections`、`components/doc-collection/DocSideModules`、`components/doc-workbench/*`、`lib/api.ts`。

### 5.2 涉及接口

- 模板 CRUD / 版本接口（documenttemplate）需承载 `paradigm_json` / `schema_version`。
- 新增：从文章蒸馏范式、绑定/解绑/升级文章范式、查询模板的绑定文档列表、查询文章的范式与漂移状态。

### 5.3 涉及配置

- 内置模板 seed（`seed_doc_templates.go`）改为输出 `paradigm_json`（或以 `schema_version=0` 兼容旧 markdown）。

### 5.4 涉及数据/存储

- **P 级**：`document_template_versions` 增 `paradigm_json`(jsonb) + `schema_version`(int)；`documents` 增 `bound_template_version_id`(uuid, nullable)。
- 旧字段降级：`body_markdown`（legacy fallback）、`diagram_slots`（废弃）、`documents.framework`（废弃，保留数据）、`sample_context`（改作溯源）。

### 5.5 涉及部署/运维

- AutoMigrate 加列；旧模板回填 `schema_version=0` 归一化哨兵。注意 AutoMigrate 锁死排查纪律（见 deploy 记忆）。

## 6. 约束条件

- 技术约束: markdown 仍为文章真源（ADR 0008）；`paradigm_json` 必须 typed struct + 校验，不得当无约束 blob。
- 时间约束: 分垂直切片增量交付，先数据/概念模型，后 IA 合并。
- 兼容性约束: 旧 markdown 模板、已生成文章、现有 doc-creation 链路必须平滑兼容；切换时严禁把方法论文字渲染进文章正文。
- 安全/权限约束: 沿用模板 system/private/project 可见性；蒸馏/绑定动作受 owner/可见性约束。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| `paradigm_json` 退化为无人敢解析的 blob | 高 | 中 | typed struct + JSON schema 校验 + 归一化 + 未知字段保留 + `schema_version` |
| 生成链路仍把 `body_markdown` 当骨架，方法论文字漏进正文 | 高 | 中 | 切换前审计 doc-creation 输出路径；body_markdown 仅 legacy fallback |
| 蒸馏自动改绑造成意外副作用 | 高 | 已规避 | 只读源 + 产候选版本 + 绑定独立显式 + 冲突逐项确认 |
| DB migration 在生产锁死 | 高 | 低 | 加列为加法式、非破坏；遵守 AutoMigrate 锁死排查纪律 |
| 两条版本轴（version_no / schema_version）被混用 | 中 | 中 | 文档+代码注释明确区分；读取器按 schema_version 归一化 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 模板存 versioned JSON | 新建/读取模板版本含 `paradigm_json`+`schema_version`，旧模板读出归一化为 schema_version=0 | 1,9,10 |
| AC-2 | 文章↔模板稳定绑定 | `documents.bound_template_version_id` 可设/清；模板视图能列出绑定文章 | 5,7 |
| AC-3 | 绑定与历史分离 | 升级文章范式后，旧 revision 的 template_version 不变、bound 变更 | 6 |
| AC-4 | 蒸馏安全语义 | 蒸馏只产候选版本、源文章绑定默认不变、改绑需显式确认 | 2,3,4 |
| AC-5 | 漂移可升级提示 | 绑定版本 ≠ 模板默认版本时，文章视图/模板视图显示可升级 | 6 |
| AC-6 | agent_meta 可解析 | doc_creation_agent 能读 `agent_meta` 并据此指导产出 | 8 |
| AC-7 | 兼容性 | 旧 markdown 模板与已生成文章升级后仍可正常打开/创作 | 10 |
| AC-8 | 双视图 IA | `/doc-collections`+`/document-templates` 合并为单页双视图（后续切片） | 7 |

## 9. 结论

- 是否进入现状分析: 是（见 02-current-state.md，已在 grill 阶段完成主体勘察）。
- 需确认事项: 已通过 grill-with-docs 与用户逐条敲定；两个小尾巴（"自定义模板"=fork 候选版本、`framework` 废弃保留数据）已确认。
- 是否存在阻塞: 无。实施分切片，由 codex 执行、Claude review。
