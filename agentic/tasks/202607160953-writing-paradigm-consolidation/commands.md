# commands.md — 202607160953-writing-paradigm-consolidation（backend）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | psql 直查（templates/versions/绑定/plans/presets/revisions 引用列 + seed 源定位） | 运行产物取证：管线零使用但有 2 个 seed 平台模板含正文 | 成功，定性「汲取迁移 + 纯删除」 |
| 2 | 双路 Explore（后端 115 次 / 前端 96 次工具调用） | 引用面穷举 + 活点甄别（每 plan 必跑推荐、seeder 顺序、distill 共享 helper、distiller skill、worker meta 键） | 成功，入 02 |
| 3 | Write 0137_migrate_writing_paradigms + registry 注册 + 链尾钉子测试更新 | 汲取迁移：2 平台章法→统一范式（source_meta.legacy_slug 幂等）+ distiller skill 库行退役 | 成功；H1 与 title 对齐以适配统一详情页去重惯例 |
| 4 | 删 seeder 三处（seed_doc_templates.go / main.go 调用 / seed_skills distiller 条目+prompt 常量） | 防表删后 seed 复活 | 成功 |
| 5 | 共享 helper 迁移 llm_helpers.go（completeRawLLMWithModel/stripMarkdownFence/isMarkdownFenceStart/isFenceClose/emptyAsUnset + 错误改中性名 ErrDocLLM*） | 防 summary/source_documents 编译断 | 成功；**插曲：凭记忆写的 isMarkdownFenceStart 是简化版，对照原文抓出行为差异后逐字搬运** |
| 6 | git rm 22 文件（doccreation 旧线 19 + 3 测试）+ pkg/paradigm 整库 + handler_sources/service_sources_test | 主删除面 | 成功 |
| 7 | 编译错误驱动剥离 ~20 个混合文件（plans/presets/proposal 全链/evidence/agent_request/composerctx/worker/models/dto/authz 17 行/openapi 2 字段/历史迁移 0116+assetcore 四 step） | 旧线拆净 | 成功；**两次误删事故均被编译器当场抓获并 git 恢复：① models cut 连坐 DocumentRevision/ChangeProposal/Collaborator 三个活模型；② apply_test 锚点切割连坐相邻 fixture，改用逐行状态机重剥** |
| 8 | worker profile 线收敛：loadProfileParadigm 恒用内置默认（与生产 meta 恒 "{}" 的现实行为一致）；LoadWritingParadigm 三函数删除 | 消费路径对等 | 成功 |
| 9 | `go vet ./...` + `go test ./...` 两轮 sweep | 测试面按新契约更新（resolver/projection/references/generation/evidence/preview/apply/patch_envelope/context/step05 重写为 no-op 钉子/step06/doccollection 绑定生命周期删除） | doccreation 等全绿；第二轮 sweep 见 04 |
| 10 | `make gate` + 部署 + psql 迁移对账 | S1 验证 | 见 04 |
| 11 | 验收走查首轮红 → psql+源码取证 → 可见性对等补丁（读 owned OR public/写不动/双向钉子）→ gate → 部署 → 复验绿 | 「融合」可感性兜底 | 成功（独立 commit） |
| 12 | codex 派活（S2 机械面任务书 + 红线名单 + 完成判据）+ 主 agent 五项独立核查 | 分工把关 | codex 自查与核查全部对上；101,957 tokens |
| 13 | 阶段 B：0138 注册+链尾钉子 → gate（GATE_EXIT 显式）→ commit+push+deploy → psql 终验 | 物理删除 | 表 0/列 0/ledger 1/迁移产物 2 ✓ |
| 14 | 全量 `npm run test:st` | P 级终验 | 36 passed / 0 failed（4.0m），flaky 重试过 |
| 15 | 教训三枚 | ① gate 与 deploy 分号链第三次翻车（本次改显式 GATE_EXIT 后才链部署）；② go test 缓存掩盖跨包 fixture 漂移（clean -testcache 真验）；③ 凭记忆搬 helper 写出简化版 fence 判定（对照原文抓回） | 已入档 |
