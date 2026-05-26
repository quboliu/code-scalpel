# 04-验证：v1.2 W5 — Java EdgeType batch 2

> task-id：202605260525-v1.2-W5-java-edgetype-batch2

## 验证命令

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go build ./pkg/analyzer/javajdt/...
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go test ./pkg/analyzer/javajdt/... -v -count=1
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go vet ./pkg/analyzer/javajdt/...
```

## 验收门槛

- ✅ build / test / vet 全过
- ✅ 单测覆盖 9 EdgeType + TYPE_PARAM 节点（每项 ≥ 1 case）
- ✅ Tier 1 边 provenance=static
- ✅ Tier 2 边 provenance=heuristic_java_*

## 实际结果

（codex 实施后回填）
