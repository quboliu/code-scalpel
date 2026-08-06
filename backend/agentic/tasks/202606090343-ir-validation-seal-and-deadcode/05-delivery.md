# 05 交付总结与闭环

## 任务目标

收口 IR 写入链路的几个卫生缺口：A 收敛 fail-closed 校验入口（等价重构）、B 删 pkg/ir
死码（须复核）、C 新增 node-ID 去重 + 基数校验（warn-only）。

## 第 0 步复核结论（每条前提 真/假 + 证据）

1. **「pkg/ir 死码，唯一 importer 是 legacy CLI」→ importer 唯一性真，死码结论假。**
   legacy CLI 经 `cmd/cli/main.go:25-57` 是默认/兜底路径，用户可用；运行
   `go run ./cmd/cli -lang=go -format=ir` 实测产出真实 IR（经 pkg/ir）。`java_converter.go`
   含独有逻辑。
2. **「ValidateBatchOutDegree 定义但未调用」→ 假。** 生产路径 `writer.go:749`
   （validateEdgeVocabulary 内）确有调用，经 WriteIR/WriteIRIncremental 两条路径触达。
3. **「写入前无 node-ID 去重」→ 真。** upsertNodes/WriteNodes 均无去重。

## 实际做了什么

- **A（做了）**：新增 `pkg/graph/neo4j/validate_ir.go` 的 `validateIR`，收敛 node-type
  fail-closed 校验为单一入口，在 `WriteIRWithProgress` / `WriteIRIncremental` 写入前调用；
  从 `upsertNodes` / `WriteNodes` 移除重复的 `ValidateNodeType`（保留 `nodeTypeToLabel`）。
  edge 校验 `validateEdgeVocabulary` **保持原位不动**（带变异 + 位置敏感，前移会改行为）。
  逐类型等价单测通过。
  - 一处刻意顺序改进（非强制集合变更）：全量路径把 `validateIR` 放到 `ClearProject`
    之前，使非法输入在清空 project 前 fail-fast，消除原"先清空再报错"的数据丢失 footgun。
- **B（未做，有据）**：pkg/ir 非死码（见复核 1），按纪律不为删码砍用户功能，放弃删除。
- **C（做了，warn-only）**：新增 metric `codescalpel_graph_duplicate_node_ids_total` +
  `checkDuplicateNodeIDs`，检测同结果内重复 node id，log + metric 计数，**不 fail-closed**。
  "启用基数校验"经复核 2 证明已在强制，无需新增，C 实际只落 node-ID 去重。

## 验证结果

`go build ./...` 通过；`pkg/graph/neo4j`/`pkg/metrics`/`pkg/worker` 单测通过；`go vet` 通过；
legacy CLI IR 路径冒烟 exit 0。详见 04。

## 需要 host 在 live 栈验证什么（决定是否把 warn-only 升级 fail-closed）

- **验什么**：对真实样例做完整 ingest（如 demo 默认样例 / gin / 各语言 worker 产出的
  IR），观察 metric `codescalpel_graph_duplicate_node_ids_total` 是否保持 0，以及日志里
  是否出现 "duplicate node id within analysis result"。
- **预期**：若所有引擎产出的 IR 在单个 AnalysisResult 内 node id 天然唯一，则 metric 恒 0、
  无 warn 日志 → 可由后续任务把 `checkDuplicateNodeIDs` 升级为在 `validateIR` 内返回 error
  （fail-closed）。若某引擎确有重复 id，则先修引擎 emit 端，再升级。
- **建议覆盖语言**：Go / Java(JDT) / Rust / C / C++ / Python / TS，各跑一次真实 ingest。

## 拿不准、需 host 把关的决策点

1. 全量路径 `validateIR` 前移到 `ClearProject` 之前：我判断是纯改进（fail-before-destroy），
   强制集合不变。若 host 坚持"零顺序变化"的严格等价，可把 `validateIR` 调用挪到
   `ClearProject` 之后（但会保留原数据丢失 footgun）。请 host 拍板。
2. 为单测断言 metric 值引入了 test-only 间接依赖 `kylelemons/godebug`（testutil 传递依赖）。
   若 host 不愿新增任何依赖，可改用直接读取 counter 的方式去掉 testutil。

## Host live 验证结果（2026-06-09 补记，host 把关决策）

1. host 已 review subagent diff 后 cherry-pick 到 main（e2fb80b8）。
2. 决策点①（validateIR 前移到 ClearProject 之前）：host **批准**（纯改进，fail-before-destroy，强制集合不变）。
3. 决策点②（godebug test-only 依赖）：host **接受**（test-only，testutil 惯用法）。
4. live 验证：worker 重建后对 6 语言样例（go/java/python/c/cpp/rust）force 重 ingest 全 success，
   `duplicate_node_ids_total` 恒 0，无 dup 告警、无 validation 失败 → validateIR 收口正确非破坏 +
   这 6 引擎不产重复 node id。详见 04。
5. **fail-closed 升级决策**：暂不升级，保持 warn-only。TS 路径确实存在（zod 有 400 节点图谱 +
   历史 typescript ingest）但 analyze 端点不收 typescript、本轮未能重 ingest 验证 TS dup；
   为不在未验证路径上引入回归，升级留 follow-up（gated on TS dup 验证，1 行改动）。

## 闭环结论

A（validateIR 收口）、C（dup warn-only + metric）已最小闭环 + **live 症状级验证通过**；
B（删 pkg/ir）经复核证伪前提后明确不做。**任务闭环。** 唯一遗留：C 的 fail-closed
升级为延期 follow-up，待 TS 路径 dup 验证。
