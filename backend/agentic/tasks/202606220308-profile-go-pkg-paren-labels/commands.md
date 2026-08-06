# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read `pkg/artifact/neo4j.go` LoadProjectEvidence | 摸清 profile 包证据来源 | PackageRelations(净)+CrossPackageCalls(脏) |
| 2 | cypher 只读：dogfood :Package 节点 | 看是否含括号 | 193 包全干净，0 括号 → 伪包不在 Package 节点 |
| 3 | Read `client.go` GetPackageGraph / crossPackageCallsQuery / entityPackageExpr | 定位伪包来源 | entityPackageExpr 字符串解析回退 |
| 4 | cypher 只读：paren 实体的 qualified_name/关系/属性 | 坐实根因 | `(Receiver).Method` 无包限定、无 package 属性 |
| 5 | cypher 只读：Package 链接 / 关系恢复覆盖率 | 评估修复方案 | 直接 :Package 链接 7/5676；类型/文件关系恢复 ~40%；68% 调用对含 paren 端点 |
| 6 | Edit `neo4j.go` normalizeGraphPackagePath + CrossPackageCalls 循环 | 剔除伪包 | 见 03 |
| 7 | 新增 `neo4j_test.go` | 单测 | 初版预期错(/app/ marker)→修正后全绿 |
| 8 | `go build ./...` / `go test ./pkg/artifact/` | 编译+测试 | OK |
| 9 | `docker compose build worker`（后台）| rebuild 含修复 worker | exit 0 |
| 10 | `docker compose up -d --no-deps worker generation-worker` | recreate | Started |
| 11 | login + `POST .../artifacts/tracks/profile/rerun` | 重生成 dogfood profile | run 984805d5 |
| 12 | DB 轮询至 succeeded（后台 until-loop）| 等终态 | succeeded，node 27→24 |
| 13 | psql 取 content_text + awk/grep 析 mermaid | 症状级核对 | 24 节点 0 括号，全真实包名 |
| 14 | grep 正文残留括号 + 定位 section | 判残留性质 | 4 处皆热点函数真实方法（正确标注真包），非伪包 |

> neo4j 密码全程容器内 `${NEO4J_AUTH#neo4j/}` 自取，未 echo/落盘。cypher 全只读。
