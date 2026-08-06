# commands — Java cgnode 悬空边修复

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent | 定位 graphtest 断言 + cgnode 生成 + Go 正确范式 | 锁定 java_converter.go:125-136 / golang/ir_converter.go:365-423 |
| 2 | Read java_converter.go / golang/ir_converter.go / common/types.go / java/collector.go | 取一手证据：CallGraphNode 形态 + Function 格式 | Function="<Class>.<Method>"、Package=pkgPath → 可无损重建方法节点 ID |
| 3 | Edit java_converter.go | 复刻 cgNodeToTarget 范式 | 替换 call-graph 段 |
| 4 | Edit java_converter_test.go | fixture 加 CallGraph + CALLS 断言 | 去 omit 注释 |
| 5 | `go build ./... && go vet ./pkg/ir/...` | 构建 + 静态 | OK |
| 6 | `go test -v -run TestJavaConverter_ToIR ./pkg/ir/...` | 症状级：AssertValidIR + CALLS 断言 | PASS |
| 7 | `go test ./pkg/ir/... ./tests/graphtest/... ./pkg/ircontract/...` | 防回归 | 全 ok |
| 8 | `grep -rn 'cgnode:' --include=*.go pkg/ internal/` | 核验无生产残留 | 仅剩注释 |
| 9 | `git commit && git push` | 提交推送 | 见 commit |
