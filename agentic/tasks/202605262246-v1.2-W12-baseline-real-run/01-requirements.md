# 01-需求：v1.2 W12 — docker baseline 真跑落 baseline

> task-id：202605262246-v1.2-W12-baseline-real-run
> 等级：S（仅跑脚本 + 落文件 + 写分析）

## 背景

W6.1 partial 之后 Java baseline 停在 17/7（远低于 mock 12/21）。W11 e2e harness ship 但
没真跑 Rust baseline。W12 收口：

- 跑 W6 harness 落新 Java baseline（衡量 W14 改善程度）
- 跑 W11 harness 落首次 Rust baseline
- 分析 real-run vs mock gap（区分"本 sprint 没修的 LSP server 行为" vs"v1.2 sprint 代码缺陷"）

## 目标

- ✅ `agentic/tasks/202605260957-v1.2-W6-java-e2e-docker/baseline/sample.ir.json` 落新版
- ✅ `agentic/tasks/202605262134-v1.2-W11-rust-e2e-docker/baseline/sample.ir.json` 落首版
- ✅ closure 分析

## 实测结果

| Worker | NT (real) | NT (mock) | ET (real) | ET (mock) | 完成度 |
|---|---|---|---|---|---|
| Java JDT | **7** | 12 | **4** | 21 | NT 58% / ET 19% |
| Rust rust-analyzer | **9** | 11 | **4** | 14 | NT 82% / ET 29% |

详细：
- Java：18 nodes / 16 edges（vs W6.1 partial 17/7 → 改善 +1 NT 类 + 9 边）
- Rust：30 nodes / 15 edges（首版 baseline）
