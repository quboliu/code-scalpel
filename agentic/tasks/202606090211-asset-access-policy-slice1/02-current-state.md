# 02 现状分析（等价基线）

逐行抠出的真实谓词（迁移前后必须对等）：

| service | 读 CanRead | 改 CanMutate | list scope | shared marker |
| --- | --- | --- | --- | --- |
| project | `OwnerID!=user && Visibility!=Public → 拒`（GetByID:58） | `OwnerID!=user → 拒`（Update:117/Delete:158） | `owner_id=? OR visibility=?`(Public) 或 `owner_id=?`（List:82/85） | Visibility==Public |
| diagramparadigm | 查询内嵌 `visibility=System OR owner_id=?`（findVisible:52 / list:161 / bind:70 含 Public） | findMutable:95-100 = `Visibility==System→拒` **且** `OwnerID==nil||*OwnerID!=user→拒` | 同读 | Visibility==System |
| label | 全 `owner_id=?` 内嵌查询（无 in-memory check） | owner_id 内嵌 | `owner_id=?` | 无（owner-only） |

## 关键发现（real-code 接触修正了高层扫描）
1. **列约定一致**：project / diagramparadigm（及多数）读路径都用 `owner_id` + `visibility` 列，仅 shared 枚举值不同（Public vs System）→ `VisibleClause(actor, sharedVal...)` 可干净吸收。
2. **mutate 有 per-asset 额外防御**：diagramparadigm mutate = "owner **且** 非 System"，比通用 `CanMutate`(owner) 多一层 System-defense。**绝不能拍平**（拍平 = 理论上 System+owned 边角被允许改 = 安全回退）。→ 保留 System 检查显式在 service。
3. **label 无收益**：纯 owner-only、无 public/fork，迁移只增间接，剔出。
4. **doccollection 两级**（created_by + collection.owner_id）：真正的"三套各表"难点，留后片。
5. **fork 状态机**（public/system + 幂等 + 血缘）：chunky 且 ≥2 用户（diagramparadigm/diagramset），留独立片。

→ 结论：本片只收"列约定一致、变体可参数化"的读/list 谓词（清晰等价），mutate 仅 project（清晰）；diagramparadigm mutate 因 System-defense 留原处（记账）。
