# 04 部署与验证：写作范式收编（P 级）

- **task-id**：202607160953-writing-paradigm-consolidation
- 三阶段：S1 后端（汲取迁移 + 删除）→ S2 前端 → 阶段 B 物理删除；另含验收走查抓出的**可见性对等补丁**。

## 一、S1 后端（commit 8ff9bc3 已推）

- 全量 `go test ./...` 绿；`make gate` 绿（authz 门 304 条对账、OpenAPI 漂移、覆盖率棘轮）。
- 部署后 **0137 applied（46.6ms）**；psql 实证：`paradigms` 表新增 2 条（技术设计文档/项目导读文档，`document/system/public`，`source_meta.legacy_slug` 溯源）；`doc_paradigm_distiller` skill 行 0；ledger 在案。
- 途中两次误删事故（DocumentRevision 等三个活模型 / apply 测试相邻 fixture）均被编译器当场抓获并 git 恢复；helper 逐字搬运时凭记忆写出简化版 fence 判定，对照原文抓出并纠正——行为保持铁律的实战注脚。

## 二、可见性对等补丁（走查抓获，独立 commit 已推）

- **症状**：验收走查断言「两条平台章法在 /paradigms/document 可见」首轮红。
- **取证**：DB 有数据（psql 2 条）→ 统一范式读路径全 owner-scoped（`ListOwnedParadigms`/`FindOwnedParadigm`），`visibility=public` 从不参与——迁移产物成「平台账户私藏」。
- **定性**：对等缺口而非新功能——旧系统 `visibleTemplatesQuery` = owned OR published-public，平台模板人人可用；worker 统一 loader（第二批）已是 owner-or-public。
- **修复**：读路径（List/Get/ListVersions/ListLinksByParadigm + paradigmreference Resolver 直引）放宽为 owned OR public；**写路径（Update/Delete/links/fusion 源）纹丝不动**；补对等钉子 `TestResolveAllowsForeignPublicParadigm` + 原 foreign-owner fail-closed 钉保持。
- 复验：重走查绿——两条平台章法出现在空间页，console error 0。

## 三、S2 前端（commit d3d3b3f 已推）

- 机械删除面由 **codex 实施**（用户授权分工），主 agent 把关：四条统一范式红线路径零 diff、`ParadigmVersion`（统一）与 `ParadigmVersionResponse`（旧）重名甄别正确、i18n 六语言保序纯删（-702 行）、openapi 统一块逐字节不变（抽查 diff 证实）、legacy grep 零命中。
- `npm run check` 绿（含 708+ 测试）；`test:st:smoke` 4/4；部署后走查绿；pre-push 完整 gate 过。

## 四、阶段 B（0138，commit bdd372d 已推）

- 部署后 **0138 applied（84.7ms）**；psql 终验：`document_templates`/`document_template_versions` 表 **0**、四个绑定列（documents/plans/presets/revisions）**0**、ledger 在案；**汲取迁移的两条章法安然在统一体系（count=2）**。
- 插曲：上一 commit 的 pre-push gate 因 go test 缓存吃到 generation 包假绿（fixture DDL 缺 visibility 列未暴露）；`go clean -testcache` 后真验五个范式相关包全绿再过 gate——**测试缓存可以掩盖跨包 fixture 漂移**，入教训。

## 五、全量 ST 终验（真实 LLM）

- **36 passed / 0 failed（4.0m，exit 0）**；少量 flaky 重试后通过（N-1 会话读端点确认 flaky，R-SEL 两条同列于截断输出、无失败标记）。生成/批注/编辑/引用全类型在收编后（doc 生成管线剥离旧模板线 + 统一范式注入）零失败。
