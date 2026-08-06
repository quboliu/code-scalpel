# 部署与验证：M4 记忆一等化与沉淀机制

## 构建与单测
三趟（P1/P2/P3）各自全量 go build/test + 前端 tsc/next build 绿；事件并发消费/重放/配方拒收/hook 限速/导入幂等等单测齐备，无 t.Skip。

## live 验收（ADR 0022 §六逐项）
| 项 | 结果 |
| --- | --- |
| JSON 导入断言 | ✅ 启动日志 files=3 imported=3 existing=0 |
| 记忆跨会话生效 | ✅ /tack/memory 可见导入与新写记忆；conclusion 记忆由流水线自动写入 |
| hook 端到端 | ✅ 旗舰链实证：fork 术语册刷新例程→trigger→RerunTrack(lexicon)→artifact.track_finished 事件→hook 匹配→hook.execute job→write_memory 配方→hook-e2e-flag 记忆落行（events:2/hook_jobs:1 对账） |
| 四轨齐写结论 | ✅ 同链上 lexicon 补齐四轨后自动产出项目级 conclusion 记忆（含四轨 meta 计数） |
| 晨间工单 | ✅ fork health_digest 例程 trigger 后 run success，摘要入 routine_runs |
| 多实例消费/检索降级 | 单测覆盖（SKIP LOCKED 并发模拟、provider 缺失关键词回退） |
| 前端门禁 | ✅ /tack/memory、/tack/hooks puppeteer console error 0，截图 /tmp/m4-*.png |

## 验收链上的发现
- 预制例程 trigger 被 owner 校验正确拒绝（ADR 0017 owner 身份执行），fork→trigger 为正路——顺带 live 实证了 M1-S5 的 routine fork。
