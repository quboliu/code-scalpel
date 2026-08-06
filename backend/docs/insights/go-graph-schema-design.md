# Go 代码知识图谱：完整图 Schema 设计

---

## 目录

1. [可提取的对象完整清单](#1-可提取的对象完整清单)
2. [可提取的关系完整清单](#2-可提取的关系完整清单)
3. [图数据库 Schema 设计](#3-图数据库-schema-设计)
4. [Schema 迁移策略](#4-schema-迁移策略)
5. [版本化与增量更新设计](#5-版本化与增量更新设计)
6. [基于图数据库的功能与能力设计](#6-基于图数据库的功能与能力设计)
7. [应用场景](#7-应用场景)

---

## 1. 可提取的对象完整清单

### 1.1 信息来源总览

Go 源码分析的信息分三层获取：

| 层级 | 来源包 | 提供什么 |
|------|--------|----------|
| 语法层 | `go/ast` + `go/token` | AST 节点、注释/文档、源码位置（行列号、文件路径）、声明结构、构建约束 |
| 类型层 | `go/types`（由 `go/packages` 驱动） | 类型检查结果、命名对象、作用域、类型关系、泛型信息、方法集、接口满足性 |
| 语义层 | `golang.org/x/tools/go/ssa` + `go/callgraph` | SSA 中间表示、控制流图、调用图、数据流、闭包捕获、并发操作 |

### 1.2 对象类型完整枚举

根据 [Go 语言规范](https://go.dev/ref/spec) 中定义的所有声明类型和类型系统，结合 `go/types`、`go/ssa` 的提取能力，以下为**完整的**可建模代码实体清单：

#### A. 代码组织实体

| 对象类型 | 来源 | 提取方式 | 说明 |
|----------|------|----------|------|
| **Module** | `packages.Package.Module` | `Module.Path`, `Module.Version`, `Module.Dir` | Go Module，一个仓库可能有多个 module |
| **Package** | `go/types` → `types.Package` | `Scope().Names()` 遍历 | Go 包，代码组织的基本单位 |
| **File** | `go/ast` → `ast.File` | `packages.Package.Syntax` 或 `CompiledGoFiles` | 源文件，包含声明、导入、注释 |

#### B. 类型实体

| 对象类型 | 来源 | 提取方式 | 说明 |
|----------|------|----------|------|
| **Struct** | `go/types` → `types.TypeName` + `types.Struct` | `scope.Lookup()` → 判断 `Underlying()` | 结构体定义，Go spec §Struct types |
| **Interface** | `go/types` → `types.TypeName` + `types.Interface` | 同上 | 接口定义，包括基本接口和通用接口（含类型约束），Go spec §Interface types |
| **TypeAlias** | `go/types` → `types.TypeName` + `types.Alias` | `obj.IsAlias()` 或 `types.Alias` 检查 | 类型别名（`type X = Y`），Go 1.9+，Go 1.24 支持泛型别名 |
| **NamedType** | `go/types` → `types.TypeName` + `types.Named` | 非 struct/interface 的命名类型 | 类型定义（`type X int`），底层可以是 basic/slice/map/chan/func/array 等 |

#### C. 成员实体

| 对象类型 | 来源 | 提取方式 | 说明 |
|----------|------|----------|------|
| **Function** | `go/types` → `types.Func` | `scope.Lookup(name).(*types.Func)` 且无 receiver | 包级函数，包括泛型函数 |
| **Method** | `go/types` → `types.Named.Method(i)` | `named.NumMethods()` 遍历，或 `MethodSet` | 类型绑定的方法，Go spec §Method declarations |
| **Field** | `go/types` → `types.Struct.Field(i)` | `st.NumFields()` 遍历 | 结构体字段，包括嵌入字段（promoted fields 的来源） |
| **Variable** | `go/types` → `types.Var` | `scope.Lookup(name).(*types.Var)` | 包级变量 |
| **Constant** | `go/types` → `types.Const` | `scope.Lookup(name).(*types.Const)` | 包级常量，可提取 `Val()` 常量值和 `iota` 信息 |
| **Parameter** | `go/types` → `types.Signature.Params()` | `sig.Params().At(i)` | 函数/方法参数，包括可变参数（variadic） |
| **Result** | `go/types` → `types.Signature.Results()` | `sig.Results().At(i)` | 函数/方法返回值 |

#### D. 控制流实体

| 对象类型 | 来源 | 提取方式 | 说明 |
|----------|------|----------|------|
| **BasicBlock** | `go/ssa` → `ssa.BasicBlock` | `fn.Blocks` 遍历 | CFG 基本块，包含 SSA 指令序列 |

#### E. 泛型相关实体

| 对象类型 | 来源 | 提取方式 | 说明 |
|----------|------|----------|------|
| **TypeParam** | `go/types` → `types.TypeParam` | `named.TypeParams().At(i)` 或 `sig.TypeParams().At(i)` | 泛型类型参数（`[T any]` 中的 `T`），Go 1.18+ |

### 1.3 每种对象可提取的属性

#### Package

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `types.Package.Name()` | string | 包名 |
| `path` | `types.Package.Path()` | string | 导入路径 |
| `doc` | `ast.File.Doc.Text()` | string | 包文档（从第一个文件的 doc comment 提取） |
| `file_count` | `len(pkg.CompiledGoFiles)` | int | 源文件数量 |
| `is_main` | `pkg.Name() == "main"` | bool | 是否为主包 |

#### File

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `path` | `pkg.CompiledGoFiles[i]` | string | 文件路径（相对项目根目录） |
| `package_name` | `ast.File.Name.Name` | string | 文件所属包名 |
| `line_count` | `fset.File().LineCount()` | int | 总行数 |
| `has_tests` | 文件名以 `_test.go` 结尾 | bool | 是否为测试文件 |
| `build_constraint` | `ast.File` 头部 `//go:build` 注释 | string | 构建约束（Go spec §Build constraints） |
| `has_init` | 遍历 `ast.File.Decls` 检查 init 函数 | bool | 是否包含 init 函数 |

#### Struct

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `obj.Name()` | string | 类型名 |
| `qualified_name` | `pkg.Path() + "." + name` | string | 完全限定名 |
| `file` | `fset.Position(obj.Pos()).Filename` | string | 定义所在文件 |
| `start_line` | `fset.Position(obj.Pos()).Line` | int | 起始行号 |
| `end_line` | AST `TypeSpec.End()` | int | 结束行号 |
| `exported` | `obj.Exported()` | bool | 是否导出（首字母大写，Go spec §Exported identifiers） |
| `field_count` | `st.NumFields()` | int | 字段数 |
| `method_count` | `named.NumMethods()` | int | 方法数（含 promoted 方法需用 MethodSet） |
| `doc` | `ast.GenDecl.Doc.Text()` 或 `ast.TypeSpec.Doc.Text()` | string | 文档注释 |
| `has_type_params` | `named.TypeParams().Len() > 0` | bool | 是否泛型类型 |

#### Interface

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `obj.Name()` | string | 接口名 |
| `qualified_name` | 同上 | string | 完全限定名 |
| `file`, `start_line`, `end_line` | 同上 | | 位置信息 |
| `exported` | `obj.Exported()` | bool | 是否导出 |
| `method_count` | `iface.NumMethods()` | int | 方法总数（含嵌入方法） |
| `explicit_method_count` | `iface.NumExplicitMethods()` | int | 显式声明的方法数 |
| `embedded_count` | `iface.NumEmbeddeds()` | int | 嵌入的类型/接口数 |
| `is_empty` | `iface.Empty()` | bool | 是否空接口（等价 `any`） |
| `is_comparable` | `iface.IsComparable()` | bool | 是否包含 comparable 约束 |
| `is_basic` | 无类型元素（只有方法） | bool | 是否基本接口（可用作值类型），Go spec §General interfaces |
| `doc` | AST | string | 文档注释 |

#### Function / Method

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `fn.Name()` | string | 函数名 |
| `qualified_name` | `fn.FullName()` | string | 完全限定名 |
| `signature` | `sig.String()` | string | 签名字符串 |
| `receiver` | `sig.Recv().Type().String()` | string | 接收者类型（仅 Method），Go spec §Method declarations |
| `receiver_is_pointer` | `sig.Recv()` 是 `*T` | bool | 接收者是否为指针（影响方法集，Go spec §Method sets） |
| `file`, `start_line`, `end_line` | 位置信息 | | |
| `exported` | `fn.Exported()` | bool | 是否导出 |
| `is_variadic` | `sig.Variadic()` | bool | 是否可变参数（Go spec §Passing arguments to ... parameters） |
| `param_count` | `sig.Params().Len()` | int | 参数数量 |
| `result_count` | `sig.Results().Len()` | int | 返回值数量 |
| `complexity` | CFG 提取 | int | 圈复杂度 |
| `has_type_params` | `sig.TypeParams().Len() > 0` | bool | 是否泛型函数 |
| `is_init` | `name == "init"` | bool | 是否 init 函数（Go spec §Package initialization） |
| `is_synthetic` | `ssaFn.Synthetic != ""` | bool | 是否编译器生成（wrapper 等） |
| `doc` | AST | string | 文档注释 |

#### Field

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `field.Name()` | string | 字段名 |
| `type_name` | `field.Type().String()` | string | 字段类型字符串 |
| `exported` | `field.Exported()` | bool | 是否导出 |
| `embedded` | `field.Embedded()` | bool | 是否嵌入字段（Go spec §Struct types: embedded fields） |
| `tag` | `st.Tag(i)` | string | 结构体标签（Go spec §Struct types: tags） |
| `file`, `start_line` | 位置信息 | | |

#### Variable

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `v.Name()` | string | 变量名 |
| `type_name` | `v.Type().String()` | string | 变量类型 |
| `exported` | `v.Exported()` | bool | 是否导出 |
| `file`, `start_line` | 位置信息 | | |

#### Constant

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `c.Name()` | string | 常量名 |
| `type_name` | `c.Type().String()` | string | 常量类型 |
| `value` | `c.Val().ExactString()` | string | 常量值 |
| `exported` | `c.Exported()` | bool | 是否导出 |
| `is_iota` | 检查 const 块中的 iota 使用 | bool | 是否使用 iota（Go spec §Iota） |
| `iota_value` | iota 在 const 块中的序号 | int | iota 值 |
| `file`, `start_line` | 位置信息 | | |

#### Parameter / Result

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `v.Name()` | string | 参数名（可能为空） |
| `type_name` | `v.Type().String()` | string | 参数类型 |
| `index` | 遍历时的索引 | int | 参数位置序号 |
| `is_variadic` | 仅最后一个参数且 `sig.Variadic()` | bool | 是否可变参数 |

#### BasicBlock

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `index` | `block.Index` | int | 块在函数内的序号 |
| `comment` | `block.Comment` 或指令摘要 | string | 块描述 |
| `is_entry` | `index == 0` | bool | 是否入口块 |
| `is_exit` | `len(block.Succs) == 0` | bool | 是否出口块 |
| `instruction_count` | `len(block.Instrs)` | int | 指令数量 |

#### TypeParam

| 属性 | 来源 | 类型 | 说明 |
|------|------|------|------|
| `name` | `tp.Obj().Name()` | string | 类型参数名 |
| `index` | `tp.Index()` | int | 在类型参数列表中的位置 |
| `constraint` | `tp.Constraint().String()` | string | 约束类型字符串 |

---

## 2. 可提取的关系完整清单

### 2.1 结构关系（从类型系统直接获取）

| 关系 | 方向 | 来源 | 提取方式 |
|------|------|------|----------|
| **CONTAINS** | Package → File | `go/packages` | `pkg.CompiledGoFiles` |
| **CONTAINS** | Package → Function/Variable/Constant/Type | `go/types` | `scope.Lookup()` |
| **CONTAINS** | Struct → Field | `go/types` | `st.NumFields()` / `st.Field(i)` |
| **CONTAINS** | Function/Method → BasicBlock | `go/ssa` | `fn.Blocks` |
| **CONTAINS** | Function/Method → Parameter | `go/types` | `sig.Params().At(i)` |
| **CONTAINS** | Function/Method → Result | `go/types` | `sig.Results().At(i)` |
| **DECLARES** | File → Function/Struct/Interface/Variable/Constant | `go/ast` | 遍历 `ast.File.Decls` |
| **DEFINES** | Struct/Interface/NamedType → Method | `go/types` | `named.Method(i)` |

### 2.2 依赖关系

| 关系 | 方向 | 来源 | 提取方式 |
|------|------|------|----------|
| **IMPORTS** | Package → Package | `go/packages` | `pkg.Imports` map |
| **IMPORTS** | File → Package | `go/ast` | `ast.File.Imports` → 每个 `ImportSpec` |

### 2.3 类型关系

| 关系 | 方向 | 来源 | 提取方式 |
|------|------|------|----------|
| **IMPLEMENTS** | Struct/NamedType → Interface | `go/types` | `types.Implements(T, iface)`，Go spec §Interface types: 隐式实现 |
| **EMBEDS** | Struct → Struct/Interface | `go/types` | `field.Embedded()` 为 true 时 |
| **EMBEDS** | Interface → Interface | `go/types` | `iface.EmbeddedType(i)` |
| **PROMOTES** | Struct → Method/Field | `go/types` | 通过 `types.MethodSet` 对比 `named.NumMethods()` 与完整方法集差异获取 promoted 方法；对于 promoted 字段，通过 `types.LookupFieldOrMethod` 的 `index []int` 判断深度 > 0 |
| **ALIASES** | TypeAlias → 目标类型节点 | `go/types` | `alias.Rhs()` 获取 RHS 类型 |
| **UNDERLYING** | NamedType → 底层类型描述 | `go/types` | `named.Underlying()`，用于自定义类型到底层类型的关系 |
| **ACCEPTS** | Function/Method → 参数类型节点 | `go/types` | `sig.Params().At(i).Type()` 解析到命名类型 |
| **RETURNS** | Function/Method → 返回类型节点 | `go/types` | `sig.Results().At(i).Type()` 解析到命名类型 |
| **FIELD_OF_TYPE** | Field → 字段类型节点 | `go/types` | `field.Type()` 解析到命名类型 |
| **CONSTRAINS** | TypeParam → 约束 Interface | `go/types` | `tp.Constraint()` 解析到接口 |
| **TYPE_PARAM_OF** | TypeParam → 所属 Struct/Function | `go/types` | `named.TypeParams()` 或 `sig.TypeParams()` |
| **CONVERTS_TO** | Function/Method → 目标类型节点 | `go/ssa` | `ssa.Convert`、`ssa.ChangeType`、`ssa.MakeInterface` 指令 |

### 2.4 调用与数据流关系（从 SSA 获取）

| 关系 | 方向 | 来源 | 提取方式 |
|------|------|------|----------|
| **CALLS** | Function/Method → Function/Method | `go/callgraph` | 调用图边 |
| **READS** | Function/Method → Field/Variable | `go/ssa` | `FieldAddr` + referrers / `UnOp` 读 Global / `ssa.Lookup`（map 读） |
| **WRITES** | Function/Method → Field/Variable | `go/ssa` | `FieldAddr` + `Store` / `Store` to Global / `ssa.MapUpdate`（map 写） |
| **INSTANTIATES** | Function/Method → Struct/NamedType | `go/ssa` | `ssa.Alloc` (heap=true) 分析，类型为命名类型时 |
| **SENDS_TO** | Function/Method → Variable（channel 类型） | `go/ssa` | `ssa.Send` 指令 |
| **RECEIVES_FROM** | Function/Method → Variable（channel 类型） | `go/ssa` | `ssa.UnOp` (Op == `<-`) |
| **CAPTURES** | Function → Variable/Field（闭包捕获） | `go/ssa` | `fn.FreeVars` |
| **LAUNCHES** | Function/Method → Function/Method（go 协程） | `go/ssa` | `ssa.Go` 指令，Go spec §Go statements |
| **DEFERS** | Function/Method → Function/Method | `go/ssa` | `ssa.Defer` 指令，Go spec §Defer statements |
| **TYPE_ASSERTS** | Function/Method → Interface/Struct/NamedType | `go/ssa` | `ssa.TypeAssert` 指令，Go spec §Type assertions |
| **SELECTS** | Function/Method → Variable（channel） | `go/ssa` | `ssa.Select` 指令，Go spec §Select statements |
| **PANICS_WITH** | Function/Method → 类型节点 | `go/ssa` | `ssa.Panic` 指令 |

### 2.5 控制流关系

| 关系 | 方向 | 来源 | 提取方式 |
|------|------|------|----------|
| **CFG_NEXT** | BasicBlock → BasicBlock | `go/ssa` | `block.Succs`，非条件跳转 |
| **CFG_TRUE** | BasicBlock → BasicBlock | `go/ssa` | `block.Succs[0]`，条件分支为真 |
| **CFG_FALSE** | BasicBlock → BasicBlock | `go/ssa` | `block.Succs[1]`，条件分支为假 |

### 2.6 当前已实现 vs 需要新增

| 关系类型 | 当前状态 | 优先级 |
|----------|----------|--------|
| CONTAINS (pkg→func/struct/method/field) | ✅ 已实现 | - |
| CONTAINS (pkg→file) | ❌ 缺失 | P0 |
| CONTAINS (func→param/result) | ❌ 缺失 | P1 |
| CONTAINS (func→basicblock) | ✅ 已实现 | - |
| DECLARES (file→声明) | ❌ 缺失 | P1 |
| DEFINES (type→method) | ✅ 已实现 | - |
| IMPORTS (pkg→pkg) | ❌ 缺失 | P0 |
| IMPORTS (file→pkg) | ❌ 缺失 | P1 |
| IMPLEMENTS | ❌ 缺失 | P0 |
| EMBEDS (struct→type) | ⚠️ 仅同包 | P0 |
| EMBEDS (interface→interface) | ❌ 缺失 | P1 |
| PROMOTES | ❌ 缺失 | P1 |
| ALIASES | ❌ 缺失 | P2 |
| UNDERLYING | ❌ 缺失 | P2 |
| ACCEPTS | ❌ 缺失 | P1 |
| RETURNS | ❌ 缺失 | P1 |
| FIELD_OF_TYPE | ❌ 缺失 | P2 |
| CONVERTS_TO | ❌ 缺失 | P2 |
| CALLS | ✅ 已实现 | - |
| READS / WRITES | ✅ 已实现（仅 FieldAddr/Global，缺 Map） | P1 补全 |
| INSTANTIATES | ❌ 缺失 | P2 |
| SENDS_TO / RECEIVES_FROM / SELECTS | ❌ 缺失 | P2 |
| CAPTURES | ❌ 缺失 | P2 |
| LAUNCHES | ❌ 缺失 | P1 |
| DEFERS | ❌ 缺失 | P2 |
| TYPE_ASSERTS | ❌ 缺失 | P2 |
| CONSTRAINS / TYPE_PARAM_OF | ❌ 缺失 | P2 |
| PANICS_WITH | ❌ 缺失 | P3 |
| CFG_NEXT/TRUE/FALSE | ✅ 已实现 | - |
| pkg→variable/constant | ❌ 缺失 | P0 |

---

## 3. 图数据库 Schema 设计

### 3.1 设计原则

1. **完整性**：所有可提取的代码实体和关系必须有对应的 schema 定义
2. **一致性**：节点 ID 生成规则统一、可预测、跨版本稳定
3. **多版本共存**：同一项目的不同版本可以并存于图中，支持历史回溯和版本对比
4. **查询效率**：索引设计覆盖高频查询模式，日常查询不需要复杂的时间过滤
5. **可扩展**：新增节点/边类型不需要迁移已有数据

### 3.2 节点 Label 体系

所有节点携带公共 label `Entity`，加上具体类型 label：

```
Entity (公共 label)
├── Module
├── Package
├── File
├── Struct
├── Interface
├── NamedType        (非 struct/interface 的命名类型，如 type Duration int64)
├── TypeAlias
├── Function
├── Method
├── Field
├── Variable
├── Constant
├── Parameter
├── Result
├── BasicBlock
└── TypeParam
```

与当前实现对比，**新增**了：`Module`、`NamedType`、`Result`、`TypeParam`，并确保 `File`、`Variable`、`Constant`、`Parameter` 都由解析器实际生成。

### 3.3 节点公共属性

所有 `Entity` 节点都具有以下公共属性：

| 属性名 | 类型 | 说明 | 索引 |
|--------|------|------|------|
| `id` | string | 全局唯一标识符（见 3.4 ID 生成规则） | ✅ 复合索引 |
| `project_id` | string | 项目 UUID | ✅ 复合索引 |
| `snapshot_id` | string | 版本快照 ID（见第 5 节版本化设计） | ✅ 复合索引 |
| `name` | string | 短名称 | |
| `qualified_name` | string | 完全限定名 | ✅ |
| `file` | string | 所在文件路径（相对项目根目录） | |
| `start_line` | int | 起始行号 | |
| `end_line` | int | 结束行号 | |
| `start_column` | int | 起始列号 | |
| `exported` | bool | 是否导出 | |
| `doc` | string | 文档注释 | |
| `content_hash` | string | 内容指纹（用于增量更新变更检测，见第 5 节） | |

### 3.4 节点 ID 生成规则

ID 必须满足：**跨版本稳定**（同一代码实体在不同版本中保持相同 ID）、**全局唯一**、**可预测**。

```
Module:     module:{module_path}
Package:    pkg:{package_path}
File:       file:{package_path}/{filename}
Struct:     struct:{package_path}.{TypeName}
Interface:  interface:{package_path}.{TypeName}
NamedType:  type:{package_path}.{TypeName}
TypeAlias:  alias:{package_path}.{TypeName}
Function:   func:{package_path}.{FuncName}
Method:     method:{package_path}.{RecvType}.{MethodName}
Field:      field:{package_path}.{StructName}.{FieldName}
Variable:   var:{package_path}.{VarName}
Constant:   const:{package_path}.{ConstName}
Parameter:  param:{func/method ID}:{index}
Result:     result:{func/method ID}:{index}
BasicBlock: bb:{func/method ID}:{block_index}
TypeParam:  typeparam:{package_path}.{TypeName}:{index}
```

ID 基于**包路径 + 名称**生成，不依赖文件路径或行号，确保代码重构（移动代码位置）后 ID 保持稳定。

### 3.5 边类型完整定义

#### 结构关系边

| 边类型 | 源 → 目标 | 属性 | 说明 |
|--------|-----------|------|------|
| `CONTAINS` | Package → File | | 包包含源文件 |
| `CONTAINS` | Package → Function/Variable/Constant/Type | | 包包含顶级声明 |
| `CONTAINS` | Struct → Field | | 结构体包含字段 |
| `CONTAINS` | Function/Method → BasicBlock | | 函数包含基本块 |
| `CONTAINS` | Function/Method → Parameter | `index: int` | 函数包含参数 |
| `CONTAINS` | Function/Method → Result | `index: int` | 函数包含返回值 |
| `DECLARES` | File → Function/Struct/Interface/Variable/Constant | | 文件声明了某个实体 |
| `DEFINES` | Struct/Interface/NamedType → Method | | 类型定义了方法 |

#### 依赖关系边

| 边类型 | 源 → 目标 | 属性 | 说明 |
|--------|-----------|------|------|
| `IMPORTS` | Package → Package | `alias: string` | 包级导入依赖 |
| `IMPORTS` | File → Package | `alias: string`, `position: string` | 文件级导入（更细粒度） |

#### 类型关系边

| 边类型 | 源 → 目标 | 属性 | 说明 |
|--------|-----------|------|------|
| `IMPLEMENTS` | Struct/NamedType → Interface | `via_pointer: bool` | 类型实现接口（Go 隐式实现） |
| `EMBEDS` | Struct → Struct/Interface | | 结构体嵌入类型 |
| `EMBEDS` | Interface → Interface | | 接口嵌入接口 |
| `PROMOTES` | Struct → Method/Field | `from: string`（来源嵌入字段名） | 通过嵌入提升的方法/字段 |
| `ALIASES` | TypeAlias → Struct/Interface/NamedType | | 类型别名指向 |
| `UNDERLYING` | NamedType → 描述 | `kind: string` | 命名类型的底层类型种类（basic/slice/map/chan/func 等） |
| `ACCEPTS` | Function/Method → Struct/Interface/NamedType | `param_index: int`, `param_name: string` | 参数类型引用 |
| `RETURNS` | Function/Method → Struct/Interface/NamedType | `result_index: int` | 返回类型引用 |
| `FIELD_OF_TYPE` | Field → Struct/Interface/NamedType | | 字段类型引用 |
| `CONSTRAINS` | TypeParam → Interface | | 泛型约束 |
| `TYPE_PARAM_OF` | TypeParam → Struct/Function | | 类型参数属于 |
| `CONVERTS_TO` | Function/Method → 类型节点 | `position: string` | 类型转换 |

#### 调用与数据流边

| 边类型 | 源 → 目标 | 属性 | 说明 |
|--------|-----------|------|------|
| `CALLS` | Function/Method → Function/Method | `position: string`, `is_static: bool` | 函数调用 |
| `READS` | Function/Method → Field/Variable | | 读取字段/变量 |
| `WRITES` | Function/Method → Field/Variable | | 写入字段/变量 |
| `INSTANTIATES` | Function/Method → Struct/NamedType | `position: string` | 创建类型实例 |
| `SENDS_TO` | Function/Method → Variable | | 向 channel 发送 |
| `RECEIVES_FROM` | Function/Method → Variable | | 从 channel 接收 |
| `SELECTS` | Function/Method → Variable | | select 语句中的 channel 操作 |
| `CAPTURES` | Function → Variable/Field | | 闭包捕获变量 |
| `LAUNCHES` | Function/Method → Function/Method | `position: string` | go 协程启动 |
| `DEFERS` | Function/Method → Function/Method | `position: string` | defer 调用 |
| `TYPE_ASSERTS` | Function/Method → Interface/Struct/NamedType | `position: string` | 类型断言 |
| `PANICS_WITH` | Function/Method → 类型节点 | `position: string` | panic 类型 |

#### 控制流边

| 边类型 | 源 → 目标 | 属性 | 说明 |
|--------|-----------|------|------|
| `CFG_NEXT` | BasicBlock → BasicBlock | | 无条件跳转 |
| `CFG_TRUE` | BasicBlock → BasicBlock | | 条件为真分支 |
| `CFG_FALSE` | BasicBlock → BasicBlock | | 条件为假分支 |

### 3.6 Protobuf IR Schema 更新

```protobuf
enum NodeType {
    NODE_TYPE_UNSPECIFIED = 0;
    NODE_TYPE_PACKAGE = 1;
    NODE_TYPE_FILE = 2;
    NODE_TYPE_CLASS = 3;
    NODE_TYPE_STRUCT = 4;
    NODE_TYPE_INTERFACE = 5;
    NODE_TYPE_FUNCTION = 6;
    NODE_TYPE_METHOD = 7;
    NODE_TYPE_VARIABLE = 8;
    NODE_TYPE_CONSTANT = 9;
    NODE_TYPE_ENUM = 10;
    NODE_TYPE_TYPE_ALIAS = 11;
    NODE_TYPE_FIELD = 12;
    NODE_TYPE_PARAMETER = 13;
    NODE_TYPE_BASIC_BLOCK = 14;
    NODE_TYPE_MODULE = 15;        // 新增
    NODE_TYPE_NAMED_TYPE = 16;    // 新增
    NODE_TYPE_RESULT = 17;        // 新增
    NODE_TYPE_TYPE_PARAM = 18;    // 新增
}

enum EdgeType {
    EDGE_TYPE_UNSPECIFIED = 0;
    EDGE_TYPE_CONTAINS = 1;
    EDGE_TYPE_DEFINES = 2;
    EDGE_TYPE_CALLS = 3;
    EDGE_TYPE_IMPORTS = 4;
    EDGE_TYPE_IMPLEMENTS = 5;
    EDGE_TYPE_EXTENDS = 6;
    EDGE_TYPE_EMBEDS = 7;
    EDGE_TYPE_REFERENCES = 8;
    EDGE_TYPE_RETURNS = 9;
    EDGE_TYPE_ACCEPTS = 10;
    EDGE_TYPE_READS = 11;
    EDGE_TYPE_WRITES = 12;
    EDGE_TYPE_INSTANTIATES = 13;
    EDGE_TYPE_CFG_NEXT = 14;
    EDGE_TYPE_CFG_TRUE_BRANCH = 15;
    EDGE_TYPE_CFG_FALSE_BRANCH = 16;
    EDGE_TYPE_DECLARES = 17;       // 新增
    EDGE_TYPE_ALIASES = 18;        // 新增
    EDGE_TYPE_FIELD_OF_TYPE = 19;  // 新增
    EDGE_TYPE_CONSTRAINS = 20;     // 新增
    EDGE_TYPE_TYPE_PARAM_OF = 21;  // 新增
    EDGE_TYPE_SENDS_TO = 22;       // 新增
    EDGE_TYPE_RECEIVES_FROM = 23;  // 新增
    EDGE_TYPE_CAPTURES = 24;       // 新增
    EDGE_TYPE_LAUNCHES = 25;       // 新增
    EDGE_TYPE_DEFERS = 26;         // 新增
    EDGE_TYPE_TYPE_ASSERTS = 27;   // 新增
    EDGE_TYPE_PROMOTES = 28;       // 新增
    EDGE_TYPE_UNDERLYING = 29;     // 新增
    EDGE_TYPE_CONVERTS_TO = 30;    // 新增
    EDGE_TYPE_SELECTS = 31;        // 新增
    EDGE_TYPE_PANICS_WITH = 32;    // 新增
}
```

### 3.7 Neo4j 索引设计

```cypher
// === 核心复合索引 ===
CREATE INDEX idx_entity_project_snapshot_id IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.snapshot_id, n.id)

CREATE INDEX idx_entity_project_snapshot IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.snapshot_id)

// === 按类型的快速查询索引 ===
CREATE INDEX idx_package_project IF NOT EXISTS FOR (p:Package) ON (p.project_id, p.snapshot_id)
CREATE INDEX idx_function_project IF NOT EXISTS FOR (f:Function) ON (f.project_id, f.snapshot_id)
CREATE INDEX idx_method_project IF NOT EXISTS FOR (m:Method) ON (m.project_id, m.snapshot_id)
CREATE INDEX idx_struct_project IF NOT EXISTS FOR (s:Struct) ON (s.project_id, s.snapshot_id)
CREATE INDEX idx_interface_project IF NOT EXISTS FOR (i:Interface) ON (i.project_id, f.snapshot_id)
CREATE INDEX idx_file_project IF NOT EXISTS FOR (f:File) ON (f.project_id, f.snapshot_id)
// ... 其他类型同理

// === qualified_name 查找（代码导航） ===
CREATE INDEX idx_entity_qualified_name IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.qualified_name)

// === 文件定位 ===
CREATE INDEX idx_entity_file IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.snapshot_id, n.file)

// === content_hash 索引（增量更新用） ===
CREATE INDEX idx_entity_content_hash IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.id, n.content_hash)

// === 向量搜索 ===
CREATE VECTOR INDEX entity_embedding IF NOT EXISTS
  FOR (n:Entity) ON (n.embedding)
  OPTIONS {indexConfig: {`vector.dimensions`: 1536, `vector.similarity_function`: 'cosine'}}
```

---

## 4. Schema 迁移策略

### 4.1 迁移场景

| 场景 | 触发条件 | 影响 |
|------|----------|------|
| 新增节点类型 | Go 语言新特性 / 解析能力提升 | 需要新增 label 和索引 |
| 新增边类型 | 新增关系提取 | 需要新增 relationship 类型 |
| 属性变更 | 属性名重命名/类型变更 | 需要迁移已有数据 |
| 索引变更 | 查询模式变化 | 需要创建/删除索引 |

### 4.2 迁移框架设计

参考业界做法（类比 SQL 的 flyway/migrate），采用**编号递增、顺序执行、幂等**的迁移模式：

```go
type Migration struct {
    Version     int
    Description string
    Up          func(ctx context.Context, client *Client) error
    Down        func(ctx context.Context, client *Client) error
    Idempotent  bool // 是否可重复执行（推荐所有迁移都设计为幂等）
}
```

### 4.3 版本跟踪

在 Neo4j 中维护 `SchemaVersion` 节点：

```cypher
MERGE (v:SchemaVersion {key: 'current'})
SET v.version = $version, v.applied_at = datetime(), v.description = $description
```

应用启动时自动检查并执行未应用的迁移：

```go
func (c *Client) AutoMigrate(ctx context.Context) error {
    current := c.getCurrentSchemaVersion(ctx)
    for _, m := range migrations {
        if m.Version > current {
            if err := m.Up(ctx, c); err != nil {
                return fmt.Errorf("migration %d failed: %w", m.Version, err)
            }
            c.setSchemaVersion(ctx, m.Version, m.Description)
        }
    }
    return nil
}
```

### 4.4 向后兼容原则

1. **新增节点/边类型**：Neo4j 是 schema-free 的，新增类型不影响已有数据，无需迁移
2. **新增属性**：旧节点缺少新属性，查询端做 null 安全处理（`COALESCE(n.new_prop, default)`）
3. **属性重命名**：需要数据迁移（批量 `SET n.new_name = n.old_name REMOVE n.old_name`）
4. **删除类型**：标记为废弃，保留数据但不再生成新数据，通过清理脚本异步删除

---

## 5. 版本化与增量更新设计

### 5.1 核心问题

用户场景：
1. 第一次上传 `go-master-v1` → 完整解析入库
2. 一个月后上传 `go-master-v2` → 需要增量更新
3. 用户需要查询 v1 的知识、v2 的知识、以及 v1→v2 的变更

**全量删除重建不可接受**：丢失历史数据，无法做版本对比。

### 5.2 业界方案对比

在决定方案之前，先对比业界主流的图版本化方案：

| 方案 | 核心思想 | 代表 | 优点 | 缺点 |
|------|----------|------|------|------|
| **A. 快照复制** | 每个版本创建完整独立的节点/边集合 | 简单实现 | 查询最简单；快照完全隔离；删除简单 | 存储冗余（80%+ 不变的节点被复制） |
| **B. 时间属性（Temporal）** | 每个节点/边带 `valid_from`/`valid_to` 时间属性 | [Neo4j 官方推荐](https://neo4j.com/docs/getting-started/data-modeling/versioning/)、[Dev.to 实践指南](https://dev.to/satyam_shree_087caef77512/a-practical-guide-to-temporal-versioning-in-neo4j-nodes-relationships-and-historical-graph-1m5g) | 无数据冗余；原生支持历史回溯；空间效率高 | 查询需加时间过滤；更新逻辑复杂；删除需标记而非物理删 |
| **C. 版本号属性** | 每条边带 `created`/`expired` 版本号 | [Amazon Neptune 多版本管理](https://www.aboutamazon.in/news/tech-blog/managing-multiple-versions-of-a-graph-atomically) | 版本离散化，查询更高效；支持原子版本切换 | 节点属性变更需代理节点；实现复杂度高 |
| **D. 版本链** | Entity 节点连接到多个 State 节点，LATEST 关系指向当前 | [Neo4j Versioner Core](https://h-omer.github.io/neo4j-versioner-core/) | 实体 ID 稳定；版本间差异可追溯 | 查询需穿透版本链；关系数量膨胀 |
| **E. 混合：快照 + 时间属性** | 快照为管理单位，节点带时间属性实现增量 | Graphiti 框架 | 兼顾管理便利性和空间效率 | 实现复杂度中等 |

### 5.3 推荐方案：时间属性 + 快照元数据（方案 B+E 混合）

经过对比，**采用时间属性（Temporal Versioning）为核心，快照作为管理单位**。理由：

1. **空间效率**：不变的节点只存一份，而非每个版本复制一份。Go 项目版本间通常 80-95% 代码不变
2. **Neo4j 官方推荐**：Neo4j 文档和社区的 production-grade 最佳实践
3. **增量更新自然**：新增/修改/删除都是对时间属性的操作，逻辑清晰
4. **历史查询高效**：任意时间点重建图状态只需一个时间过滤条件
5. **当前状态查询简单**：通过 `:Deleted` label 和 `status` 属性实现免时间过滤的日常查询

#### 5.3.1 Snapshot 元数据节点

每次代码分析创建一个 Snapshot 元数据节点，用于版本管理：

```cypher
CREATE (s:Snapshot {
    id: "snap_uuid",
    project_id: "proj_uuid",
    version: 2,
    label: "v2.1.0",
    commit_hash: "def456...",
    parent_snapshot_id: "snap_v1_uuid",
    created_at: datetime(),
    status: "active",           // active / archived
    node_count: 15234,
    edge_count: 48721,
    nodes_added: 120,
    nodes_modified: 45,
    nodes_removed: 8,
    language: "go",
    analyzer_version: "go-ssa-v2"
})
```

#### 5.3.2 Entity 节点时间属性

```cypher
CREATE (n:Entity:Function {
    id: "func:github.com/foo/bar.MyFunc",
    project_id: "proj_uuid",
    // 时间属性
    valid_from: datetime("2026-02-15T10:00:00Z"),   // 首次出现的快照时间
    valid_to: null,                                  // null = 当前有效
    last_updated: datetime("2026-03-16T14:00:00Z"),  // 最近一次被扫描确认
    // 业务属性
    content_hash: "sha256:abc123...",
    name: "MyFunc",
    signature: "func(ctx context.Context) error",
    ...
})

// 被删除的节点（v2 中不存在了）
// 不物理删除，而是标记
MATCH (n:Entity:Function {id: "func:github.com/foo/bar.OldFunc"})
SET n.valid_to = datetime("2026-03-16T14:00:00Z"), n:Deleted
```

#### 5.3.3 边的时间属性

```cypher
// 活跃的边
CREATE (a)-[:CALLS {
    valid_from: datetime("2026-02-15T10:00:00Z"),
    valid_to: null,
    status: "active",       // 用于 MERGE 匹配（Neo4j 不能 merge on null）
    last_updated: datetime("2026-03-16T14:00:00Z"),
    position: "handler.go:42:5"
}]->(b)

// 删除的边
MATCH (a)-[r:CALLS]->(b)
WHERE r.status = "active" AND r.last_updated <> $processDate
SET r.valid_to = $processDate, r.status = "deleted"
```

### 5.4 三阶段增量入库流程

参考 Neo4j 社区的生产级时间版本化最佳实践，采用三阶段入库：

```
┌─────────────────────────────────────────────────────────────────┐
│ 阶段 1：节点入库（Upsert）                                       │
│                                                                 │
│ 对新 IR 中的每个节点：                                            │
│   MERGE (n:Entity {id: $id, project_id: $pid})                  │
│   ON CREATE SET                                                  │
│     n.valid_from = $processDate,                                │
│     n.last_updated = $processDate,                              │
│     n.content_hash = $hash,                                      │
│     n += $properties                                             │
│   ON MATCH SET                                                   │
│     n.last_updated = $processDate,                              │
│     // 如果 content_hash 变化，更新属性                            │
│     n.content_hash = $hash,                                      │
│     n += $changedProperties                                      │
│   // 如果节点之前被标记为 Deleted，恢复它                           │
│   REMOVE n:Deleted                                               │
│   SET n.valid_to = null                                          │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 阶段 2：边入库（Upsert）                                         │
│                                                                 │
│ 对新 IR 中的每条边：                                              │
│   MATCH (a:Entity {id: $srcId, project_id: $pid})               │
│   MATCH (b:Entity {id: $tgtId, project_id: $pid})               │
│   WHERE NOT a:Deleted AND NOT b:Deleted                         │
│   MERGE (a)-[r:CALLS {id: $relId}]->(b)                        │
│   ON CREATE SET                                                  │
│     r.valid_from = $processDate,                                │
│     r.status = "active",                                         │
│     r.last_updated = $processDate                               │
│   ON MATCH SET                                                   │
│     r.last_updated = $processDate,                              │
│     r.status = "active"                                          │
└────────────────────┬────────────────────────────────────────────┘
                     │
                     ▼
┌─────────────────────────────────────────────────────────────────┐
│ 阶段 3：删除检测                                                 │
│                                                                 │
│ 本次扫描未触及的节点/边 = 在新版本中不存在 = 应标记为删除            │
│                                                                 │
│ // 标记删除的节点                                                 │
│ MATCH (n:Entity {project_id: $pid})                             │
│ WHERE NOT n:Deleted AND n.last_updated <> $processDate          │
│ SET n.valid_to = $processDate, n:Deleted                        │
│                                                                 │
│ // 标记删除的边                                                   │
│ MATCH ()-[r]->()                                                │
│ WHERE r.status = "active" AND r.last_updated <> $processDate    │
│ SET r.valid_to = $processDate, r.status = "deleted"             │
└─────────────────────────────────────────────────────────────────┘
```

### 5.5 查询模式

#### 当前状态查询（日常使用，无需时间过滤）

```cypher
// 查当前所有活跃的函数
MATCH (f:Function {project_id: $pid})
WHERE NOT f:Deleted
RETURN f.qualified_name, f.file, f.start_line

// 查当前活跃的调用关系
MATCH (a)-[r:CALLS]->(b)
WHERE r.status = "active" AND a.project_id = $pid
RETURN a.qualified_name, b.qualified_name
```

#### 历史状态查询（回溯到某个时间点）

```cypher
// 在时间 T 时有效的所有函数
MATCH (f:Function {project_id: $pid})
WHERE f.valid_from <= $T AND (f.valid_to IS NULL OR f.valid_to > $T)
RETURN f.qualified_name

// 在快照 S 时刻的完整图
MATCH (s:Snapshot {id: $snapshotId})
WITH s.created_at AS T
MATCH (n:Entity {project_id: $pid})
WHERE n.valid_from <= T AND (n.valid_to IS NULL OR n.valid_to > T)
RETURN n
```

#### 变更对比查询

```cypher
// 两个快照之间新增的函数
MATCH (s1:Snapshot {id: $oldSid}), (s2:Snapshot {id: $newSid})
MATCH (f:Function {project_id: $pid})
WHERE f.valid_from > s1.created_at AND f.valid_from <= s2.created_at
RETURN f.qualified_name, f.file AS "新增函数"

// 两个快照之间被删除的函数
MATCH (s1:Snapshot {id: $oldSid}), (s2:Snapshot {id: $newSid})
MATCH (f:Function:Deleted {project_id: $pid})
WHERE f.valid_to > s1.created_at AND f.valid_to <= s2.created_at
RETURN f.qualified_name, f.file AS "删除的函数"

// 两个快照之间被修改的函数
MATCH (f:Function {project_id: $pid})
WHERE NOT f:Deleted
  AND f.valid_from <= s1.created_at  // v1 时已存在
  AND f.last_updated > s1.created_at AND f.last_updated <= s2.created_at  // 在 v1-v2 之间被更新
RETURN f.qualified_name, f.signature AS "修改的函数"
```

### 5.6 content_hash 计算规则

```go
func computeContentHash(node *irv1.Node) string {
    h := sha256.New()
    h.Write([]byte(node.Type.String()))
    h.Write([]byte(node.QualifiedName))
    keys := sortedKeys(node.Properties)
    for _, k := range keys {
        if isSemanticProperty(k) {
            h.Write([]byte(k + "=" + node.Properties[k]))
        }
    }
    return hex.EncodeToString(h.Sum(nil))
}

// 位置信息不参与 hash，代码移动不改变语义
func isSemanticProperty(key string) bool {
    switch key {
    case "file", "start_line", "end_line", "start_column", "end_column",
         "doc", "line_count", "instruction_count":
        return false
    default:
        return true
    }
}
```

### 5.7 与快照复制方案的对比

| 维度 | 快照复制（旧方案） | 时间属性（新方案） |
|------|-------------------|-------------------|
| 存储空间 | O(N × 版本数)，10 个版本 ≈ 10 倍 | O(N + 变更量)，通常 1.05-1.2 倍 |
| 当前状态查询 | `WHERE snapshot_id = $sid` | `WHERE NOT n:Deleted`（同样简单） |
| 历史查询 | `WHERE snapshot_id = $oldSid` | `WHERE valid_from <= $T AND (valid_to IS NULL OR valid_to > $T)` |
| 版本对比 | 需跨两个快照 MATCH 对比 ID | 直接按时间范围过滤 |
| 入库速度 | 每次全量写入 | 仅写变更部分（增量 MERGE） |
| 删除快照 | `MATCH {snapshot_id} DETACH DELETE` | 不需要删除，保留策略异步清理 |
| 并发安全 | 快照独立，无冲突 | MERGE 操作原子性保证 |
| 适合规模 | 小型项目（万级节点） | 任意规模 |

### 5.8 索引优化（时间属性方案专用）

```cypher
// 当前状态快速过滤（:Deleted label 索引由 Neo4j 自动维护）
// 无需额外索引，NOT n:Deleted 使用 label scan

// 时间范围查询优化
CREATE INDEX idx_entity_valid_from IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.valid_from)

// last_updated 索引（增量入库阶段 3 删除检测用）
CREATE INDEX idx_entity_last_updated IF NOT EXISTS
  FOR (n:Entity) ON (n.project_id, n.last_updated)
```

### 5.9 快照保留与清理策略

```go
type RetentionPolicy struct {
    MaxSnapshots    int           // 最多保留 N 个快照元数据，0 = 不限
    MaxAge          time.Duration // 最多保留 N 天，0 = 不限
    KeepLabeled     bool          // 带标签的快照永不自动清理
}
```

清理时只删除 Snapshot 元数据节点，Entity 节点的 `valid_to` 自然保留了历史信息。如果需要释放空间，可选择性物理删除 `valid_to < 某个截止时间` 的已删除节点。

---

## 6. 基于图数据库的功能与能力设计

### 6.1 功能分层

```
┌─────────────────────────────────────────────────────────────────────┐
│                       应用层（用户直接使用）                           │
│  代码导航 | 影响分析 | 架构审查 | 代码搜索 | 版本对比 | 源码学习       │
├─────────────────────────────────────────────────────────────────────┤
│                       分析层（图算法 + LLM）                          │
│  依赖分析 | 环路检测 | 热点分析 | 耦合度 | 语义问答                    │
│  调用链分析 | 数据流分析 | 执行流分析 | 污点追踪                       │
├─────────────────────────────────────────────────────────────────────┤
│                       查询层（Cypher + API）                          │
│  节点查询 | 关系遍历 | 路径搜索 | 子图提取 | 聚合统计                  │
├─────────────────────────────────────────────────────────────────────┤
│                       存储层（Neo4j + 向量索引）                       │
│  图存储 | 属性索引 | 向量搜索 | 时间属性版本化                        │
└─────────────────────────────────────────────────────────────────────┘
```

### 6.2 核心功能详细设计

---

#### 功能 1：依赖分析

**能力**：
- 包级依赖图（直接依赖 + 传递依赖）
- 循环依赖检测
- 依赖深度分析
- 反向依赖查询（谁依赖了我）
- 依赖扇入/扇出分析

**依赖的关系**：`IMPORTS`

**示例查询**：

```cypher
// 某包的所有传递依赖
MATCH path = (p:Package {qualified_name: $pkgPath, project_id: $pid})-[:IMPORTS*]->(dep:Package)
WHERE NOT p:Deleted AND NOT dep:Deleted
RETURN DISTINCT dep.qualified_name, length(path) AS depth
ORDER BY depth

// 循环依赖检测
MATCH cycle = (p:Package {project_id: $pid})-[:IMPORTS*2..]->(p)
WHERE NOT p:Deleted
RETURN [n IN nodes(cycle) | n.qualified_name] AS cycle_path
```

**适用场景**：架构评审、重构规划、编译优化

---

#### 功能 2：影响分析（Impact Analysis）

**能力**：
- 修改某个函数/类型后，影响哪些调用方（直接 + 传递）
- 修改某个接口后，影响哪些实现类及其调用方
- 修改某个字段后，影响哪些读写方
- 修改某个包后，影响哪些下游包
- 多维度综合影响评分

**依赖的关系**：`CALLS`、`IMPLEMENTS`、`READS`、`WRITES`、`ACCEPTS`、`RETURNS`、`FIELD_OF_TYPE`、`IMPORTS`

**示例查询**：

```cypher
// 修改某函数后的传递影响（N 层调用方）
MATCH path = (caller)-[:CALLS*1..5]->(f:Function {id: $funcId})
WHERE NOT caller:Deleted AND NOT f:Deleted
RETURN caller.qualified_name, caller.file, length(path) AS distance
ORDER BY distance

// 修改某接口后的全面影响：实现者 + 实现者的方法 + 方法的调用方
MATCH (impl)-[:IMPLEMENTS]->(i:Interface {id: $ifaceId})
WHERE NOT impl:Deleted
OPTIONAL MATCH (impl)-[:DEFINES]->(m:Method)
OPTIONAL MATCH (caller)-[:CALLS]->(m)
WHERE NOT caller:Deleted
RETURN impl.qualified_name AS implementor,
       collect(DISTINCT m.name) AS methods,
       collect(DISTINCT caller.qualified_name) AS affected_callers
```

**适用场景**：代码评审（PR 影响范围评估）、重构风险分析、回归测试范围确定

---

#### 功能 3：接口与实现分析

**能力**：
- 查询某接口的所有实现（包括通过指针实现的）
- 查询某类型实现了哪些接口
- 方法集分析（值接收者 vs 指针接收者的方法集差异，Go spec §Method sets）
- 嵌入提升分析（哪些方法是通过嵌入 promoted 的，Go spec §Selectors）
- 接口演进分析（版本间对比接口方法变化）

**依赖的关系**：`IMPLEMENTS`、`DEFINES`、`EMBEDS`、`PROMOTES`

**示例查询**：

```cypher
// 某接口的所有实现（区分值/指针实现）
MATCH (t)-[impl:IMPLEMENTS]->(i:Interface {qualified_name: $ifaceName})
WHERE NOT t:Deleted AND NOT i:Deleted
RETURN t.qualified_name, labels(t)[1] AS type_kind, impl.via_pointer, t.file

// 某类型的 promoted 方法分析
MATCH (t:Struct {id: $typeId})-[p:PROMOTES]->(m:Method)
WHERE NOT t:Deleted
RETURN m.name, p.from AS embedded_from, m.signature
```

**适用场景**：理解代码抽象设计、检查接口是否过于庞大、验证设计模式

---

#### 功能 4：调用链分析

**能力**：
- 正向调用链：某函数调用了谁（下游 N 层，可视化调用树）
- 反向调用链：某函数被谁调用（上游 N 层，追溯调用来源）
- 双向调用链：某函数的上下游完整视图
- 两点之间最短调用路径
- 入口点（HTTP handler / main / init）到某函数的所有路径
- 调用热点分析（被调用最多 / 调用最多的函数）
- 递归调用检测（函数直接或间接调用自身）
- 跨包调用分析（包间耦合的调用视角）

**依赖的关系**：`CALLS`、`LAUNCHES`、`DEFERS`

**示例查询**：

```cypher
// 正向调用链（递归展开，带深度和路径）
MATCH path = (f:Function {id: $funcId})-[:CALLS*1..8]->(callee)
WHERE NOT f:Deleted AND NOT callee:Deleted
RETURN [n IN nodes(path) | n.qualified_name] AS call_chain,
       length(path) AS depth
ORDER BY depth
LIMIT 50

// 反向调用链（谁最终调用了这个函数）
MATCH path = (root)-[:CALLS*1..10]->(f:Function {id: $funcId})
WHERE NOT root:Deleted AND NOT f:Deleted
  AND NOT EXISTS { (:Function)-[:CALLS]->(root) }  // root 是入口函数
RETURN root.qualified_name AS entry_point,
       [n IN nodes(path) | n.qualified_name] AS chain,
       length(path) AS depth

// 两个函数之间的最短调用路径
MATCH path = shortestPath(
  (a:Function {id: $fromId})-[:CALLS*..15]->(b:Function {id: $toId})
)
WHERE NOT a:Deleted AND NOT b:Deleted
RETURN [n IN nodes(path) | n.qualified_name] AS path

// 递归调用检测
MATCH path = (f:Function {project_id: $pid})-[:CALLS*1..]->(f)
WHERE NOT f:Deleted
RETURN f.qualified_name, length(path) AS recursion_depth

// 被调用最多的函数（热点）
MATCH (caller)-[:CALLS]->(f:Function {project_id: $pid})
WHERE NOT f:Deleted AND NOT caller:Deleted
RETURN f.qualified_name, count(DISTINCT caller) AS caller_count
ORDER BY caller_count DESC
LIMIT 20

// 跨包调用矩阵
MATCH (a:Function)-[:CALLS]->(b:Function)
WHERE a.project_id = $pid AND NOT a:Deleted AND NOT b:Deleted
MATCH (pa:Package)-[:CONTAINS]->(a)
MATCH (pb:Package)-[:CONTAINS]->(b)
WHERE pa <> pb
RETURN pa.qualified_name AS from_pkg, pb.qualified_name AS to_pkg,
       count(*) AS call_count
ORDER BY call_count DESC
```

**适用场景**：性能优化（热点定位）、安全审计、理解请求处理流程、微服务拆分分析

---

#### 功能 5：数据流分析

**能力**：
- **字段级数据流**：追踪某个结构体字段在哪些函数中被读取/写入
- **变量级数据流**：追踪某个包级变量的所有读写者
- **读写冲突检测**：找出同一字段/变量被多个函数写入的情况（潜在并发问题）
- **数据传播路径**：从写入点到读取点的完整数据传播链（写→函数→调用→函数→读）
- **未使用数据检测**：只被写入但从未被读取的字段/变量
- **只读数据检测**：只被读取但从未被写入的字段（除了构造函数初始化）

**依赖的关系**：`READS`、`WRITES`、`CALLS`、`CAPTURES`

**示例查询**：

```cypher
// 某字段的所有读写者
MATCH (fn)-[rw:READS|WRITES]->(f:Field {id: $fieldId})
WHERE NOT fn:Deleted AND NOT f:Deleted
RETURN fn.qualified_name, type(rw) AS operation, fn.file, fn.start_line
ORDER BY operation, fn.qualified_name

// 读写冲突检测（同一字段被多个函数写入）
MATCH (fn1)-[:WRITES]->(f:Field {project_id: $pid})<-[:WRITES]-(fn2)
WHERE NOT fn1:Deleted AND NOT fn2:Deleted AND fn1 <> fn2
RETURN f.qualified_name AS field,
       collect(DISTINCT fn1.qualified_name) + collect(DISTINCT fn2.qualified_name) AS writers

// 数据传播路径：从写入点到读取点
MATCH (writer)-[:WRITES]->(f:Field {id: $fieldId})
MATCH (reader)-[:READS]->(f)
WHERE NOT writer:Deleted AND NOT reader:Deleted
OPTIONAL MATCH path = (writer)-[:CALLS*0..5]->(reader)
RETURN writer.qualified_name AS write_point,
       reader.qualified_name AS read_point,
       CASE WHEN path IS NOT NULL THEN length(path) ELSE -1 END AS call_distance

// 未使用数据检测
MATCH (fn)-[:WRITES]->(f:Field {project_id: $pid})
WHERE NOT f:Deleted AND NOT EXISTS { (:Function)-[:READS]->(f) WHERE NOT (:Function):Deleted }
RETURN f.qualified_name AS dead_write_field, fn.qualified_name AS writer
```

**适用场景**：Bug 排查（数据从哪来的/去了哪里）、并发安全分析、代码清理

---

#### 功能 6：执行流分析（CFG 分析）

**能力**：
- **函数内执行路径枚举**：从入口块到出口块的所有可能路径
- **圈复杂度分析**：基于 CFG 边和节点计算
- **分支覆盖分析**：函数内条件分支的数量和嵌套深度
- **错误处理路径分析**：追踪 panic/recover/defer 的执行路径
- **goroutine 启动点到 defer 的路径分析**

**依赖的关系**：`CFG_NEXT`、`CFG_TRUE`、`CFG_FALSE`、`CONTAINS`（func→bb）

**示例查询**：

```cypher
// 某函数的 CFG 完整结构
MATCH (f:Function {id: $funcId})-[:CONTAINS]->(bb:BasicBlock)
WHERE NOT f:Deleted
OPTIONAL MATCH (bb)-[edge:CFG_NEXT|CFG_TRUE|CFG_FALSE]->(succ:BasicBlock)
RETURN bb.index, bb.comment, bb.is_entry, bb.is_exit,
       type(edge) AS branch_type, succ.index AS successor

// 圈复杂度 Top 20
MATCH (f:Function {project_id: $pid})-[:CONTAINS]->(bb:BasicBlock)
WHERE NOT f:Deleted AND bb.is_entry = true AND bb.complexity IS NOT NULL
RETURN f.qualified_name, toInteger(bb.complexity) AS complexity, f.file, f.start_line
ORDER BY complexity DESC
LIMIT 20

// 高分支深度函数（嵌套 if/switch 过深）
MATCH (f:Function {project_id: $pid})-[:CONTAINS]->(bb:BasicBlock)
WHERE NOT f:Deleted
WITH f, count(bb) AS block_count,
     sum(CASE WHEN bb.comment CONTAINS 'if' THEN 1 ELSE 0 END) AS branch_count
WHERE branch_count > 5
RETURN f.qualified_name, block_count, branch_count
ORDER BY branch_count DESC
```

**适用场景**：代码质量评估、测试覆盖率分析辅助、复杂度治理

---

#### 功能 7：源码学习与知识导航

**能力**：
- **阅读路线推荐**：给定一个入口点（如 main 函数或某个 HTTP handler），自动生成推荐阅读顺序
- **模块概览**：某个包的核心类型、关键函数、对外接口一览
- **设计模式识别**：基于图结构识别常见设计模式（工厂模式、策略模式、观察者模式等）
- **分层架构验证**：检查调用方向是否符合分层规范（handler → service → repository）
- **概念图**：从一个概念（如"认证"）出发，关联所有相关的类型、函数、接口

**依赖的关系**：`CALLS`、`IMPORTS`、`CONTAINS`、`DEFINES`、`IMPLEMENTS`、`EMBEDS` + 向量搜索

**示例查询**：

```cypher
// 从某函数出发的推荐阅读顺序（BFS 按调用深度展开）
MATCH path = (entry:Function {id: $funcId})-[:CALLS*1..6]->(callee)
WHERE NOT entry:Deleted AND NOT callee:Deleted
WITH callee, min(length(path)) AS depth
RETURN callee.qualified_name, callee.file, callee.start_line, depth
ORDER BY depth, callee.qualified_name

// 包的核心视图
MATCH (p:Package {qualified_name: $pkgPath, project_id: $pid})
WHERE NOT p:Deleted
OPTIONAL MATCH (p)-[:CONTAINS]->(iface:Interface) WHERE NOT iface:Deleted
OPTIONAL MATCH (p)-[:CONTAINS]->(s:Struct) WHERE NOT s:Deleted AND s.exported = true
OPTIONAL MATCH (p)-[:CONTAINS]->(f:Function) WHERE NOT f:Deleted AND f.exported = true
RETURN p.name,
       collect(DISTINCT iface.name) AS interfaces,
       collect(DISTINCT s.name) AS structs,
       collect(DISTINCT f.name) AS functions

// 分层架构验证（检查是否存在反向调用）
// 假设层级：handler > service > repository
MATCH (repo:Function)-[:CALLS]->(handler:Function)
WHERE NOT repo:Deleted AND NOT handler:Deleted
  AND repo.qualified_name CONTAINS 'repository'
  AND handler.qualified_name CONTAINS 'handler'
RETURN repo.qualified_name AS "违规调用方",
       handler.qualified_name AS "被违规调用的handler"
```

**适用场景**：新人 onboarding、代码审查辅导、架构理解

---

#### 功能 8：代码结构导航

**能力**：
- 包→文件→类型→方法层级浏览
- 按文件查看所有声明
- 按类型查看方法/字段
- Go to Definition / Find References 的图查询实现

**依赖的关系**：`CONTAINS`、`DECLARES`、`DEFINES`

**示例查询**：

```cypher
// 某文件中的所有声明
MATCH (f:File {path: $filePath})-[:DECLARES]->(entity)
WHERE NOT f:Deleted AND NOT entity:Deleted AND f.project_id = $pid
RETURN entity.name, labels(entity)[1] AS kind, entity.start_line, entity.exported
ORDER BY entity.start_line

// 某类型的完整视图
MATCH (t:Struct {id: $typeId})
WHERE NOT t:Deleted
OPTIONAL MATCH (t)-[:DEFINES]->(m:Method) WHERE NOT m:Deleted
OPTIONAL MATCH (t)-[:CONTAINS]->(f:Field) WHERE NOT f:Deleted
OPTIONAL MATCH (t)-[:IMPLEMENTS]->(i:Interface) WHERE NOT i:Deleted
OPTIONAL MATCH (t)-[:EMBEDS]->(e) WHERE NOT e:Deleted
OPTIONAL MATCH (t)-[:PROMOTES]->(pm) WHERE NOT pm:Deleted
RETURN t, collect(DISTINCT m) AS methods, collect(DISTINCT f) AS fields,
       collect(DISTINCT i) AS interfaces, collect(DISTINCT e) AS embedded,
       collect(DISTINCT pm) AS promoted
```

**适用场景**：代码浏览/导航、文档生成

---

#### 功能 9：复杂度与质量分析

**能力**：
- 函数圈复杂度排行
- 包耦合度分析（传入耦合 Ca + 传出耦合 Ce → 不稳定度 I = Ce/(Ca+Ce)）
- 上帝对象检测（方法过多的类型）
- 扇入/扇出分析
- 死代码检测（无调用者的导出函数、只写不读的变量）
- 代码异味检测（过长参数列表、过深嵌套等）

**依赖的关系**：`CALLS`、`IMPORTS`、`DEFINES`、`CONTAINS`、`READS`、`WRITES`、CFG 边

**示例查询**：

```cypher
// 死代码检测
MATCH (f:Function {project_id: $pid})
WHERE NOT f:Deleted AND f.exported = true
  AND NOT f.name IN ['main', 'init']
  AND NOT f.file ENDS WITH '_test.go'
  AND NOT EXISTS { (caller)-[:CALLS]->(f) WHERE NOT caller:Deleted }
RETURN f.qualified_name, f.file, f.start_line

// 包不稳定度分析（Robert C. Martin 指标）
MATCH (p:Package {project_id: $pid})
WHERE NOT p:Deleted
OPTIONAL MATCH (p)-[:IMPORTS]->(dep:Package) WHERE NOT dep:Deleted
OPTIONAL MATCH (dependent:Package)-[:IMPORTS]->(p) WHERE NOT dependent:Deleted
WITH p, count(DISTINCT dep) AS Ce, count(DISTINCT dependent) AS Ca
RETURN p.qualified_name, Ca, Ce,
       CASE WHEN Ca + Ce > 0 THEN toFloat(Ce) / (Ca + Ce) ELSE 0.0 END AS instability
ORDER BY instability DESC

// 上帝对象检测
MATCH (t:Struct {project_id: $pid})-[:DEFINES]->(m:Method)
WHERE NOT t:Deleted AND NOT m:Deleted
WITH t, count(m) AS method_count
WHERE method_count > 15
RETURN t.qualified_name, method_count
ORDER BY method_count DESC
```

**适用场景**：技术债评估、质量门禁、架构治理

---

#### 功能 10：版本对比与演进分析

**能力**：
- 两个版本间新增/删除/修改的实体
- API 变更检测（导出函数/类型的签名变化 → Breaking Change）
- 依赖变更检测
- 架构演进可视化（包级结构变化趋势）
- 代码增长/收缩趋势

**依赖的关系**：时间属性 + 所有关系类型

**示例查询**：

```cypher
// Breaking Change 检测：签名变更的导出函数
MATCH (f:Function {project_id: $pid})
WHERE NOT f:Deleted AND f.exported = true
  AND f.last_updated > $oldTime AND f.last_updated <= $newTime
  AND f.valid_from <= $oldTime  // v1 时已存在（不是新增的）
RETURN f.qualified_name, f.signature, f.file

// 新增的包依赖
MATCH (p:Package {project_id: $pid})-[r:IMPORTS]->(dep:Package)
WHERE r.status = "active" AND r.valid_from > $oldTime AND r.valid_from <= $newTime
RETURN p.qualified_name AS package, dep.qualified_name AS new_dependency
```

**适用场景**：版本发布 changelog 生成、Breaking Change 检测、架构变迁追踪

---

#### 功能 11：语义代码搜索与问答

**能力**：
- 自然语言搜索代码实体（基于向量嵌入）
- 结合图结构的上下文增强 RAG（GraphRAG）
- LLM 驱动的代码问答

**流程**：

```
用户问题: "处理用户认证的代码在哪里？"
    │
    ▼
1. 问题 → Embedding → 向量搜索 → 候选实体 Top-K
    │
    ▼
2. 对每个候选实体，图查询扩展上下文（1-2 跳邻居）：
   - 所在包/文件、调用的函数和被调用方
   - 操作的字段/变量、实现的接口
    │
    ▼
3. 组装结构化上下文 → LLM 生成回答
```

**适用场景**：新成员 onboarding、代码理解、知识提取

---

#### 功能 12：并发与 Channel 分析

**能力**：
- 追踪 goroutine 启动链（go 语句）
- 分析 channel 生产者/消费者关系
- select 语句的 channel 使用分析
- defer 执行链分析（LIFO 顺序，Go spec §Defer statements）
- 潜在并发风险模式检测

**依赖的关系**：`LAUNCHES`、`SENDS_TO`、`RECEIVES_FROM`、`SELECTS`、`DEFERS`、`CAPTURES`

**示例查询**：

```cypher
// goroutine 启动链
MATCH path = (entry)-[:CALLS|LAUNCHES*1..5]->(target)
WHERE NOT entry:Deleted AND entry.project_id = $pid
  AND any(r IN relationships(path) WHERE type(r) = 'LAUNCHES')
RETURN [n IN nodes(path) | n.qualified_name] AS chain,
       [r IN relationships(path) | type(r)] AS edge_types

// channel 生产者/消费者配对
MATCH (producer)-[:SENDS_TO]->(ch)
MATCH (consumer)-[:RECEIVES_FROM]->(ch)
WHERE producer.project_id = $pid AND NOT producer:Deleted AND NOT consumer:Deleted
RETURN ch.qualified_name AS channel_var,
       collect(DISTINCT producer.qualified_name) AS producers,
       collect(DISTINCT consumer.qualified_name) AS consumers

// 闭包捕获 + goroutine（潜在竞态条件）
MATCH (f)-[:LAUNCHES]->(goroutine_fn)
MATCH (goroutine_fn)-[:CAPTURES]->(v)
WHERE f.project_id = $pid AND NOT f:Deleted
RETURN f.qualified_name AS launcher,
       goroutine_fn.qualified_name AS goroutine,
       v.qualified_name AS captured_var
```

**适用场景**：并发程序理解、竞态条件排查线索、架构审查

---

#### 功能 13：类型转换与断言追踪

**能力**：
- 追踪类型断言的使用位置和目标类型（type assertion / type switch）
- 追踪类型转换关系
- 检测潜在的 panic 风险（无 ok 检查的类型断言）

**依赖的关系**：`TYPE_ASSERTS`、`CONVERTS_TO`、`IMPLEMENTS`

**示例查询**：

```cypher
// 某接口被断言为哪些具体类型
MATCH (fn)-[:TYPE_ASSERTS]->(t)
WHERE fn.project_id = $pid AND NOT fn:Deleted
RETURN fn.qualified_name, t.qualified_name AS asserted_type, fn.file, fn.start_line
ORDER BY t.qualified_name
```

**适用场景**：安全审计、类型系统理解、重构辅助

---

### 6.3 功能与关系依赖矩阵

| 功能 | IMPORTS | IMPLEMENTS | CALLS | READS/WRITES | EMBEDS/PROMOTES | ACCEPTS/RETURNS | CONTAINS/DECLARES | DEFINES | LAUNCHES/DEFERS | CAPTURES | CFG | TYPE_ASSERTS/CONVERTS |
|------|---------|------------|-------|--------------|-----------------|----------------|-------------------|---------|-----------------|----------|-----|----------------------|
| 依赖分析 | ★ | | | | | | ○ | | | | | |
| 影响分析 | ○ | ★ | ★ | ★ | ○ | ★ | | ○ | | | | |
| 接口实现 | | ★ | | | ★ | | | ★ | | | | |
| 调用链分析 | | | ★ | | | | | | ○ | | | |
| 数据流分析 | | | ○ | ★ | | | | | | ★ | | |
| 执行流分析 | | | | | | | ○ | | | | ★ | |
| 源码学习 | ○ | ○ | ★ | | ○ | | ★ | ★ | | | | |
| 代码导航 | | | | | | | ★ | ★ | | | | |
| 质量分析 | ○ | | ★ | ★ | | | ★ | ★ | | | ★ | |
| 版本对比 | ★ | ★ | ★ | | | ★ | ★ | | | | | |
| 语义搜索 | | | ○ | ○ | | | ○ | ○ | | | | |
| 并发分析 | | | | | | | | | ★ | ★ | | |
| 类型追踪 | | ○ | | | | | | | | | | ★ |

★ = 核心依赖，○ = 辅助增强

---

## 7. 应用场景

### 7.1 开发者日常使用

| 场景 | 功能组合 | 用户价值 |
|------|----------|----------|
| 代码评审 | 影响分析 + 调用链 + 版本对比 | "这个 PR 改了 Foo 函数，影响了哪些调用方？有没有 Breaking Change？" |
| 新人 Onboarding | 源码学习 + 代码导航 + 语义搜索 | "从 main 函数出发，推荐阅读顺序是什么？认证模块怎么工作的？" |
| 重构评估 | 影响分析 + 依赖分析 + 接口实现 | "如果拆分这个包，影响范围有多大？哪些接口需要调整？" |
| Bug 排查 | 调用链 + 数据流 + 并发分析 | "这个字段在哪些地方被写入？是否有并发写入的可能？数据从哪个入口传进来的？" |
| 性能优化 | 调用链 + 执行流 + 数据流 | "热点函数是哪些？某个请求路径的完整调用链和数据流是怎样的？" |

### 7.2 架构治理

| 场景 | 功能组合 | 用户价值 |
|------|----------|----------|
| 架构评审 | 依赖分析 + 质量分析 + 接口实现 | "系统中有没有循环依赖？哪些包耦合度最高？分层是否被破坏？" |
| 技术债管理 | 质量分析 + 数据流 | "圈复杂度超过 20 的函数有哪些？有多少死代码和只写不读的变量？" |
| API 治理 | 版本对比 + 接口分析 | "这个版本有哪些 API 变更？有没有不兼容的改动？" |
| 架构演进 | 版本对比 + 依赖分析 | "过去 6 个月，包结构是怎么演变的？依赖复杂度趋势如何？" |

### 7.3 AI 辅助开发

| 场景 | 功能组合 | 用户价值 |
|------|----------|----------|
| 代码问答（GraphRAG） | 语义搜索 + 图上下文 + LLM | "这个系统的数据是怎么从 API 层流到数据库的？" |
| 自动文档生成 | 代码导航 + 调用链 + 接口实现 | 基于图结构自动生成模块文档和架构图 |
| 重构建议 | 质量分析 + 影响分析 + 依赖分析 | LLM 基于图分析给出重构优先级和方案 |

### 7.4 CI/CD 集成

| 场景 | 功能组合 | 用户价值 |
|------|----------|----------|
| PR 检查 | 版本对比 + 影响分析 | 自动注释 PR 的影响范围和风险点 |
| 质量门禁 | 质量分析 | 当新增代码复杂度超标或引入循环依赖时阻止合并 |
| 变更日志 | 版本对比 | 自动生成版本间的变更摘要 |
| 回归测试范围 | 影响分析 | 基于变更的影响范围，推荐最小回归测试集 |

---

## 附录 A：IR Schema 变更对照表

| 变更项 | 当前值 | 新增/修改 | 说明 |
|--------|--------|-----------|------|
| NodeType | 14 种 | 新增 4 种 | Module, NamedType, Result, TypeParam |
| EdgeType | 16 种 | 新增 16 种 | DECLARES, ALIASES, FIELD_OF_TYPE, CONSTRAINS, TYPE_PARAM_OF, SENDS_TO, RECEIVES_FROM, CAPTURES, LAUNCHES, DEFERS, TYPE_ASSERTS, PROMOTES, UNDERLYING, CONVERTS_TO, SELECTS, PANICS_WITH |
| Node.properties | `map<string,string>` | 建议在 writer 层转换类型 | int/bool 属性写入 Neo4j 时转为原生类型 |

## 附录 B：实施优先级建议

| 阶段 | 内容 | 预期效果 |
|------|------|----------|
| 阶段一 | IMPORTS + IMPLEMENTS + File 节点 + Variable/Constant + end_line + 跨包 EMBEDS | 解锁依赖分析、接口分析、代码导航 |
| 阶段二 | ACCEPTS/RETURNS + DECLARES + PROMOTES + Parameter/Result 节点 + LAUNCHES | 完善类型关系，解锁影响分析、调用链、并发 |
| 阶段三 | 时间属性版本化 + 三阶段增量入库 + 变更对比 API | 解锁版本对比、演进分析、增量更新 |
| 阶段四 | READS/WRITES 补全（Map 操作）+ CAPTURES + DEFERS + SENDS_TO/RECEIVES_FROM | 深化数据流分析、闭包分析、并发分析 |
| 阶段五 | TYPE_ASSERTS/ALIASES/UNDERLYING/CONVERTS_TO/CONSTRAINS + 泛型支持 + Schema 迁移框架 | 完善所有关系，框架成熟 |

## 附录 C：参考资料

- [Go Language Specification](https://go.dev/ref/spec) — 节点和关系设计的语言层依据
- [Neo4j Temporal Versioning Guide](https://dev.to/satyam_shree_087caef77512/a-practical-guide-to-temporal-versioning-in-neo4j-nodes-relationships-and-historical-graph-1m5g) — 时间属性版本化的生产实践
- [Neo4j Official Versioning Patterns](https://neo4j.com/docs/getting-started/data-modeling/versioning/) — Neo4j 官方推荐的四种版本化模式
- [Amazon Neptune Multi-Version Graph Management](https://www.aboutamazon.in/news/tech-blog/managing-multiple-versions-of-a-graph-atomically) — Amazon 图原子版本管理方案
- [Neo4j Codebase Knowledge Graph](https://neo4j.com/blog/developer/codebase-knowledge-graph/) — 代码知识图谱分析能力参考
- [GraphGen4Code](https://wala.github.io/graph4code/) — IBM 代码知识图谱工具包
- [FalkorDB Code Graph Analysis](https://www.falkordb.com/blog/code-graph-analysis-visualize-source-code/) — 代码图分析可视化
- [Axon Code Intelligence Engine](https://github.com/harshkedia177/axon) — 图驱动的代码智能引擎
