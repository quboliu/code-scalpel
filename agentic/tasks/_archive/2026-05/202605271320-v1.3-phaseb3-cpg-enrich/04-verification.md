# 04 验证说明

## 文档信息

- Task ID: 202605271320-v1.3-phaseb3-cpg-enrich
- 需求标题: Phase B3 Joern CPG 到 IR 边类型增强
- 日期: 2026-05-27
- 负责人: Codex

## 1. 验证环境

- 仓库: `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-b3-cpgenrich`
- Joern: v4.0.548，复用另一个本地 worktree 的已安装 `joern-cli`
- Fixture: tokio 1.41.0 Rust CPG，路径 `agentic/tasks/202605270615-w1-joern-benchmark/work/tokio/cpg.bin`
- 输出文件:
  - 旧版: `/tmp/tokio-ir-b3-before.bin`
  - 新版: `/tmp/tokio-ir-b3.bin`

## 2. 旧版 baseline

命令:

```bash
git show HEAD:agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc > /tmp/cpg-to-ir-before.sc
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/agentic/tasks/202605270615-w1-joern-benchmark/joern-install/joern-cli/joern --script /tmp/cpg-to-ir-before.sc --param "cpgPath=/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-b3-cpgenrich/agentic/tasks/202605270615-w1-joern-benchmark/work/tokio/cpg.bin" --param "outPath=/tmp/tokio-ir-b3-before.bin" --param "language=rust"
```

结果:

| 指标 | 旧版结果 |
| --- | ---: |
| nodes | 53409 |
| edges | 58246 |
| edge_types | 6 |
| CONTAINS | 47334 |
| DEFINES | 5149 |
| REFERENCES | 5037 |
| CFG_NEXT | 239 |
| CFG_TRUE_BRANCH | 413 |
| CFG_FALSE_BRANCH | 74 |

## 3. 新版验证

命令:

```bash
cd agentic/tasks/202605270615-w1-joern-benchmark
./cpg-to-ir-test.sh /tmp/tokio-ir-b3.bin
```

结果:

| 指标 | 新版结果 |
| --- | ---: |
| nodes | 53409 |
| edges | 61364 |
| edge_types | 10 |
| CONTAINS | 47334 |
| DEFINES | 5148 |
| REFERENCES | 5037 |
| CFG_NEXT | 239 |
| CFG_TRUE_BRANCH | 413 |
| CFG_FALSE_BRANCH | 74 |
| CALLS | 2374 |
| ACCEPTS | 124 |
| RETURNS | 148 |
| FIELD_OF_TYPE | 473 |

Go `proto.Unmarshal` verifier 同步通过，未发现 unspecified node / edge type。

## 4. 对比结论

| 项 | 旧版 | 新版 | 结论 |
| --- | ---: | ---: | --- |
| edge_types | 6 | 10 | 达到 Phase B3 最低目标 |
| edges | 58246 | 61364 | 增加 3118 条边 |
| CONTAINS | 47334 | 47334 | 结构边未下降 |
| CFG 三类 | 726 | 726 | CFG 输出保持不变 |

新增类型来自 property-derived fallback：

- `CALLS`: `CALL.METHOD_FULL_NAME`
- `ACCEPTS`: `METHOD_PARAMETER_IN.TYPE_FULL_NAME` / `METHOD.parameterTypes`
- `RETURNS`: `METHOD_RETURN.TYPE_FULL_NAME` / `METHOD.returnType*`
- `FIELD_OF_TYPE`: `MEMBER.TYPE_FULL_NAME`

## 5. 未覆盖项与残余风险

- 本机当前 cached CPG 只有 tokio，未实际跑 C / C++ / Python fixture。
- tokio 未产出 `IMPORTS` / `IMPLEMENTS` / `EXTENDS`，但脚本已覆盖对应 property fallback；这些边需在有对应 CPG 的 fixture 上继续确认。
- `DEFINES` 从 5149 到 5148，差异为 1 条；`CONTAINS` 和 CFG 完全保持，未观察到结构边大幅下降。

## 6. 验证结论

Phase B3 的强制 tokio fixture 验证通过：Joern Rust 输出从 6 类边提升到 10 类边，满足 `>= 10` 验收标准。
