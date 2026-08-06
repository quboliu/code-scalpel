# 06 · Go 分析器「包间（跨 package）函数调用边」覆盖审计

任务支线分支：`feat/callgraph-file-coverage`（基于 main `7537c4ca`）
方法论：一切结论先有「跑出来的产物」再下判断（运行产物 > 结构推理 > 静态读），绝不推演式定论。

---

## 一、结论速览

1. **包间调用确有「系统性缺失」，但只此一类：泛型（generic）。** 非泛型的普通函数、方法、接口分发（CHA）跨包调用边一直完整、两端带 file、可渲染。
2. **根因**：CHA callgraph 节点对「泛型实例化函数」给出的 `Name()` 带实例化后缀（`Get[int]` / `MapVals[int]`）、receiver 带类型实参（`Box[int]`），且自由泛型函数实例的 `fn.Pkg` 为 `nil`；这些都让 `funcKey(pkg|recv|name)` 匹配不到已声明符号 → callee 落成无 file 桩 → 可渲染的跨包调用边丢失。
3. **修复（已 land 本支线）**：
   - `collector.go::collectCallGraphInfo`：对泛型实例解析回 `fn.Origin()`，让 Package / Name / Receiver 反映声明形态（恢复 Package、去实例化后缀）。
   - `ir_converter.go::baseTypeName`：去掉 receiver 的泛型类型实参/形参后缀（`Box[int]`/`Box[T]`/`Box[pkg.X]` → `Box`）。
4. **修复后实测（对本仓库自身离线跑分析器）**：
   - 决定性指标 `bucket generic-leftover`（callee QN 仍含 `[`）：**25 → 0**。
   - 「CLEAN 内部 callee 缺 file」（既非泛型、又非合成函数的真实声明符号被漏）：**0**——证明除泛型外，没有任何一类真实声明的跨包符号被漏。
   - 可渲染调用边 raw：12050→13050（baseline）口径下 generic-leftover 清零 + 恢复约 113 条可渲染边。
5. **另查实但「不予修复」的次要现象（合成 wrapper，2083 条）**：值方法经指针方法集提升的间接 wrapper / method value/expression 的 `$thunk`/`$bound`，`fn.Pkg` 为 nil → 落成无 file 桩。已用证据证明**修它对「跨包覆盖」几乎零增益、却严重放大重复边**（见第四节），属伪修复，撤销不交付，仅作为 follow-up 上报主持定夺。

---

## 二、假设向量逐条结论（对应主持给出的 4 条）

| 向量 | 假设 | 结论 | 证据 |
| --- | --- | --- | --- |
| 1 | `FreeNonRootSyntax` 只 build root 包导致包间边丢 | **证伪** | `./...` 下所有内部包都是 root，`FreeNonRootSyntax` 只释放 module 外 transitive deps（非 root）；内部包均在 `rootIDs` 内、SSA body 全建、CHA 全见。ground-truth 普通跨包函数/方法/接口边全部可渲染。 |
| 2 | `funcKey`/`baseTypeName` 跨包方法匹配（泛型/指针接收者/同名类型）漏匹配 | **部分坐实**：泛型坐实并已修；指针接收者**正常**（非泛型 `*T` → `baseTypeName` 正确得 `T`）；值方法经指针提升的合成 wrapper 落桩但非覆盖缺失（详见四节） | ground-truth：修复前 `(Box[int]).Get[int]`/`MapVals[int]` 落无 file 桩；修复后 `(Box).Get`/`pkgb.MapVals` 两端带 file 可渲染 |
| 3 | `shouldFilterPkg` 误杀内部包 | **证伪** | 默认 `filterPrefixes` 为空 → `shouldFilterPkg` 恒 false；即便开启 `FilterStdlib`，`StdlibPrefixes` 全是 stdlib 顶层名，不会前缀匹配 `github.com/quboliu/...` 内部包 |
| 4 | 跨包接口分发（CHA 应近似到所有实现）是否产出 | **坐实产出（正常）** | ground-truth：`CallInterface` → `(EnglishGreeter).Greet` 与 `(FrenchGreeter).Greet` 两个跨包实现均产出且两端带 file、可渲染 |

---

## 三、Ground Truth 决定性实证

新建最小多包 fixture（`pkg/analyzer/golang/crosspkg_groundtruth_test.go::TestCrossPkgCallCoverage`）：
`pkgb` 暴露 普通函数 / 指针方法 / 接口+两实现 / 泛型结构体方法 / 泛型自由函数；`pkga` 逐一跨包调用；`main` 兜底可达。跑真实 `NewSSAAnalyzer().Analyze`，对每条跨包 CALLS 断言「两端都带 file」。

修复前（`pkga` 出发的跨包 CALLS，total=8）：

```
renderable=4 non-renderable=4
  CallPlain        --> pkgb.PlainB              @/pkgb/b.go   [可渲染]
  CallMethod       --> (Worker).Do             @/pkgb/b.go   [可渲染]
  CallInterface    --> (EnglishGreeter).Greet  @/pkgb/b.go   [可渲染]
  CallInterface    --> (FrenchGreeter).Greet   @/pkgb/b.go   [可渲染]
  CallGenericFunc  --> .MapVals[int]           @<no-file>    [丢失：泛型自由函数]
  CallGenericMethod--> (Box[int]).Get[int]     @<no-file>    [丢失：泛型方法]
  CallInterface    --> (EnglishGreeter).Greet  @<no-file>    [合成 wrapper 重复]
  CallInterface    --> (FrenchGreeter).Greet   @<no-file>    [合成 wrapper 重复]
```

修复后：

```
renderable=6 non-renderable=2
  CallGenericFunc  --> pkgb.MapVals @/pkgb/b.go   [救回]
  CallGenericMethod--> (Box).Get    @/pkgb/b.go   [救回]
  （其余普通/方法/接口边不变，仍可渲染）
  （剩 2 条 non-renderable 为合成 wrapper 重复，与真实可渲染边并存，非覆盖缺失）
```

6 类调用断言（plain-func / method / interface×2 / generic-method / generic-func）修复后**全部 edge-exists=true 且 renderable=true**。

被救回样例（caller qn @ file → callee qn @ file）：

- `example.com/ground/pkga.CallGenericFunc @pkga/a.go` → `example.com/ground/pkgb.MapVals @pkgb/b.go`
- `example.com/ground/pkga.CallGenericMethod @pkga/a.go` → `(Box).Get @pkgb/b.go`

仓库级（对本仓库自身离线分析）被救回的真实泛型跨包样例可由 `TestRepoCallCoverageReport` 复跑取样；generic-leftover 由 25 清零即为这批边落位到真实带 file 的声明节点。

---

## 四、仓库级对账（离线跑分析器，非依赖快照）

工具：`pkg/analyzer/golang/crosspkg_groundtruth_test.go::TestRepoCallCoverageReport`（对本仓库根跑 `Analyze`，对 CALLS 边逐条按「源/汇是否带 file」分桶）。
说明：数字为本仓库 HEAD 自分析，与主持给的 dogfood 快照（CALLS 20579）口径不同（不同 commit / 子集），故以「修复前→修复后同口径对比」为准，不与快照对数。

| 指标 | 修复前（pristine baseline） | 仅泛型修复后 | （实验）再加 wrapper 修复 |
| --- | --- | --- | --- |
| total CALLS | 90280 | 90273 | 90320 |
| 可渲染（两端带 file）raw | 13050 | 13163 | 14022 |
| 可渲染 distinct (src,tgt) | — | 10652 | 11124 |
| 其中跨包 raw | 7530 | 7536 | 7885 |
| **其中跨包 distinct (src,tgt)** | — | **6147** | **6148** |
| src 带 file 但 callee 无 file | 55288 | 55299 | 54993 |
| ⤷ internal-missing（id 含 module path、无 file） | 6976 | 6958 | 6958 |
| ⤷⤷ 子分：init | — | 1423 | 1423 |
| ⤷⤷ 子分：dollar（`$1`/`$thunk`/`$bound`） | — | 5535 | 5535 |
| ⤷⤷ 子分：bracket（泛型残留） | — | **0** | 0 |
| ⤷⤷ 子分：CLEAN（真实声明符号被漏） | — | **0** | 0 |
| ⤷ generic-leftover（callee QN 含 `[`） | 25 | **0** | 0 |
| ⤷ empty-pkg/wrapper（id `method:.`/`func:.`） | 2087 | 2083 | **0** |
| ⤷ external（stdlib/deps，正确无 file） | 46200 | 46258 | 48035 |
| 重复 (src,tgt) 额外边 | 22295 | 22422 | **27367** |

关键读法：

- **泛型修复**：`generic-leftover` 25→0，`bracket` 子分 0，`CLEAN` 子分 0。**CLEAN=0 是最硬的证据**——除泛型外，没有任何一类「真实声明的内部符号」被漏成无 file 桩。泛型修复带来的重复边增量仅 +127（22295→22422），且这些都是「同一 caller 对同一声明方法的多个实例化调用点」，语义正确。
- `internal-missing` 大头（6958）几乎全是**合成/匿名函数**：`init`（1423，Go 把多个 `init()`+包级变量初始化合成一个，无声明 scope 符号）、`$` 系（5535，闭包 `Foo$1` / thunk / bound method）。它们**本就没有顶层声明节点**，无 file 属正确行为，**不是包间覆盖缺失**。
- **合成 wrapper（empty-pkg 2083）**实验性修复（用 `Function.Object()` 还原被包装的声明方法）：跨包 distinct 仅 **6147→6148（+1）**，而重复边狂涨 **+4945**（writer 用 `CREATE` 非 `MERGE`，是 multigraph，重复边全部落库）。原因：CHA 对值方法接口分发会**同时**产出「直达真实值方法（带 file，可渲染）」与「经指针 wrapper（无 file 桩）」两条边，真实可渲染边早已存在，wrapper 边只是其无 file 重复。修它对「跨包覆盖」近乎零增益、却把重复噪声放大近 5000 条，会污染面向人类的地图边权/计数（主持正在并行做的 viz）。**判定为伪修复，撤销不交付。**

---

## 五、修复说明（已 land 本支线）

仅两处，均为根因解，零 workaround：

1. `pkg/analyzer/golang/collector.go`（`collectCallGraphInfo` 节点收集）：
   - 泛型实例 `fn` 解析回 `fn.Origin()`（非实例返回 nil，安全 guard），用 origin 的 `Pkg/Name/Signature.Recv()` 填 CallGraphNode；`node` 标识仍用原始 `fn`，**保持 callgraph.Node 身份与边映射不变**（不影响边收集）。
2. `pkg/analyzer/golang/ir_converter.go`（`baseTypeName`）：
   - 先截断第一个 `[` 之前（类型名恒在首个 `[` 前；实参可能含 `.`，必须先截再取末段），再 `LastIndex(".")` 取末段。该函数被 collector/concurrency/dataflow/cfg/ssaedges 共用，对泛型方法 receiver 一致受益。

新增测试（本支线交付，作为回归门禁 + 可复跑审计）：

- `TestCrossPkgCallCoverage`：fixture 级、快、对 6 类跨包调用硬断言两端带 file（锁死泛型修复，防回归）。
- `TestRepoCallCoverageReport`：仓库级覆盖审计报告（`-short` 跳过，约 12s），供随时复跑对账。

---

## 六、验证

- `go build ./...`：exit 0（全仓库可编）
- `go vet ./pkg/analyzer/golang/`：exit 0
- `go test ./pkg/analyzer/golang/`：ok（12.7s，全包通过，含既有 gomaster/stdlib/enrichment/implements 等）
- `TestCrossPkgCallCoverage`：PASS（6 类断言全绿）

未碰 live docker stack；未改主栈数据；Neo4j 仅做过只读概念核对，未写。

---

## 七、需主持定夺 / Follow-up

1. **合成 wrapper（值方法接口分发的无 file 重复边，~2083 条）+ 重复边治理**：根治应是「wrapper 经 `Object()` 指向声明方法」**搭配** CALLS 边按 `(src,tgt,position)` 去重（writer 现为 `CREATE` 多图，已有 22422 条重复额外边）。这是改变图边语义（多图→去重）的 P 级动作，影响全边类型与计数、且与你并行的 viz 边权强相关，故本支线**不擅自 ship**，列为独立 follow-up 待你拍板。
2. **init / 闭包是否要成为可渲染节点**：当前 init（1423）、闭包/thunk（5535）无 file 属合成函数固有，若 viz 想呈现「包初始化调用 / 闭包调用」需单独建模（给合成函数赋其 `pos`），亦为独立议题。
