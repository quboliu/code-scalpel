# 02 现状分析 — runtime 坐实

> 方法：只读 cypher 连 `codescalpel-neo4j`（主栈，:7687）看 4 个 Joern 项目的真实节点属性 + 只读 probe worker-joern 容器内 frontend `--help`。密码从容器自身 `NEO4J_AUTH` env 内取，不 echo/不落盘。

## 项目→语言映射（按文件扩展名坐实）

| project_id | 语言 | 文件 | 总节点 |
|---|---|---|---|
| `55e05f18-c019-429e-b2fa-0beb0f0046f9` | Rust | 4615 .rs | 53409 |
| `6455bdcd-6563-442b-91ed-bcbb4a29aea3` | C++ | 2363 .cc / 951 .h | 72693 |
| `98970ff4-d24a-41d4-9d7a-7192fba236b3` | C | 18652 .c / 9233 .h | 1147139 |
| `406d978f-9831-4fad-a055-4f120e5f3566` | Python | 17299 .py | 475820 |

（另有 Go×2 / Java / TS，非本任务范围。）

## A1 类型映射 OOP 偏置（`cpg-to-ir.sc:338-359`）

现状逻辑：`Mapping.nodeType(label, code, kind)`，`raw=(code+" "+kind).toLowerCase`，对 TYPE_DECL 按 `raw.contains("interface"|"trait")`→Interface、`contains("struct")`→Struct、`contains("enum")`→Enum、`contains("alias")`→TypeAlias、else→Class。`code`/`cpg_label` 等属性确认落进 neo4j（可核对）。

### C（98970ff4）实测
- 类型节点标签分布：Class 13091 / NamedType 11340 / Struct 1629 / Enum 231 / Interface 7。
- C「Class」节点抽样：`get_dbits`/`build_fp`/`normalize`，cpg_label=TYPE_DECL，**`code`=裸函数名本身**（如 `"get_dbits"`），无任何类型关键字。
- **13096 个 TYPE_DECL 中 10753 个与某个 Method 的 qualified_name 完全相同** → 这是 c2cpg「每函数一个 method-type TYPE_DECL」幻影，不是源码级类型。Method 共 14474 个。
- 结论：C 的 13091「Class」绝大多数是函数幻影；真正 C 类型只有 struct(1629)/enum(231)。C 无 class 概念。

### C++（6455bdcd）实测
- 类型节点：Class 1668 / NamedType 408 / Struct 169 / Enum 55 / Interface 4。
- C++「Class」抽样混合：真类 `class CountComparator : public Comparator {`（code 含 `class`）、`class RandomGenerator {`、`class Stats {`；幻影 `AppendWithSpace`（code=`leveldb.AppendWithSpace:void(std.string*,leveldb.Slice)` 方法签名格式）；`<global>`（code=`<global>`）。
- 结论：真 C++ 类型 code 含 `class`/`struct`/`enum` 关键字；幻影是「方法签名格式」或 `<global>`，无类型关键字。

### Rust（55e05f18）实测
- 类型节点：Struct 613 / NamedType 122 / Interface 30 / Class 27 / Enum 1 / TypeAlias 1。
- TYPE_DECL 共 672，**与 Method 同名(twin)的 0 个** → rust2cpg **无函数幻影**，672 个全是真类型。Method 共 3064。
- 672 个 TYPE_DECL 中 `code` 含 `"struct "` 的 630、含 `"trait "` 的 6、含 `"enum "` 的 1。
- **误判根因坐实**：`BroadcastStream` 实为 `pub struct BroadcastStream<T>`，但 doc 注释里有 `/// [`Stream`]: trait@futures_core::Stream`。现行逻辑 `contains("trait")` 优先级高于 `contains("struct")` 且扫描整段含 doc 注释的 code → 误判 Interface。30 个「Interface」皆此类。
- `StreamMap`/`WatchStream`/`File`/`CancellationToken`/`DelayQueue` 等 27「Class」：实为 `pub struct`，但 rust2cpg 把 `code` 设成了**超长 doc 注释**（声明关键字被 doc 淹没/截断），故不含 `struct ` 关键字 → 落到 default Class。Rust 无 class 概念。
- 结论：Rust 类型种类应从**声明行关键字**派生（跳过 doc/attr 行），default 应为 Struct 而非 Class。

### Python（406d978f）实测
- 类型节点：Class 8897（全 Class）。抽样 `ANY`/`Item<meta>`/`<body>`/`<metaClassCallHandler>`，多数 `code` 为 NULL、合成名。
- 审计未将 Python 类型映射列为缺陷 → 本任务**不动 Python 类型逻辑**，保留现行 generic 行为，Python 噪音交 A3。

## A2 包层（`cpg-to-ir.sc:341`）

现状：`NAMESPACE_BLOCK → Package`，name/qn 取 Joern 的 namespace 名。
- C：609 个 Package **全 name=`<global>`**，但每个 NAMESPACE_BLOCK **带 `file` 属性**（如 `redis-7.4.9/deps/fpconv/fpconv_dtoa.c`），qn=`<file>:<global>`。
- Python：name 全 `<global>`，每文件一个，带 `file`（如 `fastapi-0.115.14/docs_src/.../tutorial001.py`）。
- C++：**混合** — `<global>`(136) / `leveldb`(123 真命名空间) / `<anonymous>`(31) / `log`(7) / `crc32c`(3) / `config`(1)。
- 结论：占位名（`<global>`/`<anonymous>`/`<unknown>`/`<unresolvedNamespace>`/空/`<` 开头）按 `path.Dir(file)` 派生；真命名空间（leveldb 等）保留。

## A3 source-scoping（`pkg/analyzer/joern/analyzer.go:216-229`）

现状：`frontendCommand` 只传 `[sourcePath, --output, cpgPath]`，frontend 跑整个 rootDir。审计：fastapi 仅 44/1129 文件(3.9%)是库代码（681 docs_src + 382 tests）；redis 421/608(69%)是 vendored deps。

probe 实测（worker-joern 容器内 `--help`，只读）：rust2cpg / c2cpg.sh / pysrc2cpg **三者均支持** `--exclude <file1>` 与 `--exclude-regex <value>`（"paths relative to input-dir are matched"）。pysrc2cpg 另有 `--ignore-dir-names` 等。→ 用三者通吃的 `--exclude-regex` 实现，不猜 API。

## 调用链

`worker → analyzer.JoernAnalyzer.Analyze → runFrontend(frontendCommand)`（A3 注入 exclude）`→ runConverter(cpg-to-ir.sc)`（A1/A2）`→ IR proto → 上游存储/projection`。
