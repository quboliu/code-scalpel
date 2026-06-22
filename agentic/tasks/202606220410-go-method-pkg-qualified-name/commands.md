# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Read ir_converter.go / loader.go / collector.go | 摸清 Go analyzer 数据模型 + 方法 qn | 方法 qn 三处缺包；roots vs deps 已有概念 |
| 2 | cypher 只读：方法 qn / Package 节点 / 关系恢复覆盖率 | 根因 + 方案评估 | 方法 (Recv).Method 无包；dep 包节点支撑 library 分析 |
| 3 | grep 方法 qn 站点 + 测试断言 | 找全站点 + 测试安全性 | 104/283/384；无测试硬断言 (T).M |
| 4 | Edit ir_converter.go：methodQualifiedName helper + 三站点 | 治本 | 见 03 |
| 5 | 新增 methodqn_test.go | 单测 | 全绿 |
| 6 | `go test ./pkg/analyzer/golang/` + `go build ./...` | 集成 + 全仓 | 通过（12.2s）|
| 7 | `docker compose build worker`（后台）| rebuild Go worker | exit 0 |
| 8 | `docker compose up -d --no-deps worker generation-worker` | recreate | Started |
| 9 | psql INSERT pending go job + `pg_notify('job_ready_go')` | reseed dogfood（re-analyze）| job e96d408b |
| 10 | psql 轮询 job（按 id；注意 NULL created_at 排序坑）| 等终态 | 30% 滞留→success/100，CPU 106%→2.4% 证实非 hang |
| 11 | docker stats / logs / inspect | 滞留排查（OOM?hang?）| 活跃 CPU-bound、未 OOM、lease 续租，确为慢非挂 |
| 12 | cypher：方法 qn / 括号端点对 / 残留实体 file 属性 | 主控独立核验 | qn 带包；68%→6.7%；残留 713 全 no-file 外部依赖 |
| 13 | login + profile rerun + 轮询 + psql 取 content | profile 门面核对 | 架构图 24 节点 0 括号、全真实包 |

> neo4j 密码容器内 `${NEO4J_AUTH#neo4j/}` 自取，未 echo。reseed 为唯一写操作，其余 cypher/psql 只读。排查记录：轮询初版被 NULL created_at 排序误导取到旧 job，改按 job id 定位。
