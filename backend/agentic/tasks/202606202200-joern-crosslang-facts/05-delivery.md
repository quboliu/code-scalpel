# 05 交付总结与闭环

> task：202606202200-joern-crosslang-facts（P 级）。Joern 上游 facts 根因修复 Wave B（A1/A2/A3）。
> **状态：已闭环（2026-06-22）** —— host reseed（06-21 前序流水线）+ live cypher 核验（06-22，3 只读 subagent + 主控独立复核）全部完成，rust/cpp/py/c 四语言 A1/A2/A3 live 坐实。详见 04「host live 验证」节。

## 一句话结论

`cpg-to-ir.sc` 的 OOP 偏置（A1）+ `<global>` 包（A2）与 `analyzer.go` 无 source-scoping（A3）三处根因已修，**并已 live 落地坐实**：rust/c active Class=0、cpp 真类 211、py `<global>` 1130→1、四语言 deps/tests 泄漏全 0。A3 worktree 内 `go build/vet/test` 全绿；A1/A2 算法级对账（rust 672 / c 14958 / cpp 1896 个 TYPE_DECL、c 609 / py 1130 / cpp 303 个 Package）经 host re-seed + live cypher 逐条印证。

## 改了什么 + 理由

### A1 语言感知类型映射（`cpg-to-ir.sc`，`Mapping.nodeType` 加 `language` 参数）
- **Rust**：新增 `rustTypeKind`，从**声明行**（跳过 `/`、`*`、`#` 开头的 doc/block-comment/attribute 行、剥离 `pub`/`pub(...)`/`unsafe`/`default`/`auto`）读关键字：struct/union→Struct、enum→Enum、trait→Interface、type→TypeAlias；找不到声明关键字（doc-only code）→ default Struct。**理由**：旧逻辑对整段含 doc 注释的 code 做子串匹配，doc 链接 `trait@...` 抢先命中 Interface；实测 Rust 0 函数幻影、本语料全是 struct，default Struct 安全且 0 回归。
- **C/C++**：新增 `cTypeKind` + 整词匹配 `containsWord`：enum→Enum、union/struct→Struct、（仅 cpp）class→Class、typedef→TypeAlias、**其余→None（剔除）**。**理由**：c2cpg 给每个 C/C++ 函数吐一个 method-type TYPE_DECL（C: code=裸函数名，10753/13096 与 Method 同名；C++: code=方法签名）+ `<global>` 幻影，旧逻辑全判 Class。整词匹配同时修掉 `con`*struct*`or`/`enum`*erator* 这类子串假阳性。剔除而非 relabel→Struct：因它们是函数、不是类型，relabel 等于换标签的同一 bug（违背根因/不糊弄），且会让 C 显示约 1.5 万假 struct（地图灾难）；功能不丢——对应 Method 节点本就独立存在。
- **Python / 其它**：原样走 `genericTypeDecl`（旧逻辑逐字保留），**零行为变化**。

### A2 从目录派生包（`cpg-to-ir.sc`，irNodes 构建处 + `Mapping.packageIdentity`/`dirPackage`）
- NAMESPACE/NAMESPACE_BLOCK 节点：占位名（空 / `<` 开头）按 `path.Dir(file)` 派生（qn=目录路径、name=末段，对标 map_geojson.go:255）；真命名空间（C++ `leveldb` 等）保留。**理由**：Joern 对 C/py 每文件吐 `<global>`，全塌一个包；目录派生还原真实分包，且不改节点 id（不动任何边）。

### A3 source-scoping（`pkg/analyzer/joern/analyzer.go` + 测试）
- `JoernConfig` 加 `ExcludeRegex`，`DefaultConfig` 给两档默认正则（硬排除 deps/vendor/node_modules/.git/dist/build/target… + 默认排除可调 docs/examples/benches/tests…），`frontendCommand` 追加 `--exclude-regex`（三 frontend 均支持，已 probe 坐实）。**理由**：旧实现跑整个上传归档，库代码被 deps/docs/tests 淹没（fastapi 3.9%、redis 31% 才是库本体）。

## 可测 vs 待 host rebuild

- **已在 worktree 验证**：A3 全部（go build/vet/test，含 2 新测试）；A1/A2 算法级（Python port 跑 neo4j 真实全量数据，before→after 见 04）。
- **待 host**：rebuild worker-joern 镜像（脚本 build 进 `/opt/cpg-to-ir.sc`）+ re-seed rust/cpp/c/py + live cypher 核对。**worktree 绝不 rebuild/deploy/reseed**。

## 逐语言预期 before→after（host re-seed 后应见）

- **Rust**：类型节点旧 {Struct613/Interface30/Class27/Enum1/TypeAlias1} → 新全 Struct（叠加 A3 排除 deps 后绝对数下降）。`BroadcastStream`/`StreamMap` 应为 Struct，无 Class/Interface。
- **C**：旧 {Class13091/Struct1629/Enum231} → 新 {Class **0**/Struct~1647/Enum~208/TypeAlias~156}，约 1.3 万函数幻影消失（叠加 A3 排除 `deps/` 后再大幅下降）。
- **C++**：旧 {Class1668/Struct169/Enum55} → 新 {Class~220/Struct~143/Enum~32/TypeAlias~8}，约 1493 方法签名+`<global>` 幻影消失。
- **Python**：类型映射不变（本任务未动）；包名从全 `<global>` → 目录派生；A3 排除 docs_src/tests 后文件数从 1129 降到 `fastapi/` 库本体量级。
- **包（A2）**：C/py 不再全 `<global>`（C→src/internal/hiredis…，py→fastapi/dependencies…）；C++ 保留 leveldb/log/crc32c 真命名空间。

## host 该跑的清单（rebuild + reseed + 验证）

1. **rebuild**：`docker compose -f deployments/docker-compose.yml build worker-joern`（脚本 COPY 进镜像）。建议**先单语言灰度**（rust 体量小、语义最清晰、0 幻影风险）。
2. **reseed**：重新触发 rust/cpp/c/py 4 项目分析（先 rust 验证 OK 再放 c/cpp/py；C 体量最大放最后）。
3. **live 核对**（只读 cypher，密码走 shell 不 echo）：
   - A1：每语言 `MATCH (n:Class) WHERE n.project_id=$pid RETURN count(*)` → C 应≈0；Rust 应=0；C++ 仅真类。再看 Struct/Enum/TypeAlias 是否归位；抽查 `BroadcastStream`(Rust)→Struct、`get_dbits`(C) 不再是 Class。
   - A2：每语言 `MATCH (n:Package) RETURN n.name,count(*)` → 不再全 `<global>`；C++ `leveldb` 仍在。
   - A3：每项目 `MATCH (n:File) RETURN count(*)` → 显著下降但**非清零**；确认 redis `deps/`、fastapi `docs_src/`/`tests/` 文件已不在图中。
4. **护栏**：任一语言 re-seed 后 frontend 报错 / 节点清零 → 立即回滚该语言、查 exclude 正则与 frontend 日志（回滚见 03）。
5. （可选）projection 侧地图/domain 是否因真实包名而分层改善——属 Wave C，不在本任务收口范围。

## 关键决策（须 host 知悉）

A1 对 C/C++ 无关键字 TYPE_DECL 采**剔除（None）**而非任务原话「默认→Struct」——runtime 证据（C 10753/13096 与 Method 同名、code=裸函数名）证明它们是函数幻影非类型。若 host live 后倾向 relabel，改 `cTypeKind` 末位 `None`→`Some(Struct)`（C 分支）即一行。

## 闭环状态

- A3：**已闭环**（worktree 可验证范围内全绿）。
- A1/A2：**代码完成 + 算法级 runtime 对账完成，待 host rebuild/reseed/live 收口**（标记未最终闭环，阻塞点=worktree 不能 rebuild 镜像，按纪律由 host 执行）。
