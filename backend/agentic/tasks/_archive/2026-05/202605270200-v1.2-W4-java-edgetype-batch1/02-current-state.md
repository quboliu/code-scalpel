# 02-现状分析：W4 前现状

> task-id：202605270200-v1.2-W4-java-edgetype-batch1
> main HEAD：`5ac31a9`

---

## 1. W3 已产 (W4 基础)

`pkg/analyzer/javajdt/symbols.go parseDocumentSymbols` 已经 parse 出 NodeType 树：

```go
parseDocumentSymbols(raw, javaFile, rootDir) -> ([]*irv1.Node, pkgName string)
```

walk 树时记录的关系**没显式产 Edge**——W4 加入。

## 2. ADR-0004 SHACL 约束（W4 实施时遵循）

| EdgeType | source_types | target_types | 备注 |
|---|---|---|---|
| CONTAINS | PACKAGE / FILE / CLASS / INTERFACE / ENUM | FILE / CLASS / INTERFACE / ENUM / METHOD / FIELD / etc | 容器 → 内容 |
| DEFINES | CLASS / INTERFACE / ENUM | METHOD / FIELD / CONSTANT | 类型 → 成员 |
| DECLARES | FILE | CLASS / INTERFACE / ENUM | 文件 → 顶层声明 |
| IMPORTS | PACKAGE / FILE | PACKAGE / CLASS | 引入依赖 |
| IMPLEMENTS | CLASS | INTERFACE | one-to-many → 一 class 可 implement N interface |
| EXTENDS | CLASS / INTERFACE | CLASS / INTERFACE | many-to-many（Java single inherit class, multi inherit interface）|

W4 不能产 ADR-0004 dom/range 违规的 Edge。

## 3. LSP typeHierarchy 协议（W4 关键路径）

```
1. textDocument/prepareTypeHierarchy { position, textDocument }
   → 返回 TypeHierarchyItem[] (anchor)
2. textDocument/typeHierarchy/supertypes { item: TypeHierarchyItem }
   → 返回 TypeHierarchyItem[] (parents)
3. textDocument/typeHierarchy/subtypes
   → 返回 TypeHierarchyItem[] (children)
```

jdt.ls 1.40+ 都支持。

## 4. Java import 语句解析

Java import 形式：
- `import java.util.List;` — 单一 import
- `import java.util.*;` — wildcard
- `import static java.lang.Math.PI;` — static import

W4 简化：用 regex `^import\s+(static\s+)?([a-zA-Z_$][\w.$]*)\s*;` 扫文件首部（package 声明后到第一个 class 前的行）。

target NodeType：CLASS（如 java.util.List）或 PACKAGE（如 java.util.*）。

外部依赖（如 java.util.List）不在项目内 → 创建 placeholder Node + 标 `is_external=true`，或仅创建 IMPORTS 边 with target_id="external:java.util.List"（更轻量）。

W4 选**轻量方案**：target_id 用 `class:<full.qualified.name>` 字符串；不产新 placeholder Node；交由 v1.3+ 决定。

## 5. 现有 Edge 产出（v1.1 Go analyzer 参考）

`pkg/analyzer/golang/implements.go appendImplementsToIR` 已展示 v1.1 标准：
- `provenance` 必填
- `via_pointer` 等 specific props
- 跳过 dangling reference

W4 参考此模式实施。
