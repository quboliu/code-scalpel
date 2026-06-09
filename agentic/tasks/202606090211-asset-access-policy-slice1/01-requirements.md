# 01 需求分析

- Task ID: 202606090211-asset-access-policy-slice1
- 标题: 资产 owner-scoped 授权收敛 —— 有界首片（探针 + go/no-go）
- 日期: 2026-06-09
- 关联: 架构走查候选 #3；ADR 0013（统一资产 owner+visibility+fork，北极星）

## 背景与痛点
"owner ∪ 公开/系统"的读/list/mutate 授权谓词在 ~12 个 service 各自手写，变体不一（owner-only / owner-or-public / owner-or-system），是安全/一致性风险面 + 未来演进要改多处。composerctx 只收了 @ 引用路径，直接资产访问路径没收。

## 目标（本片）
立一个可 table-test 的 `pkg/api/access` 谓词深模块（CanRead/CanMutate/VisibleClause），先迁 2 个变体不同的 service（project=public / diagramparadigm=system）做**探针**，逐项等价；首片末作 **go/no-go**：模式成立才铺其余。

## 非目标
- 不动底层数据模型（三套各表统一是 ADR 0013 P 级 Phase 3+，远大于本片）。
- 不收 fork 状态机（另片，需 ≥2 fork 用户）。
- 不迁 label（纯 owner-only 无 public/fork，集中无收益）/ doccollection（两级 created_by+owner_id，最难，留后）。

## 验收
- AC-1 access 模块三变体（owner-only/owner-or-public/owner-or-system）table-test 通过。
- AC-2 project 读/list/mutate 迁移后行为逐项等价（谓词代数等价 + 全量回归绿）。
- AC-3 diagramparadigm list-scope 迁移等价。
- AC-4 不丢功能、不拍平变体（diagramparadigm mutate 的 System-defense 保留）。
