# 01 需求分析：写作范式系统收编（第三批）

- **task-id**：202607160953-writing-paradigm-consolidation
- **任务级别**：P（删数据库表、删公共 API、含 seed 内容迁移）
- **需求来源**：2026-07-16 用户裁决「汲取-融合-彻底丢弃」总原则 + 本日「继续推进」指令（第二批图范式收编已闭环，见 202607160307 任务 05 遗留清单第 1 条）。
- **跨仓**：backend 为主，frontend 同 task-id 目录联动。

## 一、背景与运行产物取证（2026-07-16 直查生产库）

| 指标 | 值 | 含义 |
| --- | --- | --- |
| document_templates / versions | **2 / 2 行** | 全部为 `seed_doc_templates.go` 启动 seed 的平台模板：「技术设计文档」「项目导读文档」（public/active，同一平台 owner） |
| documents.bound_template_version_id 非空 | **0**（documents 表全量） | 文档绑定功能从未被使用 |
| doc_creation_plans（70 行）.document_template_version_id 非空 | **0** | plan 管线列从未写入 |
| document_revisions（40 行）同列非空 | **0** | revision 溯源列从未写入 |
| doc_creation_presets | 0 行 | 空表 |
| Market 可上架 | 0（写作范式从未进 Market） | — |

与第二批的两个关键差异：① **有启动 seed**（删表必须同删 seed，否则重建/报错）；② **「汲取」对象非零**——两个平台模板的章法正文有真实价值，是用户原则「汲取有价值的内容，融合到新范式体系」的字面场景。

## 二、目标与非目标

### 目标

1. **汲取迁移**：把 2 个平台 seed 模板的章法内容转换为统一范式（`paradigms`，target_kind=document，平台账户 owner，visibility=public，`source_meta` 记迁移溯源），迁移后统一范式体系持有这两份平台级写作章法。
2. **彻底删除旧系统**：`/doc-creation/paradigms*` 路由族（CRUD/distill/paradigm-turn/listDocuments）、`/documents/:id/template*` 绑定端点、DocumentTemplate/Version 模型与表、`documents.bound_template_version_id` 列、三张管线表的 `document_template_version_id` 列、seed 代码、composer `writing_paradigm` kind 全链（前后端）、worker artifact 写作范式 loader 切统一表、OpenAPI/authz/i18n/测试同步。
3. `pkg/paradigm/` typed schema 库与前端 `paradigmMarkdown.ts` 按引用面报告决定去留（若仅剩旧系统消费则随删）。
4. 收口后范式体系归一：**全站只剩统一 Paradigm 一套**。ADR 0014 标 superseded 一并收口。

### 非目标

1. 不动统一范式（paradigms/paradigm_asset_links/paradigm_versions/抽取管道/paradigmreference 注入）。
2. 不动 doc 生成管线的统一范式注入路径（`paradigm_references`，S4a 契约）。
3. 统一范式 Market 发布（Phase A）仍另行立项。

## 三、用户故事

1. 我在 `/paradigms/document` 空间能看到「技术设计文档」「项目导读文档」两条平台章法（迁移产物），可引用可融合，与我自己的文档范式同权。
2. 我写文档时引用范式只有一种方式：统一 `@范式`/资产合参——不再有第二套「写作范式」词汇迷惑我。
3. 维护者全仓搜 paradigm 只命中统一系统。

## 四、P 级附加要求

- **风险评估**：R1 迁移内容失真（typed schema `paradigm_json` → markdown 的转换需对账，取证后定转换函数）；R2 doc 生成管线隐性依赖（取证列全 NULL + 引用面报告双保险；PlanEffects.DocumentTemplateVersionID 链需显式确认死活）；R3 seed 复活（删表必须同删 seed 注册）；R4 误删统一系统（红线名单同第二批纪律）。
- **回滚**：三阶段独立 commit 各自可 revert；表恢复 = revert 后 AutoMigrate 重建 + seed 重新写入 2 行（内容在 git，无损失）；`rollback.sql` 落盘列恢复语句。
- **灰度**：S1 后端（迁移+删除，表保留孤表）→ S2 前端 → 阶段 B DROP（0137）。
- **监控**：doc 生成成功率（ST 全量含 doc 类用例）、部署后日志零 document_templates 查询错误、`/paradigms/document` 空间可见迁移产物。

## 五、验收

1. 迁移产物：`/paradigms/document` 空间出现两条平台章法，正文与原模板对账一致（抽样人读）。
2. 双仓 gate 绿；ST smoke + 全量 test:st（doc 生成用例零回归）；旧路由 404；psql 表列已删。
3. 全仓 grep `DocumentTemplate|document_template|writing_paradigm|doc-creation/paradigms` 仅剩历史任务文档与（若保留的）红线项。
