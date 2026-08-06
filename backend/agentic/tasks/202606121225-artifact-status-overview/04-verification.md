# 04 部署与验证

## 文档信息

- Task ID: 202606121225-artifact-status-overview
- 需求标题: 产物状态条重定义并迁至概览页
- 日期: 2026-06-12
- 执行人: Codex
- 部署环境: 本地 worktree，未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 后端构建 | `GOCACHE=/tmp/go-cache go build ./...` | 通过 | 用户指定门禁 |
| 前端构建 | `cd web/app && npm run build` | 通过 | 用户指定门禁；存在仓库既有 lint warning，不阻断 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| `pkg/api/artifact` | `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact` | 通过 | 覆盖聚合状态与既有 runs/rerun 行为 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| live 症状级验证 | 不在本轮执行 | 未执行 | 用户禁止 dev server/live 栈 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 概览页四格状态 | 知识图谱、Profile Card、术语册、架构图四格 | `rg` 确认 `ArtifactProductStatusGrid` 接入概览页 | 通过 |
| 术语册页旧状态条 | 旧项目级状态条不再出现 | `rg` 在术语册页未找到 `ArtifactStatusBar`、`artifact-runs`、`语义增强` | 通过 |

## 5. 部署步骤记录

1. 本轮不部署。

## 6. 实际验证结果

### 6.1 成功项

- `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact` 通过。
- `GOCACHE=/tmp/go-cache go build ./...` 通过。
- `cd web/app && npm run build` 通过。
- 静态搜索确认旧术语册状态条已移除，新概览页组件和 API client 已接入。

### 6.2 失败项

- 无阻断失败。
- `npm run build` 输出多处既有 lint warning，其中包含本次触及的概览页既有 `jobs` 依赖 warning，但构建成功。

### 6.3 无法验证项

- 原因: 用户明确禁止 dev server 与 live 栈。
- 风险: 无法在真实浏览器内确认视觉细节和点击链路。
- 替代验证: 通过后端测试、Go build、Next build 和报告中的 live 验收指引降低风险。

## 7. 验证证据

- 日志: 待补充。
- 截图: 不生成。
- 输出: Go test `ok github.com/quboliu/code-scalpel/backend/pkg/api/artifact 0.020s`；Next build 成功生成 34 个静态页面。
- 链接: 不适用。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本地门禁；真实浏览器/live 验收受用户约束未执行。
- 是否存在阻塞: 暂无。
