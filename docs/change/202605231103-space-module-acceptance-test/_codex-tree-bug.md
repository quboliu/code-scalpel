已确认是 `append` 时的值语义导致的树丢层级问题，和你怀疑的一致。

1. 因果证据（file:line）
- `SpaceNode.Children` 当前是值切片：`[]SpaceNode`  
  `[pkg/api/space/dto.go:23]( /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/dto.go#L23)`
- `buildTree` 用的是 `map[string]*SpaceNode` 存节点：`nodes := map[string]*SpaceNode{"": &root}`  
  `[pkg/api/space/service.go:933]( /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go#L933)`
- 构树时把 `*node` 值拷贝进父节点切片：`parent.Children = append(parent.Children, *node)`  
  `[pkg/api/space/service.go:969]( /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go#L969)`
- 排序/递归也是在 `node.Children` 上走指针参数递归：`sortChildren(&root)` 与 `sortChildren(&node.Children[i])`  
  `[pkg/api/space/service.go:971]( /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go#L971)`  
  `[pkg/api/space/service.go:982]( /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/pkg/api/space/service.go#L982)`

2. 一段 trace（说明为何只有 2 层）
输入路径集合（示例）：
- `root`（目录）
- `root/sub`（目录）
- `root/sub/file.md`（文件）

遍历顺序（`keys` 排序后）：
- `root`：
  - `parentPath=""`，`parent=&root`
  - 把 `*nodes["root"]` 拷贝进 `root.Children[0]`，此时 `Children=[]`
- `root/sub`：
  - `parentPath="root"`，`parent= &root.Children` 中的父节点（值对象）
  - 把 `*nodes["root/sub"]` 拷贝进父节点 `root.Children[1]`，此时该副本的 `Children=[]`
- `root/sub/file.md`：
  - `parentPath="root/sub"`，`parent=nodes["root/sub"]`（地图里真实指针）
  - 把文件拷贝进 `nodes["root/sub"].Children`
  - 但 `root.Children[1]` 仍是先前拷贝，不会同步变更 => 看起来 `root.children[0].children=[]`（你看到的现象）
  
这就是“值拷贝 + 后续改子节点”导致的经典父对象副本错位，不是排序问题。

3. 方案评估（A/B/C）
A. `Children []SpaceNode` 改为 `Children []*SpaceNode`（我推荐）
- 变更点：
  - `pkg/api/space/dto.go:23` 改类型
  - `pkg/api/space/service.go:969` 改成 `append(parent.Children, node)`（不再解引用）
  - `sortChildren` 的 comparator/递归按指针访问（`node.Children[i].Type` 仍可）
- 兼容性：JSON 形态仍是数组对象，不影响前端字段语义，通常不会改变响应协议（除了非空顺序行为由排序保证一致）。
- 改动最小、最直观，和现有结构匹配 `map[string]*SpaceNode`。

B. buildTree 内部指针构图 + 最终 deep-copy 值树
- 思路：引入 builder 节点（类似 files 模块），先完整构建指针树，再递归转为 `SpaceNode` 值返回。
- 优点：对外 DTO 可保持值树；构图更清晰。
- 成本：新增内部 builder 与转换函数，改动比 A 大 2-3 倍。

C. 两轮组装（先 build 关系再统一 append 副本）
- 可行：先建 `nodes`（含父子关系映射），“第二轮”再按父->子把 `*node` 在最后一次性展开到 `Children` 的值切片里。
- 优点：不改 DTO。
- 缺点：你仍需额外维护“子列表/构建次序”，等价复杂度不如 A 低，且容易再引入排序时机/重复遍历问题。

4. 是否还有同类 bug（space 包内范围检查）
- 在 `pkg/api/space` 里直接命中的联动模式主要只有这条：
  - `append(parent.Children, *node)`（值拷贝写入）与 `Children []SpaceNode` 同时出现。
- 其他 `map[string]` 用法在同目录里是更新逻辑/路径映射（非树构建）：`service.go:191,489,504,510,546,763`，未见同类“值副本丢子树”证据。
- 整体范围内未见第二处同类树构建 bug（本次 grep 结果见 `rg` 结果）。

5. 与 `sortChildren` 兼容性（service.go:975）
- 现在对值切片的递归是问题显化后阶段，不能修复丢失子树。
- A 改成指针后：  
  - `sortChildren` 保留递归结构，比较器只需按指针取字段，`sortChildren(node.Children[i])` 即可。  
- C（仍值树）时：`sortChildren` 可完全复用，仅在第二轮组装前保证树已完整即可。
- B（builder + copy）时：最终深拷贝阶段再排序即可，或复用现有 `sortChildren` 在最终值树上执行。

总体结论：方案 A 推荐 + 最小改动内核修复，直接把“树结构父子关系”统一为“树内节点共享同一实例引用”，从源头消除子节点追加到副本上的指针语义陷阱。
