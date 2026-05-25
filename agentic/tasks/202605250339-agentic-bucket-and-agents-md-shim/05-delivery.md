# 交付总结与闭环

## 文档信息

- Task ID: 202605250339-agentic-bucket-and-agents-md-shim
- 日期: 2026-05-25
- 任务级别: P
- 关联任务: 上一轮 codex 复审定稿（task `b3rt91x3m`）

## 变更说明

### 改了什么

在 v1.1 文档清理之后，把"AI 协作过程产物"全部从顶层独立到 `agentic/` 一级桶；
AGENTS.md 按 OpenAI / Anthropic "规则索引非详尽手册" 推荐瘦身一半；
CLAUDE.md 改为 AGENTS.md 软链接实现 single source of truth。

### 改动的文件

| 类型 | 路径 | 操作 |
| --- | --- | --- |
| 新建桶 | `agentic/` | 顶层一级桶 |
| 新建 | `agentic/README.md` | 桶语义说明，与 `skills/` / `.claude/` 等边界 |
| 迁入 | `agentic/workflows/git.md` | 原 `GIT-WORKFLOW.md` |
| 迁入 | `agentic/tasks/` | 原 `tasks/`（337 目录） |
| 新建 | `agentic/tasks/README.md` | canonical path / 历史 cross-ref 语义说明 |
| 迁入 | `agentic/conventions/` | 原 `docs/agents/` |
| 迁入 | `agentic/backlog.md` | 原 `TODO` |
| 新建 | `docs/engineering/debugging.md` | AGENTS.md 调试纪律下放 |
| 新建 | `docs/engineering/docker.md` | AGENTS.md Docker 资源约束下放 |
| 重写 | `AGENTS.md` | 19316 → 9472 字节，主干索引 + 链接 |
| 软链 | `CLAUDE.md` → `AGENTS.md` | rm + ln -s |
| 活文档 cross-ref | `README.md` / `AGENTS.md` / `CLAUDE.md` / `agentic/workflows/git.md` | 14+14+1+2 处旧路径更新 |
| 物理清理 | `.tmp/` / `.next/` | 移到仓库外（root-owned 文件需用户 sudo 删） |

### 为什么这么改

1. **顶层视觉分区**：把"产品代码 + AI 协作沉淀"混放变成清晰分区，新人打开仓库立刻看清哪是产品哪是流程
2. **single source of truth**：AGENTS.md / CLAUDE.md 不再两份漂移
3. **接近 Codex 32 KiB 上限风险**：瘦身后远离边界
4. **可扩展性**：未来要加 dev-skill / hook / plugin 时，有清晰桶承载

### 协作说明

设计 + 实施 + 验证均由 Claude 在 codex 复审定稿后执行。
codex 复审纠正了 Claude 初稿的 3 个错误（不该建 `agentic/skills/` 占位、不该批量改历史、不该留 tasks symlink）+ 补了 5 个 Claude 漏的点（`.tmp/` 1.2G、`.next/`、`TODO` 处置、AGENTS.md 字数上限、docs/agents 去向）。

## 闭环验收

### 验收逐条结果（详 04-verification.md）

| 编号 | 验收项 | 结果 |
| --- | --- | --- |
| VC1 | 顶层目录 ≤ 13，新增 agentic/ | ✅ 12 |
| VC2 | 顶层无 GIT-WORKFLOW.md / TODO / tasks/ / docs/agents | ✅ |
| VC3 | AGENTS.md ≤ 10K | ✅ 9472 |
| VC4 | readlink CLAUDE.md → AGENTS.md | ✅ |
| VC5 | 路由漂移 0 mismatch | ✅ |
| VC6 | 活文档无失效引用 | ✅ |
| VC7 | 阶段独立可 revert | ✅ |

### 已知遗留

1. `../.tmp-orphan/` 1.1G 在仓库外，需用户 `sudo rm -rf ../.tmp-orphan` 真正释放磁盘
2. 历史 task 文档保留旧 `tasks/<id>/` 引用（codex 规则不动）
3. `agentic/tasks/_archive/` 归档（任务数已超 200）另立任务

### 上线建议 / 是否可发布

可发布。直接 push main。无 docker 重建、无服务重启需求。
旧路径如 `https://github.com/.../blob/main/GIT-WORKFLOW.md` 等外部链接会 404，但本仓库默认无外部引用追踪。

### 后续待办

- `agentic/tasks/_archive/` 归档 6 个月前任务（另立任务）
- 如未来要加 dev-time skill：参考 codex 建议走 `.claude/skills/`（单工具）或 `.agents/skills/`（vendor-neutral canonical），**不要**写到 `agentic/skills/`
- 用户在本机执行：`sudo rm -rf /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/.tmp-orphan` 释放 1.1G 磁盘
