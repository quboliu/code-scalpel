# 03 方案设计（P 级）

## A1 语言感知类型映射（cpg-to-ir.sc）

### 候选方案
- 方案一（采纳）：把 `language` 线程进 `Mapping.nodeType`，按语言分派；C/C++/Rust 走专用派生，Python 及其它语言**原样走现行 generic 逻辑**。
- 方案二（弃）：在 projection 层修——审计已证 projection 修只能掩盖，根在 analyzer。
- 方案三（弃）：保留全 generic 子串匹配——即现状缺陷。

### 最终方案

`Mapping.nodeType(label, code, kind, language)`，仅 TYPE_DECL 分支按语言分派，其余分支与现行**逐字不变**：

- **rust**：`rustTypeKind(code)` 扫描**声明行**（跳过以 `/`、`*`、`#` 开头的 doc/block-comment/attribute 行），剥离 `pub` / `pub(...)` / `unsafe` / `default` 前缀后取首 token：
  - `struct` | `union` → Struct
  - `enum` → Enum
  - `trait` → Interface
  - `type` → TypeAlias
  - 找不到声明关键字（doc-only code，如 StreamMap）→ **default Struct**（Rust 无 class；实测 0 函数幻影，default Struct 安全）。
- **c**：`cTypeKind(code, "c")` 按整词关键字：`enum`→Enum；`union`|`struct`→Struct；**无类型关键字→None（剔除）**。剔除即 c2cpg 每函数 method-type 幻影（实测裸函数名 code、10753/13096 与 Method 同名）+ `<global>` 幻影。C 无 class。
- **cpp**：`cTypeKind(code, "cpp")`：`enum`→Enum；`union`|`struct`→Struct；`class`→Class；**无类型关键字→None（剔除）**（剔除方法签名幻影 + `<global>`）。
- **python / 其它**：原样走现行 generic TYPE_DECL 逻辑（interface/trait→Interface、struct→Struct、enum→Enum、alias→TypeAlias、default→Class）——**零行为变化**。

整词匹配 `containsWord`：`(^|非字母数字下划线)keyword(非字母数字下划线|$)`，避免 `reconstruct` 命中 `struct`、`structure` 误判。

### 关键决策与偏离说明（须 host 知悉）
- 审计/任务原话给的是「C: 默认→Struct」。但 runtime 证据显示 C 无关键字的 TYPE_DECL 是**函数幻影**（10753/13096 与 Method 同名、code=裸函数名），把它们 relabel 成 Struct 等于「13091 个假 Class」换成「13091 个假 Struct」——同一 bug 换标签，违背「根因/不糊弄」，且会让 C 看起来有约 1.5 万个 struct（地图灾难）。故采纳**剔除（None）**而非 relabel。功能不丢：对应 Method 节点本就独立存在，剔除的只是冗余 type-twin，悬挂边会被现有 `addEdge` 端点存在性检查自动滤除。
- 该剔除是单点、注释清晰的分支。若 host live 验证后倾向 relabel，把 `cTypeKind` 的 `None` 改成 `Some(Struct)`（C）即可，一行。

## A2 从目录派生包（cpg-to-ir.sc）

在 irNodes 构建处（name/qn 计算），对 `NAMESPACE_BLOCK`（及 `NAMESPACE`）节点：当 namespace 名是占位符（空 / `<` 开头，覆盖 `<global>`/`<anonymous>`/`<unknown>`/`<unresolvedNamespace>`）时，按 `path.Dir(filename)` 派生：qn=目录路径、name=末段；否则保留 Joern 的真命名空间名（如 C++ `leveldb`）。filename 取现有 `Reflect.str(n,"filename","fileName")`。对标 map_geojson.go:255 `path.Dir(FileID)`。
- 仅改 Package/Module 节点的 name/qn，**不改节点 id（仍 `cpg:<id>`）**，故不动任何边。
- 同目录多文件会产出多个同名 Package 节点（不同 id）——比全 `<global>` 好，且 projection/domain 按 `/` 分层即可消费；进一步「每目录单节点」合并属 Wave C，不在本次。

## A3 source-scoping（analyzer.go）

- `JoernConfig` 加 `ExcludeRegex string`；`DefaultConfig()` 给默认值；`withDefaults` 补默认。
- `frontendCommand` 在 `--output cpgPath` 后追加 `--exclude-regex <pattern>`（仅当非空）。三 frontend 均支持（已 probe 坐实）。
- 默认正则（Java full-match 语义，`String.matches`）整词目录段匹配，两档：
  - 硬排除（deps/构建产物）：`.git node_modules vendor deps third_party third-party dist build target out bin obj __pycache__ .venv venv site-packages`
  - 默认排除、文档标注可调（非库本体）：`docs docs_src doc examples example samples sample benchmarks benchmark benches bench tests test testdata fuzz`
- 模式：`(.*/)?(<names>)(/.*)?`，靠 `(/.*)?` 锚定段边界，避免 `depsolver.c` 误命中 `deps`。
- 可调：`ExcludeRegex` 置空即关闭排除；host 可按项目覆盖。

## 实施切片
1. A3（analyzer.go + 测试）——可本地构建+单测验证。
2. A1（cpg-to-ir.sc Mapping）——逐语言文档化 expected。
3. A2（cpg-to-ir.sc NAMESPACE_BLOCK 派生）。

## 兼容性
- Python / Go / TS / Java 不受 A1 影响（A1 只特化 c/cpp/rust，其余原样）。
- A3 对所有 Joern 语言生效；exclude 默认开，可置空回退。

## 回滚方案
- A3：`git revert` 或将 `ExcludeRegex` 默认置空（等价旧行为）。
- A1/A2：`git revert` cpg-to-ir.sc 改动，host rebuild 旧镜像、re-seed 即回到旧 facts。
- 脚本与镜像解耦：rollback 仅需还原脚本 + rebuild，无 schema 迁移、无数据破坏（neo4j 全 seed 数据，最坏 re-seed）。

## 灰度/分批发布建议
- host 先 rebuild worker-joern，**单语言**（建议先 rust：体量小、改动语义最清晰、0 函数幻影风险最低）re-seed + live cypher 核对 before→after，确认后再放 c/cpp/py。
- C 体量最大（114 万节点）放最后，观察剔除幻影后节点数下降幅度是否符合预期。

## 监控观察点（host re-seed 后 cypher 核对）
- A1：每语言 `Class` 标签数（C 应趋近 0；Rust 应为 0；C++ 仅剩真类）；`Enum`/`Struct`/`Interface` 是否回到源码真实形态；Rust `BroadcastStream` 应变 Struct，`StreamMap` 应 Struct。
- A2：每语言 `Package.name` 是否不再全 `<global>`；C++ `leveldb` 真命名空间是否保留。
- A3：每项目 `File` 节点数应显著下降（deps/docs/tests 被排除）但非清零；fastapi 应只剩 `fastapi/` 库代码量级、redis 应剔掉 `deps/`。
- 异常护栏：若某语言 re-seed 后节点数清零 / frontend 报错 → 立即回滚该语言、查 exclude 正则与 frontend 日志。

## 验证方案
- A3：worktree 内 `go build ./... && go test ./pkg/analyzer/joern/...`，贴真实输出。
- A1/A2：worktree 跑不了 Joern，逐语言 expected before→after（见 04），host rebuild+reseed+live 核对（清单见 05）。
