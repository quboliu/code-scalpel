# 04 验证说明

## 文档信息

- Task ID: 202605271242-v1.3-phaseb2-soot-extend
- 需求标题: Phase B2 扩展 SootUp Java POC emit 边覆盖
- 日期: 2026-05-27
- 负责人: Codex

## 1. 验证环境

- 仓库路径：`/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel-b2-soot-gpt55h`
- Java worker：`agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/target/sootup-worker.jar`
- spring-core fixture：`~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar`
- 说明：brief 指定的 `/tmp/spring-core-extracted/` 在本机不存在，因此使用 W1 已验证过的同版本 spring-core 6.2.0 JAR 作为等价 bytecode fixture。

## 2. 构建验证

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Maven package | `mvn -f agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/pom.xml -DskipTests package` | 通过 |
| diff 检查 | `git diff --check` | 通过，无 whitespace error |

## 3. spring-core proto self-test

命令：

```bash
java -jar agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/target/sootup-worker.jar \
  --source ~/.m2/repository/org/springframework/spring-core/6.2.0/spring-core-6.2.0.jar \
  --emit proto > /tmp/spring-soot.bin
```

结果：

| 指标 | 实测值 | 验收 |
| --- | ---: | --- |
| proto 文件大小 | 352,471,262 bytes | 通过，> 1MB |
| 节点数 | 373,332 | 通过，>= 241K |
| 边数 | 591,022 | 通过，>= 241K |
| edge type count | 14 | 通过，>= 12 |
| ADR endpoint / batch 校验 | 0 errors | 通过 |

## 4. edge type 覆盖

| EdgeType | Count | 硬目标 |
| --- | ---: | --- |
| `EDGE_TYPE_CONTAINS` | 102,194 | 是 |
| `EDGE_TYPE_DEFINES` | 33,112 | 是 |
| `EDGE_TYPE_CALLS` | 22,527 | 是 |
| `EDGE_TYPE_IMPLEMENTS` | 394 | 是 |
| `EDGE_TYPE_EXTENDS` | 1,217 | 是 |
| `EDGE_TYPE_ACCEPTS` | 13,043 | 是 |
| `EDGE_TYPE_RETURNS` | 15,620 | 是 |
| `EDGE_TYPE_FIELD_OF_TYPE` | 3,366 | 是 |
| `EDGE_TYPE_OVERRIDES` | 1,665 | 是 |
| `EDGE_TYPE_READS` | 176,087 | 是 |
| `EDGE_TYPE_WRITES` | 126,942 | 是 |
| `EDGE_TYPE_CFG_NEXT` | 86,670 | 是 |
| `EDGE_TYPE_CFG_TRUE_BRANCH` | 85 | 额外 |
| `EDGE_TYPE_CFG_FALSE_BRANCH` | 8,100 | 额外 |

## 5. node type 分布

| NodeType | Count |
| --- | ---: |
| `NODE_TYPE_BASIC_BLOCK` | 101,013 |
| `NODE_TYPE_CLASS` | 1,369 |
| `NODE_TYPE_CONSTANT` | 20,883 |
| `NODE_TYPE_ENUM` | 28 |
| `NODE_TYPE_FIELD` | 3,366 |
| `NODE_TYPE_INTERFACE` | 263 |
| `NODE_TYPE_METHOD` | 11,412 |
| `NODE_TYPE_NAMED_TYPE` | 107 |
| `NODE_TYPE_PACKAGE` | 59 |
| `NODE_TYPE_PARAMETER` | 13,043 |
| `NODE_TYPE_RESULT` | 7,810 |
| `NODE_TYPE_VARIABLE` | 213,979 |

## 6. Go shim 集成验证

命令：

```bash
/usr/local/go/bin/go test -tags integration ./pkg/analyzer/javasoot/...
```

结果：通过，`ok github.com/quboliu/code-scalpel/backend/pkg/analyzer/javasoot 0.004s`。

## 7. 已知限制

- 本次未使用 `/tmp/spring-core-extracted/`，因为该目录不存在；验证使用同版本 spring-core JAR。
- `BASIC_BLOCK` 仍是 W1 POC 的 statement 级近似，不在本任务改为真实 basic block 聚合。
- `CFG_TRUE_BRANCH` 对 switch 多 case 受 ADR source out-degree strict-one 约束，emit 端 keep-first，避免 batch validation 违规。

## 8. 验证结论

本次 Phase B2 的构建、spring-core fixture 统计、硬目标 edge type 覆盖、节点/边数量门槛、ADR domain/range 校验和 Go shim integration test 均已通过。
