# 04 部署与验证

## 文档信息

- Task ID: 202606112354-m2-artifact-self-pollution
- 需求标题: 修复 M2 产物管线自产物回流污染
- 日期: 2026-06-11
- 执行人: Codex
- 部署环境: 本地开发环境，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 全量构建 | `GOCACHE=/tmp/go-build-cache go build ./...` | 通过 | 按用户要求使用 `/tmp` GOCACHE |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 相关包 | `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/artifact` | 通过 | 覆盖 artifacts README 过滤与 prompt 结构注入 |
| 全量 | `GOCACHE=/tmp/go-build-cache go test ./...` | 通过 | 覆盖概念/符号双子模块既有回归 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 未执行服务级集成 | 不启动 worker/Neo4j/Docker | 未执行 | 用户明确要求不跑 docker；本次用单元层锁定行为 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| lexicon README 候选隔离 | `artifacts/<version>/readme/project-readme.md` 不产生候选/evidence | 新单测通过 | 是 |
| readme prompt 接地 | prompt 包含真实结构和只引用存在路径约束 | 新单测通过 | 是 |

## 5. 部署步骤记录

1. 未部署。
2. 未运行 git。
3. 未运行 docker。

## 6. 实际验证结果

### 6.1 成功项

- 相关包测试通过。
- 全量构建通过。
- 全量测试通过。

### 6.2 失败项

- 红灯阶段曾失败，证明原缺陷可复现：lexicon 泄漏 artifacts README；readme 结构接口不存在。

### 6.3 无法验证项

- 原因: 用户要求不跑 docker，未启动真实 Neo4j/worker。
- 风险: 生产图谱 package list 为空时 readme prompt 会提示“未在当前结构中确认”，不再允许编造路径。
- 替代验证: 单元测试覆盖结构注入和生成源过滤；全量 Go 测试覆盖回归。

## 7. 验证证据

- `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/artifact`: 通过。
- `GOCACHE=/tmp/go-build-cache go build ./...`: 通过。
- `GOCACHE=/tmp/go-build-cache go test ./...`: 通过。

## 8. 验证结论

- 是否满足上线前最小验证要求: 是。
- 是否存在阻塞: 无。
