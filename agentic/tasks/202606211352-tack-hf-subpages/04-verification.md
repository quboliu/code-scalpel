# 04 部署与验证

## 文档信息

- Task ID: 202606211352-tack-hf-subpages
- 需求标题: Tack 子页 HF 化展示层重构
- 日期: 2026-06-21
- 执行人: Codex
- 部署环境: 本地工作区；未部署

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | 未执行 | 跳过 | 用户硬约束：Do NOT run docker/build/npm |
| 编译 | 未执行 | 跳过 | 用户硬约束：Do NOT run docker/build/npm |
| Whitespace | `git diff --check` | 通过 | 无输出 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端测试 | 未执行 | 跳过 | 用户禁止 npm；本次只做 presentation refactor |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| Tack 页面集成 | 未执行 | 跳过 | 用户说明 reviewer 后续 build/deploy/screenshot |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 目标页范围 | 仅修改六个 `tack/*` 子页 | `git diff --name-only` 显示六个目标页；另有任务文档目录 | 通过 |
| HF 组件复用 | 目标页复用 `PageHeader`、`FilterRail`、`AssetCard`、`AssetGrid`、`Tag`、`EmptyState`、`CardSkeleton` 等 | `rg` 检查有命中；Hooks/LLM 因表格式内容使用 dense sections + HF header/tag/empty/skeleton | 通过 |
| 去旧组件/去金 | 不再依赖旧 `ui/card`、`ui/badge`、`ui/input`；无 amber/yellow/gold 主题残留 | `rg` 检查无命中 | 通过 |
| 功能入口保留 | 原 API query/mutation 仍存在 | `rg` 检查 `api.agent.*`、`api.hooks.*`、`api.observability.*` 调用仍在 | 通过 |

## 5. 部署步骤记录

1. 未部署。
2. 未启动 dev server。
3. 未运行 docker/build/npm。

## 6. 实际验证结果

### 6.1 成功项

- `git diff --check` 通过。
- 目标页无旧 `ui/card`、`ui/badge`、`ui/input` 依赖残留。
- 目标页无 amber/yellow/gold 主题类名残留。
- API 调用和 mutation 调用在目标页中仍保留。

### 6.2 失败项

- 无。

### 6.3 无法验证项

- 原因: 用户明确禁止运行 docker/build/npm，并说明 reviewer 后续 build/deploy/screenshot。
- 风险: 可能存在未被静态 grep 捕获的 TypeScript 或运行期渲染问题。
- 替代验证: 进行改动范围、HF 组件复用、旧组件残留、主题色残留、API 调用保留的静态检查。

## 7. 验证证据

- `git diff --check`: 无输出。
- 旧组件与金色残留 `rg`: 无命中。
- API 调用 `rg`: 六个目标页仍包含原查询和 mutation 调用。

## 8. 验证结论

- 是否满足上线前最小验证要求: 在用户禁止 build/npm/docker 的前提下，满足本 turn 可执行的最小静态验证。
- 是否存在阻塞: 无代码实施阻塞；完整视觉和运行验证待 reviewer 执行。
