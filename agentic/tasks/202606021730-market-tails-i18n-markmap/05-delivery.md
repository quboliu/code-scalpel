# 05 交付总结与闭环

task: 202606021730-market-tails-i18n-markmap

## 变更

集中清理图范式/Market 三处低风险遗留小尾巴：

1. **i18n**（`web/app/src/lib/i18n.tsx`）：补 `market.assets.type.diagram_paradigm`（图范式 / Diagram paradigms）与 `market.assets.kind.diagram_paradigm`（图范式 / Diagram paradigm），中英各一。此前 Market 筛选条显示原始 key。

2. **Market 图范式纳入 system**（`pkg/api/market/service.go`）：`listPublicDiagramParadigms` 谓词由 `visibility='public'` 改为 `visibility IN ('public','system')`，并去掉原 TODO 注释。与 `listPublicSkills`（system skill 上架）、`ForkParadigm`（允许 fork public/system）、`diagramset.publicScopeWhere`（builtin 上架）一致——平台 seed 的 system 图范式作为平台持有 public 资产应可被社区浏览/fork。

3. **markmap 引擎 skill**（`internal/bootstrap/seed_engine_skills.go` + 测试）：新增 `draw-engine-markmap`（visibility=system，target_type=draw，config `{"engine":"markmap"}`），机械 how-to 覆盖 Markdown 层级映射、节点精简、行内 Markdown 边界、能力边界；引擎 skill 总数 6→7，单测 count/slug 列表同步更新。

无 schema 变更、无数据迁移。seed 走 upsertSystemSkill 幂等（by slug，重启自动补 markmap）。

## 闭环验收

- ✅ go build market + bootstrap OK；引擎 skill 单测通过（7 个）；tsc 0 错误。
- ✅ live 部署 + 症状级验证全过（详见 04-verification.md）：markmap skill 入库 system、引擎 skill 7 个、market all 170→171（markmap 上架印证）、i18n 标签无 raw key、0 console error、数据恢复 141/45 基线。
- ✅ 顺手清理上一个 session 遗留的 1 张 fork 测试图（恢复 141 builtin 基线）。

## 状态

**已闭环上线。**
