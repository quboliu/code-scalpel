# 04 部署与验证

## 文档信息

- Task ID: 202606211352-tasks-hf-refactor
- 需求标题: Tasks 子页面 HF 化展示重构
- 日期: 2026-06-21
- 执行人: Codex
- 部署环境: 未部署；本次仅做代码修改与静态检查

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | 未执行 | 未验证 | 用户明确要求不要运行 build/npm |
| 编译 | 未执行 | 未验证 | 用户明确要求不要运行 build/npm |
| Diff 空白检查 | `git diff --check` | 通过 | 未发现 whitespace error |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端单测 | 未执行 | 未验证 | 用户明确要求不要运行 npm；本任务为展示层改造 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端集成 | 未执行 | 未验证 | 未启动服务；reviewer 后续 build/deploy/screenshot |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 目标页复用 HF 组件 | 五个目标页导入并使用 `PageHeader`，列表页使用 `FilterRail`，加载/空态使用 `CardSkeleton`/`EmptyState` | `rg "@/components/hf"` 覆盖五个目标页 | 通过 |
| 去旧卡片组件 | 目标页不再导入旧 `ui/card`、`ui/badge`、`ui/skeleton` | `rg "from '@/components/ui/(card\|badge\|skeleton)'"` 无匹配 | 通过 |
| 去金色主题 | 目标页无 `bg-amber` / `text-amber` / `yellow` / `gold` / `orange` | `rg` 无匹配 | 通过 |
| 全部任务功能保留 | `useUnifiedTasks`、`TaskRow`、`onStop`、`showLive` 保留 | 静态搜索确认仍存在 | 通过 |
| Agent 观测轮询保留 | `api.observability.getAgent()` 与 `refetchInterval: 5000` 保留 | 静态搜索确认仍存在 | 通过 |
| Services 观测轮询与外链保留 | `api.observability.get()`、`refetchInterval: 5000`、`buildServiceUrl`、`target="_blank"` 保留 | 静态搜索确认仍存在 | 通过 |
| Routine 列表 CRUD 保留 | list/create/update/trigger/remove/fork/handlers 调用保留 | 静态搜索确认仍存在 | 通过 |
| Routine 详情轮询保留 | `api.routines.get(id)`、`api.routines.runs(id, 50)`、15s/10s 轮询保留 | 静态搜索确认仍存在 | 通过 |
| Routine 双语文案 | 新增 `tasks.routines.*` EN/ZH key | 静态搜索确认 key 成对加入 | 通过 |

## 5. 部署步骤记录

1. 未部署。
2. 未启动本地 dev server。
3. 未执行 Docker / build / npm。

## 6. 实际验证结果

### 6.1 成功项

- `git diff --check` 通过。
- 目标页均复用 `hf/` 组件。
- 目标页未发现旧 `ui/card`、`ui/badge`、`ui/skeleton` 导入。
- 目标页未发现 amber/yellow/gold/orange 主题类。
- 核心数据抓取、轮询、mutation、行操作、外部链接通过静态搜索确认仍在。

### 6.2 失败项

- 无静态检查失败项。

### 6.3 无法验证项

- 原因: 用户明确禁止运行 Docker/build/npm，且说明 reviewer 后续 build/deploy/screenshot。
- 风险: TypeScript 编译错误、浏览器渲染问题、console error 只能由后续 build/live 验证发现。
- 替代验证: 静态搜索、diff 空白检查、逐页功能入口对照。

## 7. 验证证据

- `git diff --check`: 通过，无输出。
- `rg` 静态扫描: 目标页旧卡片导入、金色主题类、`React.` 未导入引用均无匹配。
- 功能保留扫描: 查询、轮询、mutation、`TaskRow`、`showLive`、`target="_blank"` 均可在目标文件中定位。

## 8. 验证结论

- 是否满足上线前最小验证要求: 满足本次约束下的最小静态验证；未满足完整上线验证。
- 是否存在阻塞: 无代码层阻塞；仍需 reviewer 执行 build/deploy/screenshot 和 console 检查后才可发布。
