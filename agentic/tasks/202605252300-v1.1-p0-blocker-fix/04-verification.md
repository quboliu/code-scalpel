# 04-验证：14 项 blocker 修复后的实测记录

> task-id：202605252300-v1.1-p0-blocker-fix
> 状态：⏳ 待修复完成后填写

---

## 待填项

### 4.1 全局编译/测试 gate

| 命令 | 状态 | 备注 |
|---|---|---|
| `GOCACHE=/tmp/go-build-cache go build ./...` | ⏳ | 5 worktree 全合 main 后跑 |
| `GOCACHE=/tmp/go-build-cache go test ./pkg/graph/neo4j/...` | ⏳ | |
| `GOCACHE=/tmp/go-build-cache go test ./pkg/agent/...` | ⏳ | |
| `python3 -m pytest scripts/agent-eval/test/test_compare.py` | ⏳ | |
| `bash scripts/agent-eval/test/smoke-test.sh` | ⏳ | |

### 4.2 ADR 改动验证

#### B-ADR-1 cardinality 规则手工核对（32 条边）

⏳ W1 完成后填表（每条边 source_out_degree / target_in_degree 是否符合）

#### B-ADR-2 `last_seen_at` 索引 + 大仓不崩

⏳ W2 完成后填：
- query plan EXPLAIN
- 10k+ 文件项目 dry-run 无异常

#### B-ADR-3 TCP idle 不丢锁

⏳ W2 完成后填：
- 起 docker postgres + 模拟 NAT 强制断 idle TCP，验证 heartbeat 防失锁

### 4.3 Vocab impl 实测

#### B-VocabImpl-1 SHACL 约束

⏳ W3 完成后填：
- 32 条边正例 + 反例单测全过
- 不合法 source/target 必 reject
- 自环检查 strong edges

#### B-VocabImpl-2 OOM 分批

⏳ W3 完成后填：
- testcontainer Neo4j 100k+ 边 rewrite 内存峰值 < 1GB
- 批次日志清晰

#### B-VocabImpl-3 atomicity

⏳ W3 完成后填：
- 中途 kill 进程 → 重启可继续
- 失败时输出可执行的回滚 Cypher

#### B-VocabImpl-4 nodeTypeToLabel error

⏳ W3 完成后填：
- UNSPECIFIED 进 writer 立即 error，不再静默 ""

### 4.4 Agent + Eval 实测

⏳ W4 完成后填：
- 段顺序 test 通过
- compare.py 4 case 单测全过
- run.sh smoke 终端能看见 error

### 4.5 Perf 文档验证

⏳ W5 完成后填：
- `k6 run --no-thresholds project-crud.k6.js` create 200/201 ≥ 1 次
- 0005 catalog "任务关联" 列覆盖全 v1.1 新增指标
- 0005 graph metrics 已去 project_id label
- 0001 §1.5/§1.6 已标 ❌ v1.2

---

## 复审计划

修复完成 + 上面全部 ✅ 后：

1. 派一次 codex 小段复审（仅 ADR-0004 + ADR-0005 + vocab_validator + migrate）→ 确认 blocker 消除
2. 派一次 agy 小段复审（同上）→ 双家共识 PASS
3. 双家 PASS 后 → `05-delivery.md` 闭环 → 启动 v1.1 实施 sprint kickoff
