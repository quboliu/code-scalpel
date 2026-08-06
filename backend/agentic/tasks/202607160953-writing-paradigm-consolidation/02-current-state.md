# 02 现状分析（后端为主，前端要点并入）：写作范式引用面

- **task-id**：202607160953-writing-paradigm-consolidation
- 取证：生产库直查（01 §一）+ 双路 Explore 穷举（后端 115 次 / 前端 96 次工具调用，全量 path:line 清单见本目录探索报告要点，此处收敛为实施用结论）。

## 一、定性结论

1. **旧系统零真实使用**：绑定 0、三张管线表引用列全 NULL；前端 `api.docCreation.paradigms.*` 全站零调用方；旧字段唯一生产侧发送方 doc-workbench 族的挂载页已于 2026-07-11（commit 3f862cf）删除。
2. **studio 文档生成不依赖旧系统**：走 `src/lib/studio/docCreation.ts` 自有客户端，只发统一 `paradigm_references`；后端 `pkg/api/studio` 对 doccreation 零 import。统一注入线（plan_json.paradigm_references → resolver → agent_input withParadigmReferenceGuidance）完整且保留。
3. **「汲取」对象 = 2 个平台 seed 模板**（seed_doc_templates.go 硬编码 markdown 骨架，schema_version=0 / paradigm_json='{}'，无 typed 内容）；variables_schema/diagram_slots/sample_context 无统一系统对应物，按裁决丢弃。
4. **`pkg/paradigm/` typed schema 库整库可删**（统一范式栈零 import，消费者仅 doccreation/doccollection 旧线）。

## 二、后端删除面（按包）

- **doccreation**：~15 个旧线文件整删（handler_paradigms/handler_paradigm_publish/handler_paradigm_distill/handler_templates、paradigm.go/paradigm_queries/paradigm_publish、templates.go/template_version_record、distill 五件套、plan_writing_paradigm、references_writing_paradigms、dto_paradigm、plans_template_recommendation）+ 12 个混合文件剥离旧线（plans.go 模板字段与推荐、agent_request/agent_input 旧注入、proposal_render/preview/patch_envelope/context/apply、evidence、presets、plans_generation_flow、dto_plan/dto_document、repository 接口与实现 17 个方法、service.go 六个错误变量、references.go writing case、references_plan_effects）。
- **⚠ 三个活 helper 先迁共享文件**：`completeRawLLMWithModel`（distill.go:177-201，summary.go:161 活用）、`stripMarkdownFence`（distill_output.go:33，summary.go:166）、`emptyAsUnset`（distill.go:240-246，source_documents.go:53）。
- **doccollection**：documents/:id/template 三端点 + service 绑定六函数 + repository 三方法 + dto 三型。
- **composerctx/agent/drawchat**：RefKindWritingParadigm case + lookup 四函数族 + PlanEffects.DocumentTemplateVersionID（唯一消费者 references_plan_effects.go 同删）+ 常量/枚举。
- **worker/artifact**：LoadWritingParadigm 三函数（现行流不可达——orchestrator.go:205 meta 恒 "{}"，全仓无写键代码）；prompt.go 旧 meta 键摘除（`paradigm_version_id/paradigm_id` 两通用键在 profile 线随旧 loader 一并摘，含旧键的存量 rerun 走内置默认 defaultProfileParadigm——保留）；ParadigmLoader 接口方法删除。
- **models/迁移**：DocumentTemplate/Version + 三处 `DocumentTemplateVersionID` 字段 + `Document.BoundTemplateVersionID`；AutoMigrate registry.go:162-163 + tests/integration/migration_test.go:173-174 镜像；历史迁移编辑（0116 两条 UPDATE、assetcore step02/05/06/07 的 document_templates 项——step05 清空后整 step 退化）；新增 0137（迁移 2 模板→统一范式）与阶段 B 0138（DROP 两表 + 4 列：documents.bound_template_version_id、plans/presets/revisions 的 document_template_version_id）。
- **seed 双删**：`seed_doc_templates.go` + cmd/server/main.go:111 调用；`seed_skills.go:476-492` 的 doc_paradigm_distiller skill（生产 skills 表行随迁移 DELETE）。
- **authz_routes.tsv**：删 17 行（doc-creation 14 + documents/:id/template 3），routeFloor 321→304。
- **openapi**（后端 api/openapi.yaml）：仅 :879/:896 两个 plan 请求字段。

## 三、前端删除面

- **孤儿三族整删**：`doc-workbench/` 9 文件（含 docRegistry/DocAiRail/useDocCreationChat——旧字段唯一发送方）、`doc-collection/SourceDocumentPickerDialog.tsx`、`doc-collection/paradigmMarkdown.ts`。
- **API client**：docCreation.ts 的 paradigms 块/distill/paradigmTurn/listTemplates/createTemplateFromDraft/listSourceDocuments；documents.ts:72-84 绑定三方法；composer.ts candidatesWritingParadigm。
- **类型**：doc-creation.ts 的 ParadigmDoc 富结构全家等 ~20 型纯删（Plan/Proposal/Generate/DLP 等活型保留）；documents.ts 的 DocumentParadigmBinding + bound_template_version_id 字段。
- **composer 链**：types.ts union 成员、candidateCatalog 三处、index 导出、referencePresentation 三处、codyRegistry/message-metadata 摘块（文件活）、use-cody-composer-bridge/CodesetChatSidebar labels。
- **i18n 六语言**：composer.kind.writing_paradigm、articles.boundParadigm/paradigmLabel、`workbench.doc.*` 整块（唯一消费者是孤儿族）。
- **openapi.yaml**：15 个 path 块 + 26 个 schema + 活 schema 内 6 处旧字段 + 2 处描述；改后 `npm run gen:api`。
- **测试**：candidate-catalog 删段；candidates/reference-selection 样本 kind 重指（不删测试）；paradigmReferences.test.ts 等统一系统钉子保留。

## 四、误删红线（双仓）

统一范式全家（pkg/api/paradigm、paradigmreference、paradigmextraction、plan_json.paradigm_references 12 位点、enqueueParadigmExtractionBestEffort 钩子、前端 api.paradigms/modules/components/openapi 统一块——**注意 gen 里 `ParadigmVersion`(统一) 与 `ParadigmVersionResponse`(旧) 重名不同物**）；worker 统一 loader 与内置默认范式；`documents.ts` 其余活方法；`paradigms.*`/`composer.kind.paradigm|asset`/`composer.paradigmPicker.*` i18n；tack `diagram.paradigm`（另一系统）；ST P-REF-1。

## 五、行为变化知悉项

1. 老会话存量 `writing_paradigm` 引用 chip 退化为默认灰（同第二批 diagram_paradigm 先例，不炸）。
2. `plan_json.template_recommendation` 不再生成（前端零读者，实证）。
3. `articles.*` 整命名空间疑似更大孤儿块——本批只删两个范式键，不扩 scope，另开审计登记。
