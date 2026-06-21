# 04 验证

## A3（Go，worktree 内可跑）

```
$ gofmt -l pkg/analyzer/joern/      # 无输出 = clean
$ go vet ./pkg/analyzer/joern/...   # 无告警
$ go build ./...                    # exit 0
$ go test ./pkg/analyzer/joern/...
ok  github.com/quboliu/code-scalpel/backend/pkg/analyzer/joern  0.009s
```

新增测试（均 PASS）：
- `TestFrontendCommandSourceScoping`：默认 config 转发 `--exclude-regex DefaultExcludeRegex`，input dir 仍是首个 positional；显式空 `ExcludeRegex`（绕过 withDefaults）则不带该 flag。
- `TestDefaultExcludeRegexSemantics`：用 Go RE2（`^...$` 模拟 Java full-match）核对默认正则：排除 `redis-7.4.9/deps/...`、`docs_src/`、`tests/`、`node_modules/`、`target/`、`vendor/`、`third_party/`、`.git/`、`benches/`；保留 `redis-7.4.9/src/server.c`、`fastapi/routing.py`、`mysrc/depsolver.c`（**不**误命中 `deps` 段）、`leveldb/db/version_set.cc`、`tokio/src/runtime/mod.rs`。

原有 `TestAnalyzeRunsFrontendAndConverter` / `TestAnalyzeRejectsNonProtoOutput` 仍 PASS（exclude flag 不破坏既有 mock frontend 断言）。

## A1/A2（Scala，worktree 跑不了 Joern → 算法级 runtime 对账）

worktree 无 scala 工具链、不能 rebuild 镜像。采用「把 Scala helper 逐字 port 成 Python，喂 neo4j 导出的真实 TYPE_DECL/Package 数据」做症状级算法验证（数据为旧 buggy 脚本的产物，正是 before 基线）。`return`-in-`def`/while 模式与现有 `enclosingCallableId`（脚本 712/726 行）一致，已证在本 Joern 环境可编译。

### A1 类型映射 before→after（真实数据实跑）

| 语言 | TYPE_DECL | BEFORE | AFTER |
|---|---|---|---|
| Rust | 672 | Struct 613 / Interface 30 / Class 27 / Enum 1 / TypeAlias 1 | **Struct 672** |
| C | 14958 | Class 13091 / Struct 1629 / Enum 231 / Interface 7 | **DROPPED 12947 / Struct 1647 / Enum 208 / TypeAlias 156 / Class 0** |
| C++ | 1896 | Class 1668 / Struct 169 / Enum 55 / Interface 4 | **DROPPED 1493 / Class 220 / Struct 143 / Enum 32 / TypeAlias 8** |

逐项坐实（抽样核对真实 code）：
- Rust `BroadcastStream`：Interface→Struct（其 code 首声明行 `pub struct BroadcastStream<T> {`；旧因 doc 注释 `trait@futures_core::Stream` 误判）。30 个旧 Interface 全是 `pub struct`。
- Rust `StreamMap`：Class→Struct（code 为纯 doc 注释、无声明行 → default Struct；实为 `pub struct`）。
- Rust 旧 `Enum`(`BytesCodec`)/`TypeAlias`(`OpenOptions`) 均为 **doc 注释假阳性**（实为 struct）→ 修正为 Struct，**0 回归**；本语料 672 个 TYPE_DECL 中真声明关键字 enum/trait/type 各 0 个（rust2cpg 对本语料的 enum/trait 不以带关键字的 TYPE_DECL.code 体现）。
- C `get_dbits`：Class→DROPPED（code=裸函数名，函数幻影）。整词匹配额外修掉旧逻辑把 `con`**`struct`**`or`/`de`**`struct`**`or` 误判 Struct、`enum`erator/file`Num` 误判 Enum 的假阳性（如 `callbackKeyDestructor`、`zone_enumerator`、`clusterNodeNumSlaves` 均正确剔除）。
- C `typedef CRITICAL_SECTION sslLockType;` 类无关键字 typedef → TypeAlias（156 个真 typedef 别名得以保留，否则会随幻影一起被剔）。
- C++ `CountComparator`（`class ... : public Comparator {`）→ Class 保留；`AppendWithSpace`（code=`leveldb.AppendWithSpace:void(...)` 方法签名幻影）→ DROPPED。

结论：C 修后 **0 Class**（C 无类）、真 struct/enum/typedef 各归位、约 1.3 万函数幻影剔除；C++ 真类(220)/struct/enum/typedef 归位、约 1493 方法签名+`<global>` 幻影剔除；Rust 59 个 doc 假阳性全部修正、0 回归。

### A2 包派生 before→after（真实数据实跑）

| 语言 | Package 数 | BEFORE | AFTER（派生/保留）|
|---|---|---|---|
| C | 609 | 全 `<global>` | 派生 607（`src`306/`internal`214/`hiredis`24/`fpconv`3…），2 个 `<unknown>` 回退 |
| Python | 1130 | 全 `<global>` | 派生 1129（`fastapi`/`dependencies`/`security`…），1 回退 |
| C++ | 303 | 混合 | 派生 165（`db`/`util`/`table`…）+ **保留真命名空间 136**（`leveldb`123/`log`7/`crc32c`3/`config`1） |

结论：`<global>`/`<anonymous>` 占位名按 `path.Dir(file)` 派生为真实目录包；C++ 真命名空间（leveldb 等）原样保留，符合设计。

## 待 host 验证（worktree 不能 rebuild/deploy/reseed）

A1/A2 仅算法级对账，**最终须 host rebuild worker-joern + re-seed rust/cpp/c/py + live cypher 核对**（清单见 05-delivery）。极端注意：脚本驱动 4 语言，host rebuild 后须确认 4 语言 frontend 均不报错、节点数非清零。
