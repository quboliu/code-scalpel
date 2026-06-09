# 05 交付总结与闭环

## 任务

深水大块 B（ADR 0013 数据模型统一）的**使能首切片**：把散落 30+ 处的资产属主/可见性读鉴权谓词全部 funnel 进 `pkg/api/access` 深模块，使 access 成为唯一、可审计、可单测的读鉴权关卡。

## 已完成（Slice 1，三段提交）

- **1a**（commit 68792c46）：Project 单对象读守卫 7 处 → `access.CanRead`（artifact/space/graph/generation/files/job×2）。
- **1b**（commit 078c5816）：access 加法扩展 `VisibleClauseCol`（表别名限定列）+ `VisibleScope`（GORM scope）；Project 列表谓词 14 处收口（observability×11 + doccreation×3）。
- **1c**（commit 7cdbdede）：system 系范式/技能列表谓词 14 处收口（DocumentTemplate/DiagramTemplate/Skill，含 t. 别名）跨 7 文件。

access 采用从 2 个 service 扩展到全部 Project/template/skill 读消费端。

## 关键决策（把关记录）

1. **有意决策反转**：#3（task 202606090211）曾结论"不大铺开改写其余 working service"。本任务在新上下文下反转——用户明确转向深水大块 + 解禁"数据可丢"消除迁移负担 + 复核实证同一读谓词手抄 30+ 处。但**只铺开 read-scope**，完全不碰 #3 警告的 per-asset mutate 防御语义（diagramparadigm System-defense 等），故与 #3 caution 不冲突。
2. **复核纠偏**：动手前一手复核 model 源码，确认 DocumentTemplate 的 `visibility=project` 档定义即死（无消费），留 slice 2 收敛；确认 Project.OwnerID 为值类型需取址。
3. **谓词等价论证**：`visibility = ?` ≡ `visibility IN (?)`（单元素 IN）；OR 交换律；GORM scope 与 Where 同为 AND 拼接各自加括号。已由 live 三态验证证实等价。

## 验证

- build/vet/gofmt/单测全绿。
- **live 三态症状验证全过**（真实 deployed endpoint）：owner 读自有 2xx / 非 owner 读私有 403 / 任意人读 public 2xx / system 行对所有人可见。详见 04。

## 高风险（P 级）附加

- **风险**：谓词等价写错→越权或误拒。已由 live 三态（含安全关键的"非 owner 被拒"方向）逐一证伪风险。
- **回滚**：纯等价重构无 schema/数据变更，`git revert` 对应 commit 即可，无残留状态。
- **灰度/监控**：读路径，无写副作用；可观察 403/200 比例无异常突变。本次为全量等价替换，无需分批。

## 闭环结论

**Slice 1 闭环。** access 已是 Project/template/skill 读鉴权的单一关卡，为后续 slice（2 可见性词表二元收敛 / 3 Document 两级 owner / 4 publish 指针 / 5 fork-reference 对称）铺平"改一处生效"的地基。

## 未完成 / 后续 slice（B 大块剩余）

- **Space 项目内共享谓词**（`project_id AND (visibility=project OR owner)`）形状不同，未收口，待单独评估。
- **Slice 2**：可见性词表二元收敛（system/private/public/project → private/public + owner=NULL=system）；DocumentTemplate "project" 档可废。
- **Slice 3**：Document 两级 owner（created_by + collection.owner）拆分。
- **Slice 4**：publish 指针形态统一（version_no int vs revision_id uuid）。
- **Slice 5**：fork/reference 双轨对称（Document reference 补快照兜底）。
