# 04 部署与验证

## 文档信息

- Task ID: 202606211237-hf-codesets-foundation
- 需求标题: HF 化 codesets 金标准基础组件与页面重构
- 日期: 2026-06-21
- 执行人: Codex
- 部署环境: 未部署；本轮只做代码编辑

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 构建 | 未执行 | 未验证 | 用户明确要求不运行 build；worktree 无 node_modules |
| 编译 / typecheck | 未执行 | 未验证 | 用户明确要求不安装依赖，由 human reviewer 后续执行 |
| 空白检查 | `git diff --check` | 通过 | 无 trailing whitespace 或冲突标记 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端单测 | 未执行 | 未验证 | 本轮不安装依赖、不运行测试 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| `/codesets` API 数据流 | 静态核对 `useQuery(['projects'], api.projects.list)` | 保留 | 未改 queryKey / queryFn |
| 筛选与排序 | 静态核对 `selectedLangs`、`selectedVis`、`selectedSource`、`sort`、`filtered` | 保留 | 三类 facet、搜索和四类排序仍在页面内 |
| 视图模式持久化 | 静态核对 `localStorage['codesets.view']` | 保留 | grid/list 切换仍写 localStorage |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 加载态 | 显示页头和卡片骨架 | 静态确认使用 `PageHeader` + `CardSkeleton` | 静态通过 |
| 错误态 | 显示 `projects.failedToLoad` | 静态确认保留错误态 | 静态通过 |
| 空态 | 无结果时显示空态；无项目时显示新建入口 | 静态确认使用 `EmptyState` 且保留新建 Link | 静态通过 |
| 网格视图 | 使用 HF `AssetCard` 网格 | 静态确认使用 `AssetGrid` + `CodesetCard` | 静态通过 |
| 列表视图 | 仍可显示密集列表行 | 静态确认 `CodesetRow` 保留链接、语言、来源、更新时间 | 静态通过 |
| 中英文 | 新增本地文字有 zh/en 分支或使用现有 `t()` | 静态确认 | 静态通过 |

## 5. 部署步骤记录

1. 未部署。
2. 未运行 docker / docker compose / live stack。
3. 未运行 `npm install`、build 或 typecheck。

## 6. 实际验证结果

### 6.1 成功项

- `git diff --check` 通过。
- `rg` 静态核对确认关键功能引用仍存在。
- `grep` 静态核对确认新页面无 NUL 字符。
- `rg` 静态核对确认本次新增/修改的 UI 没有 amber/yellow/gold/orange 类。

### 6.2 失败项

- 无已执行验证失败项。

### 6.3 无法验证项

- 原因: 用户明确禁止 build、安装依赖和 live stack；当前 worktree 无 node_modules。
- 风险: TypeScript 或运行时问题需要 human reviewer 后续 typecheck/build/screenshot 才能发现。
- 替代验证: 静态阅读、关键引用搜索、`git diff --check`。

## 7. 验证证据

- 日志: `git diff --check` 无输出，退出码 0。
- 截图: 未执行。
- 输出: `rg --files web/app/src/components/hf` 显示 7 个目标组件。
- 链接: 不适用。

## 8. 验证结论

- 是否满足上线前最小验证要求: 未完全满足；因用户硬约束，本轮只能完成静态验证。
- 是否存在阻塞: 对本轮交付无阻塞；上线前仍需 human reviewer 执行 typecheck/build/live screenshot。
