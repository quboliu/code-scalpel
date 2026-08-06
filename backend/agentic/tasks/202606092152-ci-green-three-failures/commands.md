# commands — 修绿 CI 三失败

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 安装 golangci-lint v2.12.2（预编译，~/go/bin）| go install 缺 ld 失败→复制预编译 | OK（go1.26 构建）|
| 2 | `golangci-lint migrate` | .golangci.yml v1→v2 | version: "2"，备份后删 |
| 3 | `golangci-lint run --fix` | 自动修机械类 | 152→96 |
| 4 | 手修 collector/job-service nilness | govet 恒真条件 | 删冗余 |
| 5 | Edit 前端 3+1 条件 hook + displayName + 删 dead disable | rules-of-hooks 真 bug | npm lint 0 error |
| 6 | `codex exec --full-auto < /dev/null` | 派 codex 修 94 积压 lint（禁 nolint/屏蔽）| 0 issues，0 nolint |
| 7 | 反作弊核查 + 独立复验 lint/build/vet/test | gatekeep codex | 全绿，0 FAIL |
| 8 | Edit broadcaster.go + 新 broadcaster_test.go | slice3 迟到订阅者修复 | -race 不 hang |
| 9 | Edit ci.yml golangci-lint-action v6→v7 | CI 装 v2 | — |
| 10 | git commit ×3（slice 分离）+ push | 提交 | 见 commit |
