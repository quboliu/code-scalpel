# 05 交付总结：写作范式收编（第三批·收官）

- **task-id**：202607160953-writing-paradigm-consolidation
- **状态**：已闭环（三阶段 + 对等补丁全部部署验证，全量 ST 36 过 0 败）

## 变更说明

「汲取-融合-彻底丢弃」的完整字面兑现：

1. **汲取**（0137）：仅有的两份有价值内容——平台 seed 章法「技术设计文档」「项目导读文档」——转换为统一范式（target_kind=document、平台账户、public、legacy_slug 溯源、幂等不覆盖后续人工编辑）；`doc_paradigm_distiller` skill 同步退役。
2. **融合**（对等补丁）：验收走查抓获统一系统读路径 owner-scoped 的对等缺口——若不修，迁移产物无人可见可用，「融合」名存实亡。读路径放宽为 owned OR public（与旧系统 visibleTemplatesQuery、worker loader 同语义），写路径严格 owner-only，双向回归钉子入库。**现在任何用户都能在 `/paradigms/document` 空间看到并引用这两份平台章法。**
3. **彻底丢弃**：后端 19 文件整删 + ~20 文件旧线剥离 + `pkg/paradigm` typed schema 整库 + seeder 三删 + composerctx/worker 链；前端孤儿三族（doc-workbench 9 文件等）+ client/类型/composer 链/i18n 六语言/openapi 15 path+26 schema；0138 物理 DROP 两表 + 四列。

## 分工与把关（用户授权）

机械删除面（类型拆分/i18n/openapi 契约手术）由 codex 实施；主 agent 负责任务书（含红线名单与完成判据）、diff 把关（红线零 diff、重名类型甄别、统一契约块逐字节核对）与全部验收（check/gate/ST/部署/浏览器走查）。协作顺畅，codex 自查与独立核查全部对上。

## 闭环验收

双仓四个 commit（8ff9bc3 / 对等补丁 / d3d3b3f / bdd372d）全推全部署；两库 gate 全绿；ST smoke 4/4 + 全量 36 过 0 败；psql 实证迁移产物在库、旧表列归零、三个 ledger 在案；浏览器走查含迁移产物可见性，console error 0。详见 04。

## 系统性收益

**范式体系归一完成**：三代并存 → 唯一的统一 Paradigm。全仓 `DocumentTemplate`/`writing_paradigm`/`DiagramTemplate` 仅剩历史任务文档与命名撞车保留项。drawchat 与 doc 生成的范式注入完全同构（同一 Resolver，且 public 可见性语义一致）。

## 遗留与后续

1. 统一范式 Market 发布（Phase A）——public 可见性语义本次已就位，Market 上架只差发布流。
2. `articles.*` i18n 命名空间疑似整体孤儿——另开审计（本批仅删两个范式键，未扩 scope）。
3. 非 owner 打开 public 范式详情页时编辑按钮仍显示（点击会被后端 owner-only 拒绝）——体验小瑕疵，前端可后续按 owner 隐藏。
4. ADR 0014 标 superseded 的文档收口（可与 Phase A 一并）。
