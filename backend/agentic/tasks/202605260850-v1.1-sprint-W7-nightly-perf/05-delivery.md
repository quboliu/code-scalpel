# 05-交付总结：W7 nightly perf CI 接入

> task-id：202605260850-v1.1-sprint-W7-nightly-perf
> 状态：✅ **闭环**（脚本到位 + per-request toggle 通过；cron 接入待用户）

---

## 完成项

| 项 | commit | 状态 |
|---|---|---|
| per-request `graph_first_disabled` toggle | `71c9608` | ✅ |
| `scripts/perf/nightly.sh` 一键脚本 | 本次 commit | ✅ |
| 单测 `TestSystemPromptBuilder_GraphFirstDisabledByOption` | `71c9608` | ✅ |
| nightly.sh worker target 真跑 + 入库验证 | 实测 | ✅ 1 行入 benchmark_runs |

## 关键交付

### Per-request toggle

```diff
 type PromptContext struct {
+    Options map[string]string  // W7 per-request toggles
 }

 func buildGraphFirstSection(ctx *PromptContext) string {
+    if ctx != nil && ctx.Options["graph_first_disabled"] == "true" {
+        return ""  // per-request override
+    }
     if os.Getenv("CS_AGENT_GRAPH_FIRST_DISABLED") == "true" {
         return ""  // env fallback
     }
     return strings.TrimSpace(graphFirstPrompt)
 }
```

调用：

```bash
# baseline arm
curl -X POST $API/agent/ask -d '{"project_id":"...","query":"...","options":{"graph_first_disabled":"true"}}'

# feature arm (默认)
curl -X POST $API/agent/ask -d '{"project_id":"...","query":"..."}'
```

无需 server restart。

### nightly.sh 用法

```bash
# 全套（worker + neo4j + k6 + ingest）
bash scripts/perf/nightly.sh

# 单 target
bash scripts/perf/nightly.sh worker
bash scripts/perf/nightly.sh neo4j
bash scripts/perf/nightly.sh k6
bash scripts/perf/nightly.sh agent-ab    # baseline vs feature 双 arm
```

输出到 `runs/nightly-{date}-*.json` + 入 `benchmark_runs` 表。

### Cron 接入示例（待用户决定）

```cron
# 每天凌晨 3:00 跑 nightly perf
0 3 * * * cd /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel && bash scripts/perf/nightly.sh all >> /var/log/cs-nightly.log 2>&1
```

---

## 实测

- `bash nightly.sh worker` 实跑：
  - fingerprint median 1.4ms / p95 2.5ms
  - analyze 2.86s
  - 1 行入 benchmark_runs tags.baseline=true (后续可改 tags.nightly=true 区分趋势)

---

## 未做（W8 P1 gate / 用户协作）

- agent A/B 完整跑（3 fixture × 3 question × 3 runs × 2 arm = 54 runs）+ compare.py 报告
- nightly cron / systemd timer 真实接入（用户配置）
- GH Actions workflow（v1.2 决策）

---

## 闭环

W7 闭环。**v1.1 sprint W5-W7 三周完成 P1 gate 全部前置**：
- W5 MCP playbook ✅ (5e17b5e)
- W6 synthesized edges ✅ (8570689)
- W7 nightly + per-request toggle ✅ (71c9608 + 本次)

→ W8 P1 gate 验收（待用户协作 demo / 真 A/B 量化 / tag）
