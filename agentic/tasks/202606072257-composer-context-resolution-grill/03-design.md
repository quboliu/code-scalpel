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

## 仍在 grilling 的问题

下一步需要确认依赖归属与测试保留面：

1. 共享 Module 是否可以直接依赖 `gorm.DB` 和 `internal/models`，把数据库查询视为 local-substitutable 依赖，用 SQLite/GORM 测试覆盖。
2. 候选列表 fetcher 是否保持现状，不并入本 Module；本 Module 只处理已提交的 `{kind,id,label}` 和 `/` command。
3. 现有 drawchat / agent / doccreation 的 resolver unit tests 是否迁移成 Module Interface 测试，旧浅测试在覆盖等价后删除。

当前倾向：1/2/3 都成立。原因是数据库查询当前都在同进程内，已有测试大量使用 GORM stand-in；候选菜单属于前端 registry 与已有列表端点，不是上下文解析；旧 resolver tests 若继续留在各 surface，会把 Implementation 差异永久化。

## 暂不设计内容

本阶段不定义具体 Go Interface、不决定包名、不写迁移切片。等依赖归属和测试保留面确认后，再进入实现顺序。
