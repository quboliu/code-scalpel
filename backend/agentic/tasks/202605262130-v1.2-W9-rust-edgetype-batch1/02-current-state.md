# 02-现状：v1.2 W9 — Rust EdgeType batch 1

> task-id：202605262130-v1.2-W9-rust-edgetype-batch1

## 关键路径

### W8 已 ship

- `pkg/analyzer/rustanalyzer/symbols.go`：parseDocumentSymbols + mapSymbolToNode + LSP kind switch + parent_id 维护
- `pkg/analyzer/rustanalyzer/analyzer.go`：documentSymbol 响应 → parseDocumentSymbols → 11 NodeType
- analyzerVersion = `rustanalyzer-w8`

### EdgeType emit 0

`rg "EdgeType_EDGE_TYPE_" pkg/analyzer/rustanalyzer --glob '*.go' --glob '!**/*_test.go'` 实测 0 unique。

## 镜像基线：Java W4

| Java 落点 | 关键逻辑 | Rust 镜像目标 |
|---|---|---|
| `javajdt/analyzer.go:175-188` | 派生 CONTAINS / DECLARES 边（基于 parseResult.PackageName / file.Id / parent_id）| `rustanalyzer/analyzer.go` 同模式 |
| `javajdt/imports.go` | regex `^import\s+([\w.]+);` → IMPORTS 边 | `rustanalyzer/imports.go`：regex `^use\s+([\w:]+(?:::\*)?);` |
| `javajdt/typehierarchy.go` | jdt.ls typeHierarchy → IMPLEMENTS/EXTENDS | rust-analyzer 也有 typeHierarchy 但本期不依赖；W9 用 regex Tier 2 提 `impl Trait for Type` 和 `trait Foo: Bar` |

## W8 Node Id 约定（W9 复用）

- `file:<absPath>` for FILE
- `mod:<crate>::<module>` for MODULE
- `struct:<crate>::<module>::<Name>` for STRUCT
- `enum:<crate>::<module>::<Name>` for ENUM
- `trait:<crate>::<module>::<Name>` for INTERFACE
- `fn:<crate>::<module>::<Name>` for FUNCTION
- `method:<owner_id>.<Name>` for METHOD
- `field:<struct_id>.<Name>` for FIELD
- `const:<owner_id>.<Name>` for CONSTANT
- `static:<crate>::<module>::<Name>` for VARIABLE
- `typeparam:<owner_id>::<Name>` for TYPE_PARAM

## Rust 源码层规则速记（W9 Tier 2 regex 设计要点）

- `use foo::bar;` / `use foo::{a, b};` / `use foo::bar::*;` → IMPORTS
- `impl Trait for Type` → IMPLEMENTS（source=impl_block_regex）
- `impl<T: ...> Trait<T> for Type<T>` → 同上，strip 泛型
- `impl Type` → 无 Trait，不产 IMPLEMENTS（产 CONTAINS 的 method 已在 W8 处理）
- `trait Foo: Bar + Baz {` → EXTENDS Foo→Bar, Foo→Baz（source=supertrait_regex）

## 已知风险

- 跨模块 use 路径解析：`use crate::models::User` 应解析到 `struct:crate::models::User`；`use std::collections::HashMap` 是 external（is_external=true，target_id 用字符串）
- 当前 W8 fixture 已含 use / impl Trait for / trait supertrait 实例（见 `traits.rs` + `models/user.rs`），W9 不需扩 fixture，单测可直接复用
