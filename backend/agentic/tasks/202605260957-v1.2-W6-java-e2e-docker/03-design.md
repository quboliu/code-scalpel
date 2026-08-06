# 03-方案设计：v1.2 W6 — Java JDT e2e in docker + ADR-0003 v0.5.0

> task-id：202605260957-v1.2-W6-java-e2e-docker

---

## 1. 关键决策（先列结论）

| 决策项 | 选择 | 备选 |
|---|---|---|
| e2e harness 形态 | **A. `cmd/spike-jdt/main.go` + `scripts/spike-java-e2e.sh` 套壳** | B. `//go:build e2e` test、C. 直 docker compose |
| 主 fixture | `example/testdata/java-spike/Sample.java`（已扩 W5）+ 加 `module-info.java` + 加 `Sample2.java` 跨文件调用 | 嵌 spring-boot 项目（重） |
| **+1 NT** | `MODULE`（`module-info.java`）| `RESULT`（Java void return 无名 result，难产生）|
| **+6 新 EdgeType** | `INSTANTIATES` / `REFERENCES` / `READS` / `WRITES` / `CAPTURES` / `LAUNCHES` | partial CFG（ADR §2.4 禁止）|
| **+5 ADR 审计** | 修正 W4 stale 单元格 `DEFINES` / `DECLARES` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS`（代码 W4 已实现，仅 ADR 没改）| — |
| ADR-0003 v0.5.0 | Java 列升 12 NT + 21 ✅/⚠️ ET（**比 kickoff §5 "22+" 差 1**）| 强加 CFG_NEXT Tier 2 凑数（破 ADR §2.4）|
| codex 派单 | spark + gpt55h 双跑 | — |
| 选优口径 | gpt55h 倾向（W2-W5 5 连），但本任务的 e2e bash harness 部分可用 spark | — |

### 1.1 与 kickoff §5 "EdgeType 22+" 的 1 项 gap

| 选项 | 含义 | 推荐 |
|---|---|---|
| **A. 接受 21 ET slip 1 项**，05-delivery 诚实记录 + 列后续 follow-up | Java-applicable unproduced ET 只剩 `CFG_NEXT/TRUE/FALSE`，ADR §2.4 明令禁止 partial CFG | ✅ **采用** |
| B. 加 `CFG_NEXT` Tier 2 syntactic heuristic 凑 22 | 破 ADR §2.4 "partial CFG 比 no coverage 更糟" | ❌ 不取 |
| C. 上 JDT Java AST 库（非 LSP）出 CFG | 重，需引入新依赖，超 W6 范围 | ❌ 推迟 |

W14/W15 Worker 接入真项目后再评估 CFG 是否必要。

---

## 2. e2e harness 设计

### 2.1 入口：`cmd/spike-jdt/main.go`

```go
// cmd/spike-jdt/main.go
package main

import (
    "context"
    "encoding/json"
    "flag"
    "fmt"
    "log"
    "os"
    "path/filepath"
    "time"

    "github.com/quboliu/code-scalpel/backend/pkg/analyzer/javajdt"
)

func main() {
    var (
        rootDir = flag.String("root", "/workspace/example/testdata/java-spike", "java source root")
        out     = flag.String("out", "", "write IR JSON to this path; empty = stdout")
        timeout = flag.Duration("timeout", 120*time.Second, "overall analyze timeout")
    )
    flag.Parse()

    ctx, cancel := context.WithTimeout(context.Background(), *timeout)
    defer cancel()

    cfg := javajdt.DefaultConfig()
    if v := os.Getenv("JDT_LS_HOME"); v != "" {
        cfg.JdtLsHome = v
    }
    analyzer := javajdt.New(cfg)

    started := time.Now()
    result, err := analyzer.Analyze(ctx, *rootDir)
    if err != nil {
        log.Fatalf("analyze: %v", err)
    }
    log.Printf("analyzed %d files / %d nodes / %d edges in %v",
        len(result.Nodes), len(result.Nodes), len(result.Edges), time.Since(started))

    payload, err := json.MarshalIndent(result, "", "  ")
    if err != nil {
        log.Fatalf("marshal: %v", err)
    }
    if *out == "" {
        fmt.Println(string(payload))
        return
    }
    if err := os.MkdirAll(filepath.Dir(*out), 0o755); err != nil {
        log.Fatalf("mkdir: %v", err)
    }
    if err := os.WriteFile(*out, payload, 0o644); err != nil {
        log.Fatalf("write: %v", err)
    }
    log.Printf("snapshot → %s", *out)
}
```

### 2.2 套壳脚本：`scripts/spike-java-e2e.sh`

```bash
#!/usr/bin/env bash
# v1.2 W6 e2e: run jdt.ls + analyzer in docker, snapshot IR, assert acceptance.
set -euo pipefail

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="${SPIKE_IMAGE:-cs-spike-java:v1.2}"
FIXTURE="${SPIKE_FIXTURE:-/workspace/example/testdata/java-spike}"
SNAPSHOT="${SPIKE_SNAPSHOT:-agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json}"

# 1. ensure image present
if ! docker image inspect "$IMAGE" >/dev/null 2>&1; then
    docker build -f deployments/docker/worker-java/Dockerfile -t "$IMAGE" "$REPO_ROOT"
fi

# 2. run e2e inside container
mkdir -p "$(dirname "$REPO_ROOT/$SNAPSHOT")"
docker run --rm \
    -v "$REPO_ROOT:/workspace" \
    -w /workspace \
    -e GOCACHE=/tmp/go-build-cache \
    "$IMAGE" \
    bash -c "/usr/local/go/bin/go run ./cmd/spike-jdt \
        -root '$FIXTURE' \
        -out '/workspace/$SNAPSHOT' \
        -timeout 5m"

# 3. host-side assertions
echo "[spike] snapshot: $SNAPSHOT"
NT_COUNT=$(jq '[.nodes[].type] | unique | length' "$REPO_ROOT/$SNAPSHOT")
ET_COUNT=$(jq '[.edges[].type] | unique | length' "$REPO_ROOT/$SNAPSHOT")
echo "[spike] NodeType kinds: $NT_COUNT"
echo "[spike] EdgeType kinds: $ET_COUNT"

# 验收: W6 目标 ≥12 NT + ≥21 ET (kickoff §5 22+ 缺 1; 后续 follow-up)
[[ "$NT_COUNT" -ge 12 ]] || { echo "FAIL: NodeType < 12"; exit 1; }
[[ "$ET_COUNT" -ge 21 ]] || { echo "FAIL: EdgeType < 21"; exit 1; }

echo "[spike] OK"
```

### 2.3 为什么选 A (cmd + script) 而不是 B (//go:build e2e)

| 维度 | A: cmd + script | B: //go:build e2e |
|---|---|---|
| docker 内调用 | `go run ./cmd/spike-jdt` 简洁 | `go test -tags=e2e` 需要 test infra 在容器里 |
| 复用性 | binary 可以独立跑（不依赖 test framework）| 仅限测试 |
| 后续 W14 Worker 接入 | binary 可以直接被 Worker 调用做 smoke | test 必须 wrap |
| assertion | shell `jq` + exit code | Go testing.T |
| snapshot 落盘 | 直接 `os.WriteFile` | 需要 t.TempDir 处理 |

A 胜在简洁 + 复用。

---

## 3. fixture 升级

### 3.1 在 `example/testdata/java-spike/` 下加文件

#### 3.1.1 `module-info.java`（**新文件**，触发 MODULE 节点）

```java
module com.example.spike {
    exports com.example;
}
```

#### 3.1.2 `Sample.java`（**修改**：加 lambda + new + Thread）

```java
package com.example;

import java.util.List;
import java.util.function.Function;

public class UserService<T extends Comparable<T>> implements Repository {
    private final Logger logger;

    public UserService(Logger logger) {
        this.logger = logger;
    }

    public T save(T entity) throws RuntimeException {
        return entity;
    }

    public String greet(String name) {
        // CAPTURES + READS: lambda 捕获 logger / name
        Function<String, String> upper = s -> {
            logger.log(name);  // captures: logger, name
            return s.toUpperCase();
        };
        // INSTANTIATES: new
        StringBuilder sb = new StringBuilder("hello ");
        sb.append(upper.apply(name));
        // WRITES: 写局部变量 sb
        // LAUNCHES: 启线程
        new Thread(() -> logger.log("async log")).start();
        // CONVERTS_TO / TYPE_ASSERTS: 仍保留 W5 cast
        Object o = (Object) name;
        return sb.toString() + o;
    }
}

interface Repository {
    Object save(Object o);
}

interface Logger {
    void log(String msg);
}
```

#### 3.1.3 `Sample2.java`（**新文件**，跨文件调用 + 实例化）

```java
package com.example;

public class App {
    public static void main(String[] args) {
        UserService<String> svc = new UserService<>(new ConsoleLogger());
        System.out.println(svc.greet("world"));
    }
}

class ConsoleLogger implements Logger {
    @Override
    public void log(String msg) {
        System.out.println(msg);
    }
}
```

### 3.2 fixture 预期产出（最低线）

- 节点：1 MODULE + 1 PACKAGE + 3 FILE + 6 类型（UserService/Repository/Logger/App/ConsoleLogger + module）+ 多 METHOD/FIELD/VARIABLE/PARAMETER/TYPE_PARAM/CONSTANT = **≥ 30 节点 / 12+ NodeType 种类**
- 边：
  - CONTAINS / DEFINES / DECLARES（W4）
  - IMPORTS / IMPLEMENTS / EXTENDS（W4，cross-class）
  - ACCEPTS / RETURNS / FIELD_OF_TYPE / CALLS / PANICS_WITH / TYPE_PARAM_OF（W5）
  - CONSTRAINS / TYPE_ASSERTS / CONVERTS_TO（W5）
  - **新 INSTANTIATES**：`new UserService<>(new ConsoleLogger())` / `new StringBuilder(...)` / `new Thread(...)` ≥ 3
  - **新 LAUNCHES**：`new Thread(...).start()` ≥ 1
  - **新 CAPTURES**：lambda 捕获 logger / name ≥ 2
  - **新 REFERENCES**：兜底引用（namespace ref，至少标 1 个 fixture case）≥ 1
  - **新 READS**：`logger.log(name)` 读 logger / `sb.toString()` 读 sb ≥ 2
  - **新 WRITES**：`sb.append(...)` 写 sb / 初始化语句 ≥ 1
  - 总 EdgeType 种类 = 15（W5）+ 6（W6）= **21 种**

---

## 4. +1 NT MODULE 实施

### 4.1 LSP 路径

jdt.ls 1.41.0 对 `module-info.java` 走标准 documentSymbol，返回 kind=Module（LSP `SymbolKind = 2`）。

新增 `pkg/analyzer/javajdt/module.go`：

```go
package javajdt

import (
    irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

const lspKindModule = 2

func moduleNodeFromSymbol(sym DocumentSymbolRaw, relPath string) *irv1.Node {
    return &irv1.Node{
        Id:            "module:" + sym.Name,
        Type:          irv1.NodeType_NODE_TYPE_MODULE,
        Name:          sym.Name,
        QualifiedName: sym.Name,
        Location:      &irv1.Location{FilePath: relPath, LineStart: int32(sym.Range.Start.Line + 1)},
        Properties: map[string]string{
            "provenance": "static",
        },
    }
}
```

在 `symbols.go::walkSymbols` 顶层识别 kind=2 → 产 MODULE 节点。

### 4.2 fixture 路径

`example/testdata/java-spike/module-info.java` 触发 jdt.ls 把它作为 Module，walkSymbols 解析 kind=2 顶层 symbol → 产 `MODULE` 节点（id=`module:com.example.spike`）。

### 4.3 Risk

jdt.ls 在 isolated 文件分析（没真 module-path）时可能仍返回 kind=Module 顶层 symbol（已确认 jdt.ls 1.41.0 行为）。如真跑发现 kind 不是 2，降级到从 `module-info.java` 源码 regex `^module\s+([\w.]+)`。

---

## 5. +6 新 EdgeType 实施

### 5.1 `INSTANTIATES`（Tier 2 regex）

新文件 `pkg/analyzer/javajdt/expressions.go`：

```go
var reNewExpr = regexp.MustCompile(`\bnew\s+([A-Z][\w.]*(?:<[^>]*>)?)\s*\(`)

func parseInstantiations(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
    var edges []*irv1.Edge
    typeIndex := indexDefinedTypes(nodes)  // 同一 fixture 内 Class/Interface map
    src := string(contents)
    matches := reNewExpr.FindAllStringSubmatchIndex(src, -1)
    for _, m := range matches {
        rawType := src[m[2]:m[3]]
        // strip generics: UserService<String> → UserService
        plainType := stripGenerics(rawType)
        targetID := canonicalTypeID(plainType, typeIndex)
        sourceMethod := enclosingMethodByByteOffset(src, m[0], nodes)
        if sourceMethod == nil {
            continue
        }
        edges = append(edges, heuristicEdge(
            sourceMethod.Id, targetID,
            irv1.EdgeType_EDGE_TYPE_INSTANTIATES,
            "heuristic_java_new_expr",
        ))
    }
    return edges
}
```

- provenance=`heuristic_java_new_expr`
- 不识别 `new int[]{...}` 数组（regex 限大写开头）
- 不识别 `Foo::new` method reference（W6 内不做）

### 5.2 `LAUNCHES`（Tier 2 regex）

`expressions.go` 加：

```go
var reLaunch = regexp.MustCompile(`\bnew\s+Thread\s*\(.*?\)\s*\.start\s*\(\s*\)|executor\.(?:submit|execute)\s*\(`)

func parseLaunches(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
    // 类似 §5.1 但产 LAUNCHES
}
```

- provenance=`heuristic_java_thread_launch`
- 只识别 `new Thread().start()` 与 `executor.submit/execute(...)`；非完整覆盖

### 5.3 `CAPTURES`（Tier 2 regex + scope walk）

新文件 `pkg/analyzer/javajdt/lambdas.go`：

```go
var reLambda = regexp.MustCompile(`\(([^)]*)\)\s*->\s*\{?`)

func parseCaptures(contents []byte, file *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
    // 1. 找所有 lambda 表达式 (regex)
    // 2. 找 lambda 体内引用的 identifier
    // 3. 与 enclosing method 的局部变量 / 参数 / 外层 field 对比
    // 4. 引用了外层 → 产 CAPTURES 边 (lambda → captured var)
    // ...
}
```

- provenance=`heuristic_java_lambda_capture`
- 简化实现：lambda 体内出现 `\b<name>\b` 且 name 不是 lambda 自己的 param → 算 capture
- 已知误报：不区分 capture by-ref vs by-value（Java effectively final）

### 5.4 `READS` / `WRITES`（Tier 2 regex）

`expressions.go` 加：

```go
// WRITES: assignment, compound assign, ++, --, ...
var reAssign = regexp.MustCompile(`\b(\w+)\s*(?:=|\+=|-=|\*=|/=|%=)[^=]`)
var reIncDec = regexp.MustCompile(`(\+\+|--)\s*(\w+)|(\w+)\s*(\+\+|--)`)

// READS: method call receiver / argument / right-hand-side
// 简化：所有 identifier 出现都算 READ，除非匹配 WRITES 模式
```

- provenance=`heuristic_java_data_flow_regex`
- **限制**：只看单文件内 identifier；不解析 receiver expression（`obj.field = x` 算 `obj` READ + `field` WRITE）
- **如 jdt.ls 1.41.0 真实可用 `documentHighlight`（kind=Read/Write）**，升级到 Tier 1（详见 §5.4.1）

#### 5.4.1 升 Tier 1 路径（备选，留 W7 选做）

```go
// LSP textDocument/documentHighlight on identifier
// returns []DocumentHighlight { range, kind: Text|Read|Write }
client.Request("textDocument/documentHighlight", {
    textDocument: {uri},
    position: {line, character},
})
```

如 jdt.ls 真返回 `kind=2 (Read)` / `kind=3 (Write)`，产 Tier 1 边 `provenance=static`。
W6 主线先实现 Tier 2 regex（保证 ship），Tier 1 升级留 W7 follow-up。

### 5.5 `REFERENCES`（Tier 2 regex）

兜底产出：源码内任意大写开头 identifier 引用未匹配前述任何边类型者 → REFERENCES。

```go
var reTypeRef = regexp.MustCompile(`\b([A-Z][\w.]*)\b`)
```

- provenance=`heuristic_java_type_ref_fallback`
- 必须 dedupe：同 source method → 同 target 只产一条
- **可能噪音**：包名前缀 / 关键字（`String` / `Object`）很多；用类型 index 过滤掉本 fixture 已识别的边

---

## 6. ADR-0003 v0.5.0 更新

### 6.1 NodeType 单元格

| NodeType | Java 当前 | Java 新（v0.5.0）|
|---|---|---|
| `MODULE` | ❌（treesitter Java 暂未产）| ✅（JDT documentSymbol kind=Module + module-info.java）|
| `PACKAGE` | ❌（treesitter Java 暂未产 PACKAGE 节点）| ✅（JDT package declaration + walkSymbols）|
| `FILE` | ❌（treesitter Java 暂未产）| ✅（每 .java 文件产 FILE 节点）|
| `VARIABLE` | ❌（treesitter 未识别 Java field 为 VARIABLE）| ✅（JDT kind=13）|
| `CONSTANT` | ❌（treesitter 未识别 static final）| ✅（JDT kind=14）|
| `FIELD` | ❌（treesitter 暂未提取 Java field）| ✅（JDT kind=8）|
| `PARAMETER` | ❌（treesitter 暂未产 PARAMETER）| ✅（JDT kind=8 inside METHOD）|

### 6.2 EdgeType 单元格

| EdgeType | Java 当前 | Java 新（v0.5.0）|
|---|---|---|
| `DEFINES` | ❌（treesitter 暂未产 DEFINES 边）| ✅（W4 walkSymbols 推导）|
| `DECLARES` | ❌（treesitter 暂未产 DECLARES）| ✅（W4 file → top-level type）|
| `IMPORTS` | ❌（treesitter 暂未提取 Java import）| ✅（W4 regex import 解析）|
| `IMPLEMENTS` | ❌（treesitter 暂未提取 Java implements）| ✅（W4 typeHierarchy interface supertypes）|
| `EXTENDS` | ❌（treesitter 暂未提取 Java extends）| ✅（W4 typeHierarchy class supertypes）|
| `INSTANTIATES` | ❌（treesitter 暂未提取 `new Foo()`）| ⚠️（Java `new` regex heuristic）|
| `READS` | ❌（treesitter 暂未做数据流分析）| ⚠️（Java identifier regex heuristic）|
| `WRITES` | ❌（同上）| ⚠️（Java assignment regex heuristic）|
| `CAPTURES` | ❌（treesitter 暂未提取 Java lambda）| ⚠️（Java lambda regex heuristic + scope walk）|
| `LAUNCHES` | ❌（treesitter 暂未识别 new Thread / ExecutorService）| ⚠️（Java thread/executor regex heuristic）|
| `REFERENCES` | ❌（treesitter 暂未产）| ⚠️（Java identifier fallback heuristic）|

### 6.3 v0.5.0 history 行

```markdown
| 0.5.0 | 2026-05-26 | **Java JDT Worker W6 收口**：Java 列新增 +1 NodeType (`MODULE`)；+6 EdgeType 升 ⚠️ (`INSTANTIATES` / `READS` / `WRITES` / `CAPTURES` / `LAUNCHES` / `REFERENCES`, 全 Tier 2 heuristic)。同时审计修正 W3/W4 stale 单元格：+6 NodeType (`PACKAGE` / `FILE` / `VARIABLE` / `CONSTANT` / `FIELD` / `PARAMETER`) + +5 EdgeType (`DEFINES` / `DECLARES` / `IMPORTS` / `IMPLEMENTS` / `EXTENDS`) 从 ❌（treesitter）升 ✅（JDT）。Java 累计：**12 NodeType + 21 EdgeType ✅/⚠️**（kickoff §5 EdgeType 22+ 差 1，作 W7 follow-up；不强加 partial CFG 以遵循 §2.4）。 | task `202605260957-v1.2-W6-java-e2e-docker` |
```

---

## 7. 文件改动清单

| 文件 | 操作 | 用途 |
|---|---|---|
| `cmd/spike-jdt/main.go` | **新** | e2e binary 入口 |
| `scripts/spike-java-e2e.sh` | **新** | docker 套壳 + assertion |
| `pkg/analyzer/javajdt/module.go` | **新** | MODULE NodeType 产出 |
| `pkg/analyzer/javajdt/expressions.go` | **新** | INSTANTIATES / LAUNCHES / READS / WRITES / REFERENCES 产出 |
| `pkg/analyzer/javajdt/lambdas.go` | **新** | CAPTURES 产出 |
| `pkg/analyzer/javajdt/symbols.go` | 改 | 识别 kind=Module；接 MODULE 节点 |
| `pkg/analyzer/javajdt/analyzer.go` | 改 | Analyze 加 W6 边产出 hook；`analyzerVersion = "javajdt-w6"` |
| `pkg/analyzer/javajdt/*_test.go`（5+ 个新增/修改）| 改 + 新 | 单测覆盖 W6 所有新边/节点 |
| `example/testdata/java-spike/module-info.java` | **新** | MODULE fixture |
| `example/testdata/java-spike/Sample.java` | 改 | 加 lambda + new + Thread + 引用 |
| `example/testdata/java-spike/Sample2.java` | **新** | 跨文件调用 + 实例化 |
| `agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json` | **新** | e2e 真跑 snapshot |
| `docs/adr/0003-vocabulary-coverage-matrix.md` | 改 | §6 ADR 表 + v0.5.0 history |

---

## 8. 验收门槛

- ✅ `go build ./...`
- ✅ `go vet ./pkg/analyzer/javajdt/... ./cmd/spike-jdt/...`
- ✅ `go test ./pkg/analyzer/javajdt/... -v -count=1`
- ✅ `bash scripts/spike-java-e2e.sh` 在本机 docker 内跑通（jdt.ls 真跑）
- ✅ snapshot `sample.ir.json` 包含 **≥12 NodeType 种类 + ≥21 EdgeType 种类**
- ✅ snapshot 含 ≥1 MODULE / ≥3 INSTANTIATES / ≥1 LAUNCHES / ≥2 CAPTURES / ≥2 READS / ≥1 WRITES / ≥1 REFERENCES
- ✅ Tier 1 边 `provenance=static`；Tier 2 边 `provenance=heuristic_java_*`
- ✅ SHACL 兼容（ADR-0004 dom/range 无违规）
- ✅ ADR-0003 Java 列 +1 NT + +6 ET + 5 stale 审计 全部更新
- ✅ v0.5.0 history 行写入

---

## 9. 风险与缓解

| 风险 | 缓解 |
|---|---|
| jdt.ls 单 `module-info.java` 无 module-path 不识别 kind=Module | 降级 regex `^module\s+([\w.]+)` 兜底；保持产 MODULE 节点 |
| `documentHighlight` Tier 1 路径 jdt.ls 不返回 kind=Read/Write | W6 主线 Tier 2 regex；Tier 1 升级单独留 W7 |
| `CAPTURES` lambda scope 误判 effectively final 变量 | 标 heuristic + 单测列已知误报 case |
| `REFERENCES` 兜底产 noise（包名 / `String` 等）| 内置黑名单：`java.lang.*` 标 is_external=true 但不产 REFERENCES |
| docker build cs-spike-java:v1.2 在本机磁盘紧张时失败 | 先 `docker system df` + 用现有镜像 cache；脚本里 image inspect 跳重 build |
| jdt.ls 首次 init 5-30s 慢 | scripts/spike-java-e2e.sh 设 5min 总超时 |
| 双 codex 实施分歧大 | gpt55h 倾向；spark 跑 e2e shell harness 部分 |
| codex sandbox commit 受限（W5 已踩） | Claude cp 选优产物到 main worktree commit |
| spring-boot-demo 推迟到 W15 | 文档明记；W15 用 Worker.executeJob 跑真项目 |

---

## 10. 派单口径（给 codex）

| 模型 | 任务 |
|---|---|
| spark | `cmd/spike-jdt/main.go` + `scripts/spike-java-e2e.sh` + `pkg/analyzer/javajdt/expressions.go` + 单测 |
| gpt55h | `pkg/analyzer/javajdt/module.go` + `lambdas.go` + symbols.go 改 + analyzer.go 改 + Sample.java/Sample2.java/module-info.java + ADR-0003 更新 + 04/05 docs |

两边都需要：
- task docs 全套（01/02/03 已存在；04/05/commands.md 在各自 worktree 内回填）
- build/vet/test 全过
- 完整 e2e harness 跑通（spark 主负责）+ Analyze 单测全过（gpt55h 主负责）

如分歧：Claude 在主分支 diff 双方实现选优；优先 gpt55h（W2-W5 5 连）。
