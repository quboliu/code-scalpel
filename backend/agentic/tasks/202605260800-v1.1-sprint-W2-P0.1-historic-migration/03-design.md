# 03-方案设计：W2 P0.1 historic migration

> task-id：202605260800-v1.1-sprint-W2-P0.1-historic-migration

---

## 1. 总策略：Claude 主导，无代码改动

W2 P0.1 不涉及 codex 任务。Claude 端：
1. 起 Neo4j（docker-compose up neo4j）
2. seed-gin（make seed-gin 或等价命令）
3. 跑 dry-run scan
4. 解析输出
5. 填报告
6. 决策"是否真迁移"

## 2. 命令流（Claude 实操）

```bash
cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel

# 1. 起 Neo4j + Postgres
docker-compose -f deployments/docker-compose.yml up -d neo4j postgres

# 2. seed gin demo
make seed-gin     # （或对应 seed 命令）

# 3. dry-run 扫描
GOCACHE=/tmp/go-build-cache /usr/local/go/bin/go run scripts/migrate_v1.1_vocab.go \
  --dry-run \
  --report-file=/tmp/migrate-2026-05-26.jsonl

# 4. 解析 JSONL
python3 -c "
import json
with open('/tmp/migrate-2026-05-26.jsonl') as f:
    for line in f:
        print(json.loads(line))
"
```

## 3. 报告填实

`docs/engineering/vocab-migration-report-2026-05-26.md`：
- §3 当前关系类型分布：从 JSONL 提取
- §4 非白名单关系类型：JSONL 中标 unknown 的
- §5 兼容映射建议：基于 §4 决定
- §6 迁移决策：
  - 若 §4 数量 < 100：保留兼容映射 + 在 W7 真迁
  - 若 §4 数量 ≥ 100：W2 立刻真跑 rewrite

## 4. 风险

| 风险 | 缓解 |
|---|---|
| docker-compose 起不来 | 用户协作排查 |
| seed-gin 步骤名实际是别的 | 找 makefile / docs |
| Neo4j 没有任何数据（首次起）| seed-gin 后预期至少 gin 一份；如仍 0 → 报告记"主仓本机首次部署，无存量数据" |

## 5. 验收

- ⏳ dry-run 跑 exit 0
- ⏳ 报告 §3-5 填数据
- ⏳ §6 决策（保留兼容映射 / 立刻迁移）
- ⏳ commit
