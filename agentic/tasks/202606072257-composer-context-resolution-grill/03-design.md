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

## 仍在 grilling 的问题

下一步需要确认解析结果形态：

- 方案 A：Module 直接产出 prompt 文本片段，调用方把文本拼进 draw prompt / agent query / Plan goal。
- 方案 B：Module 产出结构化解析结果，包含 inline blocks、handle references、Plan field effects、command prompt、dropped references、budget metadata；各 Adapter 再渲染到自己的消费形态。

当前倾向是方案 B。原因是 Doc Workbench 并不消费纯文本，而是需要 Plan field effects；Draw 需要 inspector event；Cody 需要隐藏水合正文但保留用户可见 metadata。纯文本会把这些差异重新塞回调用方，Depth 不够。

## 暂不设计内容

本阶段不定义具体 Go Interface、不决定包名、不写迁移切片。等解析结果形态确认后，再进入依赖分类、Adapter 形态、测试保留面与实现顺序。
