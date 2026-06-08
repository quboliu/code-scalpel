# 03 方案设计

## 已确认约束

1. **版本化范式引用使用版本 id**
   - `@writing_paradigm` 等版本化范式的 canonical id 是版本 id，例如 `document_template_versions.id`。
   - 旧 template id 只作为兼容输入处理，不能继续作为新调用面的主语义。

2. **Fork-first 允许平台资源例外**
   - `@` 引用继续坚持 owner-scoped + Fork-first。
   - 平台 `system` Skill / writing paradigm / diagram paradigm 与 builtin DiagramSet 是例外，可直接引用。
   - 第三方 public 资产仍必须先 Fork，不能直接作为 Composer Context Resolution 的 Reference 指针。

3. **后端共享 Module 是 Seam**
   - Composer Context Resolution 的 Seam 放在后端共享 Module。
   - 前端 Composer 仍只负责候选、chip、结构化 `{kind,id,label}` 负载。
   - `drawchat`、Cody / code-agent、Doc Workbench 都只做 Adapter，不再各自解释 `kind/id`、可见性、预算或命令 Skill prompt。

4. **解析结果必须结构化**
   - Composer Context Resolution 不直接产出单一 prompt 文本。
   - Module 产出结构化解析结果，至少能表达 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata。
   - 各 Adapter 再把结构化结果渲染成 draw prompt / agent query / Doc Workbench Plan 字段。

5. **依赖归属与测试保留面**
   - 共享 Module 可以直接依赖 `gorm.DB` 和 `internal/models`，数据库查询按 local-substitutable 依赖处理，用 SQLite/GORM 测试覆盖。
   - 候选列表 fetcher 保持现状，不并入 Composer Context Resolution；本 Module 只处理已提交的 `{kind,id,label}` 与 `/` command。
   - 现有 drawchat / agent / doccreation 的 resolver unit tests 迁移成 Module Interface 测试，覆盖等价后删除旧浅测试。

## 仍在 grilling 的问题

下一步需要确认实现切片顺序：

1. 先建立共享 Module 和 Module Interface 测试，但暂不迁 surface 调用。
2. 再迁 Cody / code-agent，因为它们已经在 `pkg/agent` 内有最完整的 resolver 语义，且不需要 Draw SSE inspector 兼容。
3. 然后迁 Draw，把 inspector event 留在 Draw Adapter 中，只从结构化结果派生 `resolve_reference` 事件。
4. 最后迁 Doc Workbench，把结构化结果中的 Plan field effects 接回 `CreatePlanRequest`，保留原 Plan 校验链。

当前倾向：按 1→2→3→4 迁移。原因是先测试后迁调用可以锁住行为；Cody / code-agent 是当前语义最全的 Implementation，适合作为源；Draw 和 Doc 都有特殊 Adapter 行为，后迁更稳。

## 暂不设计内容

本阶段不定义具体 Go Interface、不决定包名。等实现切片顺序确认后，再进入完整任务文档与代码实施。
