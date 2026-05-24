# 05 交付总结与闭环 — 下线 Studio 工作台

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 任务级别: A 级（多文件前端：删 1 个路由页 + 移除入口 + 链接修正 + i18n 清理）
- 日期: 2026-05-19
- 前置任务: 202605191058（templates → diagram-sets 迁移 + paper 卡上线）

## 变更说明

### 改了什么

Studio 工作台的「挑模板生成」能力已被 Agent 的 `paper` 卡完全替代，本任务下线冗余的
Studio 工作台页与其全部入口。`studio/runs`、`studio/artifacts` 详情页因 agent/paper
流程仍依赖而保留。

### 为什么这么改

- 工作台与 paper 卡功能重叠，是冗余入口
- 前置任务 202605191058 的 05-delivery 已把「Studio 工作台彻底下线」列为后续任务

### 改动的文件

| 文件 | 改动 |
| --- | --- |
| `codesets/[id]/studio/page.tsx` | 删除（工作台页） |
| `codesets/[id]/layout.tsx` | 删导航 tab + `Sparkles` 死导入 |
| `codesets/[id]/page.tsx` | 删 overview Studio QuickLink + `Sparkles` 死导入 |
| `tasks/generation/page.tsx` | run 卡片链接由 `/studio` 改为 `/studio/runs/${run.id}`（语义修正） |
| `codesets/[id]/studio/runs/[runId]/page.tsx` | 2 处 backHref `/studio` → `/agent` |
| `codesets/[id]/studio/artifacts/[artifactId]/page.tsx` | 1 处 backHref `/studio` → `/agent` |
| `lib/i18n.tsx` | 删 32 个死键×2 locale；`studio.backToStudio` → `studio.backToAgent` |

### 是否有配置/接口/数据变更

无。纯前端路由与文案改动，不涉及后端 API、DB schema、配置、部署脚本。

### 回滚预案

`git revert` 本任务 commit 即可。纯前端、零数据变更、零 schema 变更，回滚无成本。

### 已知限制

- `studio/runs`、`studio/artifacts` 详情页 URL 仍含 `/studio/` 段（路径迁移留作独立任务）
- `studio/_components.tsx` 中原 page.tsx 专用的少量 export 现已无引用，未深挖清理
- `studio/runs` 页第 88 行 `run.template?.name` 是前置任务前端类型未收口的遗留，非本任务范围

## 闭环验收

### 需求是否完成

| 验收项 | 状态 |
| --- | --- |
| AC1 工作台页已删除 | ✅ |
| AC2 顶部导航无 Studio tab | ✅ |
| AC3 overview 无 Studio QuickLink | ✅ |
| AC4 runs/artifacts 详情页保留可达 | ✅ |
| AC5 返回按钮指向有效页 | ✅ |
| AC6 frontend 构建通过 | ✅ |

### 验证证据

- 构建：`docker compose build frontend` 通过（Next 严格模式会暴露死导入/缺失键）
- 悬挂引用核查：`backToStudio` / 已删 `studio.*` 键 / `Sparkles` / bare `/studio` 链接
  全部 grep 为空
- i18n：保留的 8 个键经 `--exclude=i18n.tsx` 核对确认仍被 agent 运行页复用
- 浏览器症状级：详见 04-verification.md，建议用户在浏览器确认导航与 404 行为

### 遗留问题

1. `studio/runs`、`studio/artifacts` 路径迁出 `/studio/`（独立任务，03-design 方案 C）
2. `_components.tsx` 死 export 清理（低优先级）
3. 下一项：M7 物理下线 templates 表 + `pkg/api/template` 等后端包

### 上线建议

**可发布**：纯前端改动，构建通过，无后端/数据风险。建议用户浏览器点一遍确认
导航与产物详情页返回行为后即可发布。

## 提交记录

- `refactor(studio): 下线 Studio 工作台页与入口，产物详情页保留`（本 commit）
