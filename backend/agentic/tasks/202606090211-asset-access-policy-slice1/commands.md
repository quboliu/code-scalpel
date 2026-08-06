# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | grep owner/visibility/Fork across services | 抠等价基线 | 确认 ~12 处变体重复 |
| 2 | Read project/diagramparadigm/label service | 逐行基线 | 见 02 表 |
| 3 | Write pkg/api/access/policy.go + _test.go | 谓词深模块 + 三变体 table-test | 成功 |
| 4 | Edit project/service.go | 读/list/mutate 迁 access | 等价 |
| 5 | Edit diagramparadigm/service.go | list-scope 迁 VisibleClause(System) | 等价 |
| 6 | go build/vet/test ./pkg/api/access ./project ./diagramparadigm | 验证 | 全绿 |
| 7 | go test ./... | 全量回归 | 44 ok / 0 FAIL |
