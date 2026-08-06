# 05 交付与闭环
## 变更
IR 良构契约下沉到生产包 pkg/ircontract（单一检测 CheckIRInvariants + DuplicateNodeIDs +
vocab 原子 + canonical + IsStrongEdge/EdgeTargetTypes accessor）。validateIR、writer.go 边阶段、
graphtest（薄委托）、cmd/ir-inspect、scripts/migrate 全部改用 ircontract。dup-id 分叉收敛为
单一检测、策略留缝（validateIR warn-only + metric / graphtest fatal）。CONTEXT.md 加「IR 良构契约」词条。
## 验证
go build ./... 绿；go vet ./... + vet -tags=integration 绿；gofmt clean；全量单测 ./... 绿
（含搬来的 vocab 原子测试 + ir 契约测试 + neo4j validate_ir/writer 测试）。无 import 环。
live re-ingest 症状级（rebuild server+worker，force 重 ingest leveldb/cpp）：success(attempts=1)、
图谱 304 nodes/236 edges（与收敛前逐项一致）、dup metric 恒 0、worker 无 validation/panic/undefined → **写路径运行级等价确认**。
## 闭环
deletion test 通过：IR 良构检测从两份分叉收敛为单一来源；写路径行为等价（normalize 边语义保留）。
improve-codebase-architecture 候选1 落地。
