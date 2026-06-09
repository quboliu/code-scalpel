# commands.md
| # | 命令/工具 | 用途 | 结果 |
|---|---|---|---|
| 1 | git mv 3 vocab 文件 + embed + 2 测试 → pkg/ircontract | 搬迁原子 | 包独立编译 OK |
| 2 | Write ircontract/{invariants,canonical,accessors}.go | 单一检测 + accessor | OK |
| 3 | Edit validate_ir/writer.go + graphtest 委托 + 外部调用方 | cutover | build+vet 绿 |
| 4 | go build/vet(-tags=integration)/gofmt/go test ./... | 等价验证 | 全绿 |
| 5 | CONTEXT.md 加「IR 良构契约」词条 | skill 副作用 | OK |
