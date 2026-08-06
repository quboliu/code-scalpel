# 01 需求分析

task: 202606021730-market-tails-i18n-markmap
级别: S（多处低风险小尾巴，集中清理）

## 背景

资产平台 + 图范式特性闭环上线后，遗留三处低风险小尾巴（见 memory project-studio-creation-home「待办/小尾巴」与图范式 S4 收尾记录）：

1. Market 筛选条 `market.assets.type.diagram_paradigm` 缺 i18n 文案，前端显示原始 key。
2. system 图范式被 Market 列表谓词排除（只列 `visibility='public'`），与 system skill 上架、图范式 fork 允许 public/system 的行为不一致——平台 seed 的 system 图范式在社区不可见。
3. 7 个受支持绘图引擎中，markmap 未 seed 引擎 skill（只 seed 了 6 个），裸画 markmap 思维导图缺机械层指导。

## 目标

- 补齐 `market.assets.type.diagram_paradigm` 与 `market.assets.kind.diagram_paradigm` 中英文案。
- Market 图范式列表纳入 system 可见性（与 listPublicSkills、ForkParadigm 对齐）。
- seed `draw-engine-markmap` 引擎 skill（system 可见性，机械 how-to）。

## 非目标

- 不改图范式/skill 数据模型。
- 不做跨引擎 fork 重锚（未来）。
- 不动其它资产类型 Market 谓词。

## 用户故事

- 作为社区浏览者，在 `/market` 选「图范式」筛选时看到正确的中文/英文标签，而非 `market.assets.type.diagram_paradigm` 原始 key。
- 作为社区浏览者，能在 Market 看到平台预置的 system 图范式并 fork（此前只有用户 public 范式可见）。
- 作为 Draw Agent，画 markmap 思维导图时能拿到 markmap 引擎 skill 的机械指导（层级映射、节点精简、能力边界）。

## 影响范围

- 前端 `web/app/src/lib/i18n.tsx`（纯文案新增）。
- 后端 `pkg/api/market/service.go`（图范式列表谓词）。
- 后端 `internal/bootstrap/seed_engine_skills.go` + 测试（新增 1 个引擎 skill，seed 幂等 upsert）。

## 约束

- 文案中英对齐，命名与既有 `type.*`/`kind.*` 一致。
- seed 必须幂等（upsertSystemSkill by slug，重启自动补）。

## 风险

- 低。i18n 纯新增；market 谓词扩大为 IN(public,system) 仅多列平台资产，不泄漏私有；seed 新增 slug 不影响既有 6 个。

## 验收

- `/market?type=diagram_paradigm` 筛选标签显示「图范式 / Diagram paradigms」。
- Market 图范式列表含 system 范式（若库中已 seed）。
- skills 表存在 `draw-engine-markmap`（visibility=system）。
- go build + 引擎 skill 单测 + tsc 全绿；live 部署后症状级验证通过。
