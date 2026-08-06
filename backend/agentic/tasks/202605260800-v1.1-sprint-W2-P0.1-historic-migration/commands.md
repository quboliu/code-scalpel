# commands.md：W2 P0.1 historic migration

> task-id：202605260800-v1.1-sprint-W2-P0.1-historic-migration

| # | 命令 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Write 5 sub-task 文档 | 落盘 design | ✅ |
| 2 | `docker-compose up -d neo4j postgres` | 起 stack | ⏳ |
| 3 | `make seed-gin` | seed | ⏳ |
| 4 | `go run scripts/migrate_v1.1_vocab.go --dry-run --report-file=...` | 扫描 | ⏳ |
| 5 | python3 解析 JSONL → 填 markdown | 报告 | ⏳ |
| 6 | git commit 报告 + 闭环 | 闭环 | ⏳ |
