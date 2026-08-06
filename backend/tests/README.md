# tests/

测试体系的代码目录。**权威说明与命令速查见 [`docs/engineering/testing.md`](../docs/engineering/testing.md)（单一入口）。**

## 子目录导航

| 目录 | 内容 | 层 |
| --- | --- | --- |
| `graphtest/` | 语义产物（IR/图谱）契约断言库 + 自测（项目专用工具，真北脊梁） | unit + 图谱层 integration |
| `integration/` | 依赖栈支撑的集成测试（`canary_test.go` 地基哨兵、`migration_test.go` 真实 schema 链） | integration（`-tags=integration`） |
| `e2e/` | 端到端（`full_flow`、`v1.1_mvp_gate`），需全栈 | e2e（nightly） |
| `agent_evals/` | Agent 评测框架（确定性 grader，pass@k） | PR 门 |
| `testutil/` | 共享测试辅助：`RequireTestStack` fail-closed 护栏、HTTP 测试客户端 | — |

## 最快上手

```bash
make test-unit      # 纯单元（无依赖）
make test-canary    # 起隔离栈跑 dep-only 集成，用完即焚
```

## 三条铁律（详见主入口文档）
1. 无 ground truth → 正确性 = 自洽 + 跨引擎对账 + 重构行为保持
2. fail-closed：依赖缺失 `t.Fatal` 不 `t.Skip`
3. 隔离栈用完即焚，`CS_TEST_STACK=1` 护栏防误连主栈
