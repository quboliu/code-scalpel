# 03 方案设计：写作范式收编（汲取迁移 + 纯删除）

- **task-id**：202607160953-writing-paradigm-consolidation

## 一、候选方案对比

| 决策点 | 选定 | 备选与否决理由 |
| --- | --- | --- |
| 2 个平台章法的落点 | **0137 一次性迁移**：启动迁移里把两份 seed 内容转成统一 paradigms（按 source_meta.legacy_slug 幂等 upsert-if-absent），迁移后内容归数据管理、尊重用户后续编辑 | 备选「常驻 seeder 强刷」否决——统一范式有 user_edited 语义，每启动强刷会践踏用户编辑，违背统一系统哲学 |
| 转换语义 | title←Name、summary←Description、body_markdown←BodyMarkdown 原样搬运（骨架即提纲式章法指导）、applicability←Description、origin=system、visibility=public、owner=assetcore.PlatformOwnerID、engine=NULL | 改写为指导性文字——LLM 改写引入失真风险且无对账基准，否决；骨架本身即有效章法 |
| variables_schema/diagram_slots/sample_context | 随裁决丢弃（统一系统无对应物） | 塞进 source_meta——死数据，否决 |
| DROP 时机 | 阶段 B 独立迁移 0138（S1/S2 验证绿后部署） | 与 0137 合并——失去灰度窗，否决 |

## 二、实施切片

### S1 后端（一个 commit）
1. **共享 helper 迁移**（先做，防编译断）：`completeRawLLMWithModel`/`stripMarkdownFence`/`emptyAsUnset` → 新建 `pkg/api/doccreation/llm_helpers.go`（错误包装改中性命名）；summary.go/source_documents.go 改引。
2. **0137_migrate_writing_paradigms**：per spec 查 `paradigms` where `source_meta->>'legacy_slug'`，缺则 INSERT（内容常量从 seed_doc_templates.go 搬入迁移文件）；同迁移 DELETE skills 表 `doc_paradigm_distiller` 行。**顺序**：先删 seeder 调用（cmd/server/main.go:111）与 seed_skills.go 条目，再上迁移。
3. **删除面**：按 02 §二清单执行（doccreation 15 文件整删 + 12 文件剥离、doccollection 绑定三层、composerctx/agent/drawchat 链、worker 三函数 + prompt 键表 + 接口方法、pkg/paradigm 整库、models 字段、AutoMigrate、历史迁移编辑、authz tsv 17 行 + routeFloor 321→304、openapi 两字段）。
4. 测试按 02 §三分类处置；`make gate` → 部署 → 观察（doc plan 创建/生成一次真实走通、日志零 document_templates 错误、/paradigms/document 空间可见两条平台章法）。表保留孤表（回滚窗）。

### S2 前端（一个 commit）
孤儿三族整删 + client/类型/composer 链/i18n（含 workbench.doc.* 块）/openapi 15 path + 26 schema + gen:api + 测试三分类；`npm run check` → 手动 `test:st:smoke`（composer 变更触发 ST 门禁）→ 部署 → frontend-verify（/paradigms/document 见迁移产物、composer @ 浮层无写作范式、doc 生成正常）→ commit（pre-push 完整 gate）。

### 阶段 B（0138，验证绿后）
DROP document_template_versions/document_templates CASCADE + documents/plans/presets/revisions 四列；psql + ledger 验证；全量 `npm run test:st` 收官。

## 三、兼容性与回滚

- 兼容：老会话 writing_paradigm chip 默认灰回落（先例同 diagram_paradigm）；`plan_json.template_recommendation` 停产（前端零读者）；存量 plan_json 中该键留存无害。
- 回滚：三 commit 各自 revert；0137 产物（2 条统一范式）revert 后无需清理（合法内容资产）；表恢复 = revert 后 AutoMigrate 重建 + seeder 回归重灌（内容在 git）。rollback.sql 落盘四列恢复语句。

## 四、验证方案

1. 双仓 gate；authz 门 304 条对账。
2. 迁移对账：psql 查两条新 paradigm 的 title/body 与 seed 常量逐字节一致（迁移幂等重跑不重复）。
3. 症状级：studio 真实创建 doc plan + 生成一轮（走统一范式引用）；/paradigms/document 空间人读两条平台章法；旧路由 404 ×17。
4. 阶段 B 后：表列不存在、ledger 0137/0138 在案、全量 ST 零 doc 类失败。
