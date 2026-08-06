# 05 交付总结与闭环（含 go/no-go）

## 已完成
- 新增 `pkg/api/access`：CanRead/CanMutate/VisibleClause + table-test（三变体）。
- project 读/list/mutate 迁移到 access（谓词代数等价）。
- diagramparadigm list-scope 迁移到 VisibleClause(System)。
- build/vet/access 单测/全量 44 包回归全绿。

## go/no-go 评估（首片探针结论）—— 谨慎、偏 no-go-继续大铺
探针验证了 access 模块能干净吸收 owner-only / owner-or-public / owner-or-system 三变体的**读/list 谓词**。但 real-code 接触也暴露了"大铺开"的低性价比/高风险面：
1. **读/mutate 谓词本身很薄**（2-3 行）；集中价值主要是可审计 + 未来安全演进一处改，而非省代码。
2. **mutate/fork 有 per-asset 额外语义**（如 diagramparadigm System-defense；各自 fork 幂等/血缘/表不同）——通用化要么拍平（安全回退，禁止）要么保留额外检查（收敛打折）。
3. **真正的"三套各表"痛点在两级 owner（doccollection）与 publish 指针模型**，那是 ADR 0013 P 级数据模型统一，非代码层谓词收敛能解。

→ **建议**：access 模块作为**既成的共享谓词层保留并就地复用**（新 service / 新读路径直接用它，避免再生重复）；但**不建议现在大铺开**逐一改写其余 ~10 个 working service 的授权（薄收益 + P 级授权回归风险 + 边角语义保真成本）。真正的统一等 ADR 0013 P 级数据模型窗口。

## 未完成 / 延期（记账，非缺陷）
- 其余 service（doccollection 两级 / diagramset / skill / label 等）授权迁移：按需，新代码优先用 access。
- fork 状态机收敛：独立片（≥2 fork 用户）。
- 数据模型大一统：ADR 0013 P 级 Phase 3+。

## 闭环结论
本片闭环：access 谓词层落地 + 2 service 等价迁移验证；给出诚实 go/no-go（保留复用、不大铺）。架构走查候选 #3 的"代码层收敛"探针完成——结论是**价值有限、真正收益在 P 级数据模型**，与 ADR 0013/CONTEXT.md 既有判断一致。
