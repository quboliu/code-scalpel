# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `docker exec codescalpel-postgres psql -U postgres -d codescalpel -c "SELECT ... FROM jobs WHERE status='processing';"` | 找到 prometheus 卡 limbo 的根因（attempts=3 reaper 不重置） | 成功，发现 reaper bug |
| 2 | `docker inspect codescalpel-worker --format '{{.State.OOMKilled}}'` | 验证 worker 是否 OOM-killed | `false`，ExitCode=0，仅是 compose --build 打断 |
| 3 | `docker exec codescalpel-worker grep VmRSS /proc/1/status` | 直接读 worker 进程内存 | VmRSS 17.8 GB，VmPeak 20.7 GB |
| 4 | `unzip -l prometheus-3.11.3.zip \| tail` | 量化样例规模 | 1826 .go 文件 / 28 MB |
| 5 | `du -sh /go/pkg/mod` | go module cache 大小 | 1.1 GB（414 个 transitive module） |
| 6 | `cat /tmp/.../source/prometheus-3.11.3/go.mod \| head -30` | 看依赖结构 | AWS/Azure/k8s/Docker 全套云 SDK |
| 7 | `go build ./pkg/queue/... ./pkg/worker/...` | reaper 修复编译 | 通过 |
| 8 | `docker compose build worker` | 镜像构建 #1（reaper） | 成功 |
| 9 | `docker compose up -d --force-recreate worker` | 重建 Go worker（reaper） | 成功 |
| 10 | `codex exec -s read-only ... forum-brief.md` | 派 codex 出第 #1 票 | 成功，落 forum-codex.md |
| 11 | `agy -p --dangerously-skip-permissions ... forum-brief.md` | 派 agy 第一轮（失败：读了 codex 票后只动手不思考，并 reset PG job） | 中途 stop |
| 12 | `agy -p --print-timeout=15m --sandbox ... forum-brief-strict.md` | agy 第二轮（严格 read-only）| 超时；忽略 |
| 13 | `go test ./pkg/graph/neo4j -run 'CFG\|SelfLoop'` | D2 单测 | `TestValidateBatchOutDegree_AllowsCFGSelfLoop` 通过 |
| 14 | `cp docs/adr/0004-vocabulary-domain-range.yaml pkg/graph/neo4j/embed/...` | embed 副本同步 | 成功 |
| 15 | `go build ./...` | 全量构建（D2 + C3） | 通过 |
| 16 | `docker compose build worker`（#2） | 镜像构建 #2（含 C3 + D2） | 成功 |
| 17 | `docker compose up -d --force-recreate worker worker-java-runtime worker-rust-runtime generation-worker` | 重建全部 4 个 worker | 成功 |
| 18 | `psql UPDATE jobs SET status='pending', attempts=0 ...` | 重置 prometheus job | 成功 |
| 19 | Monitor `VmRSS + status + neo4j cfg_self_loop` 直到 terminal | 端到端验证 | 进行中（见 04-verification.md） |
