# 现状分析——调用图数据覆盖取证（关系层增强前置）

## 背景

用户反馈"点击函数看不到 trace"，并要求兵分两路：① worktree 补"包间调用数据覆盖"；② 基于边丰富的视图继续打磨 viz。
本文记录对 ① 的取证结论：**用真实 Neo4j 数据逐层验证，"调用数据缺失"基本是伪命题**——调用数据已基本完整、正确，叶子函数"0 trace"是固有且正确的（它们真的只调 stdlib）。
据此把精力重新分配：worktree 改做"分析器是否系统性漏掉包间 CALLS"的严格 run-it-fresh 审计（结论另见 06）；主线做"渲染已存在的多类关系边"（真正的根因解，见 03-design-multiedge）。

## 取证方法与数据（dogfood Go 项目 project_id `971fb8c1-fad7-4a8a-b181-33132db7f064`，CALLS 20579）

只读查询 live 主栈 Neo4j（`codescalpel-neo4j`，密码经 shell 替换取自容器 env，绝不落盘明文）。

| 度量 | 数值 | 结论 |
| --- | --- | --- |
| 内部可渲染调用边（两端都带 file 的 Function/Method） | **2165**（跨文件 1145 + 文件内 1020） | 已正确捕获、已在图上渲染 |
| 调 stdlib/外部（callee 无 file） | **17935** | `fmt.Sprintf`/`os.ReadFile`/`reflect.TypeOf`… **正确地无 file**，本就不该当楼 |
| 无 file callee 的 distinct qualified_name | 1741 | 绝大多数是真外部包 |
| 其中"存在同名内部带 file 定义"的 | **仅 9** | 且经判断是 qn 撞名（`(Client).Get` 内部 vs `redis.Client.Get`），**不是可救回的漏匹配** |
| 内部出度=0 的函数占比 | **3349 / 3912 = 85.6%** | 抽样全是真叶子 |
| 内部出度=0 函数抽样 | `IsReadOnly(){return true}`、`Description(){return "…"}`、`Category()`、DTO mapper、`revisionCacheKey(){return fmt.Sprintf(...)}` | 只调 stdlib/返回基础类型，**0 内部边是正确的** |
| 调用图算法 | **CHA**（Class Hierarchy Analysis） | 过近似——只会多算不会少算，不存在"算法太保守漏边" |

## 根因代码路径（已读懂）

- `pkg/analyzer/golang/analyzer.go`：`packages.Load` → `FreeNonRootSyntax`（释放非 root 包 AST，省内存） → `BuildSSA` → `BuildCallGraph`（默认 CHA）。
- `pkg/analyzer/golang/collector.go::collectCallGraphInfo`：调用图节点本身**不带 file**，只有 Function/Package/Name/Receiver；边只在通过 `shouldFilterPkg` 的节点间收集。
- `pkg/analyzer/golang/ir_converter.go` 行 365-423：callee 通过 `funcNodeByKey[funcKey(pkgPath, baseTypeName(recv), name)]` 匹配"带 file 的已声明符号"，**匹配不上就造无 file 桩节点**。无 file callee 绝大多数是外部包（funcNodeByKey 里本就没有它们）→ 正确无 file。

## 关键纠偏（本任务再次印证 [[lessons-probe-overstates-verify-by-running]]）

此前我口头估计"1184 条内部 callee 缺 file 可修复"——**实测打脸，可救回集合仅 9 条且是撞名**，高估约 130×。
教训：静态读 < 结构推理 < 运行产物；安全/数据完整性类结论必须上到运行/查询产物档再下定论。

## 还挖到的真东西：一万多条**已存在却没渲染**的关系边

图里早有这些"两端都是带 file 符号"的关系边，旧实现只画了 CALLS：

```
DEFINES 7798 · CALLS 2165 · READS 1751 · RETURNS 1373 · WRITES 1310 · FIELD_OF_TYPE 979 · IMPLEMENTS 201 · EMBEDS 9 · ALIASES 11
```

一个无内部调用的叶子函数仍可能 RETURNS 内部类型、IMPLEMENTS 接口、READS/WRITES 结构体字段。
**渲染这些已有的多类关系边，才是"点任一节点都有邻域可看"的根因解**——数据已存在、准确，正好对应设计图（`图样式/`）里那种带标签连线。详见 03-design-multiedge。
