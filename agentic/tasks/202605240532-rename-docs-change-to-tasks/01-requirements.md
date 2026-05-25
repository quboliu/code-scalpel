# 01-需求分析

## 需求背景
仓库长期任务文档位于 `tasks`，在顶层可见性、路径可读性与“顶层目录可识别性”上不一致。基于现有流程要求，需要将任务目录提升到仓库根级 `tasks`。

## 目标与非目标
- 目标
  - 将 `tasks` 目录改名为 `tasks`。
  - 同步更新仓库内所有文档/注释/配置中的 `tasks` 字面路径引用。
  - 同步更新流程文档（`CLAUDE.md`、`AGENTS.md` 及相关 agent 参考文档）。
  - 在本次任务目录中补齐 5 件套及 `commands.md`。
- 非目标
  - 不调整任务目录内具体业务内容。
  - 不更改 `.md` 外的源码实现逻辑。
  - 不调整第三方文件（`THIRD_PARTY_NOTICES.md`）与 `.git`。

## 输入输出
- 输入
  - 现有 `tasks` 全量目录与 `tasks` 路径引用。
  - `CLAUDE.md`、`AGENTS.md`。
- 输出
  - 根目录下新增 `tasks/`，包含历史及新任务。
  - `tasks` 全文路径替换为 `tasks` 的全仓库引用清单。
  - 完成本任务的 `tasks/202605240532-rename-docs-change-to-tasks/` 五件套文档。

## 影响范围
- 仓库根级目录与规则文档。
- 所有历史任务文档与命令记录（主要在 `*.md`）。
- 部分 Go/TS 源码注释中的文档路径说明。
- CI/compose 配置中的任务路径引用。

## 约束条件
- 保持一次性改名和路径替换，不拆分成多次局部补丁。
- 白名单文件与目录不得改（`node_modules`、`.next`、`THIRD_PARTY_NOTICES.md`）。
- 按流程产出 5 件套 + `commands.md`。
- 本任务文档语言为新加坡中文。

## 风险点
- 大规模重命名可能引发引用遗漏导致流程文档与 CI 脚本不一致。
- 变更数量大，需避免误改历史或第三方内容。
- `git` 索引写入限制可能影响提交操作。

## 验收标准
- `tasks` 不再存在，`tasks` 存在且包含原全部任务。
- 目标文件类型内无 `tasks` 字面字符串。
- `GIT-WORKFLOW.md`、`CLAUDE.md`、`AGENTS.md` 等核心文件的示例路径已更新。
- 完成 `tasks/<task-id>/01-05` 与 `commands.md`。
- `cd web/app && npx tsc --noEmit` 与 `go build ./...` 均执行通过。
