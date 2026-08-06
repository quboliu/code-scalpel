# Phase B3: cpg-to-ir.sc enrichment — Joern frontend 边覆盖提升

> Joern v4 的 rust2cpg / c2cpg / pysrc2cpg 实测在 Code Scalpel 4 个 fixture（tokio/redis/leveldb/fastapi）
> 只产 **6 类边**：CONTAINS / DEFINES / REFERENCES / CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH。
> 对比 Go 19 类 / Java SootUp 14 类，差距太大。需要从 Joern CPG **节点 properties** 派生更多边类型。

---

## 0. Why

用户硬目标：所有语言图谱质量对标 Go（17 跨语言 baseline 类）。当前 Joern 路线只 6 类。

实测原因：rust2cpg / c2cpg / pysrc2cpg 不直接 emit 很多语义边类型；
但 CPG **节点 properties** 含足够信息推导（例如 CALL 节点的 `methodFullName` 指向 callee）。

cpg-to-ir.sc 现有逻辑只看 **edge labels**（"AST" / "CALL" / "BINDS" / "REACHING_DEF" 等），
没扫节点 properties 派生。本 Phase B3 补这块。

---

## 1. 实施目标

把 4 个 Joern 输出从 6 类边扩到 ≥ **10 类**，覆盖：

- ✅ CONTAINS / DEFINES / REFERENCES / CFG_NEXT / CFG_TRUE_BRANCH / CFG_FALSE_BRANCH（已有）
- 🆕 **CALLS**：扫所有 CALL 节点（NodeKind="CALL"），从 `methodFullName` property 找
  enclosing method（用现有 enclosingCallableId 逻辑），再用 methodFullName 在 typeByFullName
  /  全局 method index 找 callee 节点；emit 一条 CALLS 边
- 🆕 **IMPORTS**：扫 IMPORT 节点（NodeKind="IMPORT"），按 `importedAs` / `importedEntity`
  property 找 target 节点；emit IMPORTS 边
- 🆕 **IMPLEMENTS / EXTENDS**：现有 TYPE_DECL.inheritsFromTypeFullName 推导逻辑在 line 530-544，
  确保 c2cpg / rust2cpg / pysrc2cpg 的 TYPE_DECL 也走这条路径（可能需要查 c2cpg / rust2cpg 实际
  property 名称，可能不是 inheritsFromTypeFullName 而是 baseTypeFullName / superClassFullName）
- 🆕 **ACCEPTS / RETURNS**：METHOD 节点的 `parameterTypes` / `methodReturnType` property，
  在 c2cpg 等较弱 frontend 可能不通过 EVAL_TYPE edge 走，而是放节点 prop。需 fallback。

---

## 2. 验证方式

用 W1 已下载的 fixture 跑 cpg-to-ir.sc，对比新旧 edge type count：

```
# 跑 tokio fixture（Rust）
cd agentic/tasks/202605270615-w1-joern-benchmark
./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin

# 跑 cpp-mini（如有 / 否则用 /tmp/joern-cache 现有 cpg）
# 跑 python fixture
```

最低硬目标：4 个 Joern 输出每个 ≥ **10 类边**（基线 6 → 4 类提升）。

加分目标：≥ 12 类边（接近 Java SootUp 的 14）。

---

## 3. 实施约束

- **不动 cpg-to-ir.sc 之外的文件**（不动 Go shim / Dockerfile / docker-compose）
- **不破现有 6 类输出**（regression test：tokio 的 CONTAINS=47334 等数字不应大幅下降）
- **ADR-0004 词表合规**（cpg-to-ir.sc 已有 `Mapping.edgeAllowed` domain/range 检查，新边也要走）
- **strict-one + strong-edge self-loop dedup** 已存在 dedup 逻辑（line 546-558），保留
- **commit message 中文**
- **不要 git commit**（Claude 端 cp 落 main + commit）

---

## 4. 起点资料

| 资料 | 路径 |
|---|---|
| 现 cpg-to-ir.sc | `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`（579 行） |
| 现 mapping 文档 | `agentic/tasks/202605270615-w1-joern-benchmark/02-cpg-to-adr-mapping.md` |
| Joern CPG schema 参考 | https://docs.joern.io/cpgql/cpg-data-model/ |
| ADR 词表 | `docs/adr/0004-vocabulary-domain-range.yaml` |
| 现 Joern install | `agentic/tasks/202605270615-w1-joern-benchmark/joern-install/` |
| 现 cached CPG | `agentic/tasks/202605270615-w1-joern-benchmark/work/` (tokio/cpp-mini) |
| 现 fixture | `agentic/tasks/202605270615-w1-joern-benchmark/fixtures/` |
| Phase B1 修复 | line 504-525 (REACHING_DEF → READS/WRITES) |

---

## 5. 完成后

1. 在 `agentic/tasks/202605271320-v1.3-phaseb3-cpg-enrich/` 写 01-05 + commands.md
2. **不要 git commit** —— Claude 端 cp 落 main + commit
3. codex-output.log 不要管
