# commands.md

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 查 auth.go keyfunc 签名方法校验 | 定是否有 bug | 已正确挡 alg-confusion，测试作回归护栏 |
| 2 | codex 写 auth_test.go | 体力活 | 生产未动 |
| 3 | go test -cover | 覆盖率 | 29.2%→56.1% |
| 4 | 组长 review + 跑 alg=none 用例 | 安全护栏 | none-alg→401 PASS，断上下文用户值 |
| 5 | commit/merge | 合入 | 见 05 |
