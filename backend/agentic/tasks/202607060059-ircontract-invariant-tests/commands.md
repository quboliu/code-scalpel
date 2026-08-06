# commands.md

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 查 Violation 结构 + 8 规则骨架 | 定测试计划 | 8 规则 + DuplicateNodeIDs + FormatViolations |
| 2 | codex 写 invariants_test.go | 体力活 | 生产未动，良构基线+8 规则+2 辅助 |
| 3 | 组长 review assertHasRule + 良构基线 | 断言强度 | 各断具体 Rule 名，基线 0 违反 |
| 4 | go test -cover | 覆盖率 | 51.3%→79.0%，全绿 |
| 5 | commit/merge | 合入 | 见 05 |
