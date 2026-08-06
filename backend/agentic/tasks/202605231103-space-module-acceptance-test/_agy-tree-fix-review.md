I will wait for the search task to complete to locate the codebase.
Q1. 方案 A 是否会破坏 JSON 序列化输出格式（前端 SpaceNode[] 接口）？给 Go 语言 spec 引用即可。
**答**：不会破坏。Go 语言标准库 `encoding/json` 规范明确指出：“指针类型编码为它们所指向的值”（*"Pointer values encode as the value pointed to"*）。因此 `[]*SpaceNode` 与 `[]SpaceNode` 在序列化后输出的 JSON 格式和层级完全一致。

Q2. 还有没有其它 Space 包内代码访问 SpaceNode.Children 字段？grep 给 file:line。
**答**：除了 `dto.go:23` 的结构体字段声明外，所有访问均集中在 `service.go` 内：
- `pkg/api/space/service.go:969`（将节点追加至父节点）
- `pkg/api/space/service.go:976, 977, 978, 980, 982, 983`（`sortChildren` 函数中的排序与递归遍历）

Q3. 修法是否真的覆盖所有故障路径？还是只是治标？
**答**：是彻底的治本。Go 中构建动态深层树必须使用指针（`*SpaceNode`）来保持引用一致性。原有的值复制会导致 `append` 时拷贝结构体，使得后续深层子节点的追加无法传导更新到已拷贝到父/祖父切片中的副本上，换用指针完美规避了这种值复制失效。
