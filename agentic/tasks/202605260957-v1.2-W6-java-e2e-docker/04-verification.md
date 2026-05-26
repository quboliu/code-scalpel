# 04-验证：v1.2 W6 — Java JDT e2e in docker

> task-id：202605260957-v1.2-W6-java-e2e-docker

## 验证命令

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
# 1. 静态检查
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./...
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/... ./cmd/spike-jdt/...
# 2. 单测
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1
# 3. e2e (docker 真跑 jdt.ls)
bash scripts/spike-java-e2e.sh
# 4. snapshot 验证
jq '[.nodes[].type] | unique | length' \
    agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json
jq '[.edges[].type] | unique | length' \
    agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json
```

## 验收门槛

- ✅ build / vet / test 全过
- ✅ `scripts/spike-java-e2e.sh` 退出码 0
- ✅ snapshot ≥12 NodeType 种类 + ≥21 EdgeType 种类
- ✅ 各新边类型最低数量（见 03-design §8）
- ✅ Tier 1 边 provenance=static；Tier 2 边 provenance=heuristic_java_*

## 实际结果

> 由 codex 实施完成后回填。

| 项 | 命令 | 结果 |
|---|---|---|
| build |  |  |
| vet |  |  |
| test |  |  |
| e2e harness |  |  |
| NT 种类计数 |  |  |
| ET 种类计数 |  |  |

## 验证结论

> 待回填。
