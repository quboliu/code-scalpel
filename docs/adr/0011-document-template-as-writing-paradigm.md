---
status: accepted
---

# 文档模板重定义为「写作范式」（Document Template as Writing Paradigm）

## 决策

`document_templates` 当前是「可复用、带版本的 markdown 模板」——本质是一份带 `{{变量}}` 占位符的章节骨架（见 `seed_doc_templates.go` 的两个内置模板）。同时，文章详情页右侧还另有一份**长在每篇 Document 上的私有骨架** `documents.framework`，以及三项抽取（structure / format / reasoning，存于 `documents.attachments`）。于是系统里事实上有**两套"模板样"的东西**（共享的 markdown 模板 vs 文章私有的 framework），且互不相连，抽取出来的元信息也没有复用出口。

我们决定**把"模板"从「markdown 骨架」重定义为「写作范式（writing paradigm）」**：

1. **模板 = 高层写作方法论**——由人与 AI 共同探讨、从已有文章中蒸馏出的「谋篇布局 + 思考角度 + 思维方式」，skill 形态的高度凝练指导，可选附带一份预定义大纲（outline）。它**不是** markdown 大纲，也**不是** `documents.framework`。类比"某位作家/设计师的专属写作 skill"——不同文章风格 = 不同模板。
2. **仍是共享一等实体**，由现有 `DocumentTemplate` / `DocumentTemplateVersion` **进化而来**，不新造表族。一个模板绑定多篇 Document（一对多）。
3. **存储升级为 versioned JSON**：`DocumentTemplateVersion` 新增 `paradigm_json`(jsonb) + `schema_version`(int)。范式内部四轴（structure_paradigm / format_rules / reasoning_pattern）+ guidance + 可选 outline + `agent_meta`（供其他 agent 解析的稳定契约）全部落在 `paradigm_json` 里。`paradigm_json` 必须配 typed struct + JSON schema 校验 + 归一化，不得当无约束 blob。
4. **两条版本轴分离**：`version_no` = 范式**内容**版本（改写范式时 +1）；`schema_version` = `paradigm_json` 的**存储协议**版本（读取器按版解释、加法式演进、`schema_version=0` 作为旧 markdown 模板兼容哨兵）。
5. **模板 ≠ 产品 Skill**：产品 `Skill`（`skills` 表）是"agent 怎么跑"的可执行配方；模板是"这类文章好在哪"的方法论知识。二者正交——生成类 doc-skill（如 `doc_creation_agent`）在写/改文章时**读**模板当指导。模板**不塞进 `skills` 表**。
6. **绑定与历史分离**：新增 `documents.bound_template_version_id`（0..1，绑到具体版本）= 本文当前应遵循的范式（前瞻声明）；保留 `DocumentRevision.document_template_version_id` = 每次修订当时实际所用范式（回溯历史）。两者并存不互相覆盖。
7. **旧字段去留**：`body_markdown` 不删但降级为 legacy fallback（不再是真源）；`diagram_slots` 标废弃；`documents.framework` 标废弃（被模板 outline 取代，保留数据不删）；`sample_context` 改作蒸馏溯源（源 Document / Revision / 抽取快照 / 模型 / 时间）。

## 为什么

- **消灭"两套模板"的冗余**：把共享模板和文章私有 framework 统一到一个"写作范式"概念下，抽取出的 structure/format/reasoning 终于有了复用出口——它们是**蒸馏成范式的原材料**。这直接解决用户反馈的"提取的东西不知道怎么管理和复用"。
- **抬高抽象层级才配得上"指导意义"**：用户明确模板应是"skill 形态的高度凝练指导"，而非大纲简化。markdown 骨架无法承载"思考角度/思维方式"，结构化的范式四轴 + agent_meta 才能被其他 agent 可靠参考。
- **versioned JSON 而非 typed 列**：范式 schema 仍在演进期，拆 typed 列会把每次认知调整都变成 DB migration；`paradigm_json` + `schema_version` 提供"改 schema 不破坏已有数据"的逃生窗口（用户硬性要求）。
- **绑定/历史双字段**：单留 per-revision 痕迹 → 没有稳定的"本文范式是什么"（手工编辑、未跑 AI 的文章无法回答）；单留 binding → 丢失"哪几帧是哪版范式写的"血缘。两者并存才完整，且天然支撑漂移/可升级提示。

## 考虑过的替代方案

- **模板就是一行 `Skill`（namespace=doc 新 category）**：被否。`Skill` 模型是为执行设计的（steps / allowed_tools / execution_mode / output_format），承载一份方法论几乎全是空字段；把"agent 配方"和"写作方法论"混进一张表会双向稀释语义。
- **把范式四轴拆成独立 typed 列**：被否。schema 演进期内每次调整都要 DB migration，且无法平滑兼容旧数据。
- **维持 markdown 模板、仅在前端美化模板页**：被否。治标不治本，两套模板的冗余和"抽取无复用出口"的根因都不解决。
- **蒸馏后自动改绑所有被选源文档的模板**（用户初版设想）：被否（三方一致）。"被选作蒸馏源"≠"同意改其模板归属"，多源可能各绑不同模板，强行统一是危险副作用。改为：蒸馏只读源、产候选版本，绑定是独立显式动作、冲突逐项确认。

## 后果

- **DB 结构变更（P 级）**：`document_template_versions` 增 `paradigm_json` / `schema_version`；`documents` 增 `bound_template_version_id`。需 AutoMigrate + 回填（旧模板归一化为 `schema_version=0`）。
- **生成链路迁移风险**：现有 `doc-creation` 仍把 `body_markdown` 当输出骨架，切换前必须确保不把"方法论说明"渲染进文章正文（codex 标的最大落地风险）。
- **IA 重构**：`/doc-collections` + `/document-templates` 合并为「Document 知识库」单页双视图（文章视图 / 模板视图）；蒸馏工作室落模板视图，不进 `/workbench/doc`。属后续切片，本 ADR 只定数据/概念模型。
- 词表 `CONTEXT.md` 已同步更新（模板=写作范式、Skill≠模板、蒸馏、文章视图/模板视图）。

---

## 补遗（2026-05-31，R4）：markdown 优先，不是 JSON 表单优先

实现 S-11R 后用户定调：**范式本质是一篇带固定 schema 的 markdown**，编辑界面照搬 `/workbench/doc`（左 markdown 编辑/预览 + 右 AI 对话），不要四轴表单。

据此修正本 ADR 的取向：

- **源真相从 `paradigm_json` 改为 markdown（`body_markdown`）**。固定 schema 由 markdown 章节结构承载（总纲 / 谋篇布局 / 格式规范 / 论证范式 / 提纲 / Agent 元信息），不再由 typed JSON 四轴承载。
- `paradigm_json` / `schema_version` 列**保留**：作向后兼容与"未来若需结构化抽取"的逃生窗口，但不再是编辑/消费的主路径。蒸馏 LLM 直接产 markdown；agent 消费 markdown。
- 上文"versioned JSON 而非 typed 列""范式四轴"等论述仍解释了为何不拆 typed 列，但**四轴作为强制编辑表单的设计被推翻**——它正是用户反对的"乱七八糟的表单"。四轴退化为 markdown 章节的语义建议，而非 UI 强约束。
- 之所以仍不退回"纯 markdown 大纲模板"（本 ADR 原否决项）：范式 markdown 有**固定方法论 schema**（谋篇布局/思考角度/思维方式），且是共享一等实体 + 蒸馏产物，与旧的"每篇文章一份自由骨架"本质不同。

诊断教训：隔离前端验证栈必须把 `NEXT_PUBLIC_API_URL` 作为 build arg 烤进镜像，否则前端打到 main 栈，curl 后端全绿仍是白验证（见 memory `deploy_isolated_frontend_next_public_buildarg`）。
