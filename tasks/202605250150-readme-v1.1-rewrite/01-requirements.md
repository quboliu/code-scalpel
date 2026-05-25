# 需求分析

## 任务信息

- Task ID: 202605250150-readme-v1.1-rewrite
- 日期: 2026-05-25
- 任务级别: A（多文件改动 + 新增 CI 脚本）
- 触发上下文: v1.0 发布闭环后扫描发现 README.md / docs/access-pages.md 与真实
  代码状态严重脱节，影响新人上手。用户 + codex 联合复审确认范围。

## 需求背景

`v1.0` (commit b703552) 已经发布，但 README.md / docs/access-pages.md 内容
是项目早期写的，没跟上产品演进：

- Code Scalpel 已经从"语义代码图谱"扩展为多模块平台（Code / Diagrams /
  Skills / Tack / Tasks / Workbench / Agent / Space）
- 前端入口已从 `/projects/*` 全部迁移到 `/codesets/[id]/*`
- 实际有 56 个 page.tsx 路由 / 21 个 docker compose 服务 / 18 个 pkg 子包

新人按现 README 上手会被引导到不存在的 `/projects` / `/observability` 等
路径，CLI 章节也夸大了能力。

## 目标

- 重写 README.md，反映 v1.0 实际产品形态
- 同步重写 `docs/access-pages.md`（README 链接的下一跳）
- 新增"10 分钟 Quickstart"段落，让新人能跑起来 + 知道入口
- 新增**路由漂移检测脚本**，把"文档与代码出入"变成可执行检查，避免再漂移
- 修复几个小问题（保留之前已经做过的 README 小修：删 self-ref 段、`\n`
  literal、章节跳号）

## 非目标

- **不重写所有 API 端点表**：codex 复审建议放模块级概览 + 源码位置，详细清单
  推后
- **不动 CLAUDE.md / AGENTS.md**：项目规则文档不在范围
- **不重写所有 docs/ 下的旧 task 文档**：仅 access-pages.md
- **不改 CI 配置** 把脚本接入 CI：先有本地脚本，CI 接入留 v1.2
- **不动产品代码**：仅文档与新增脚本

## 输入

- 现 `README.md` + `docs/access-pages.md` 全文
- codex 复审报告（在 02-current-state.md 中沉淀）
- 真实代码状态：page.tsx 列表、API 路由表、compose 服务表、CLI 命令表

## 输出

| 类型 | 路径 |
| --- | --- |
| 文档 | `README.md` 重写 |
| 文档 | `docs/access-pages.md` 重写 |
| 文档 | `tasks/202605250150-readme-v1.1-rewrite/01..05.md + commands.md` |
| 脚本 | `scripts/check-routes-drift.sh`（或 `.mjs`） |
| 维护 | 清理 `TODO` 已修项 |

## 约束

- 文档语言：新加坡中文（CLAUDE.md 规则）
- 路由漂移脚本要可独立运行（不依赖在线服务），输出能让人快速 diff
- README 不再手抄全表（避免再次漂移），用模块级入口 + 链到 access-pages
- 术语：用户界面统一叫 "codeset"，后端 API 仍叫 "project"（兼容历史），README
  里要明文说明这层映射

## 风险

- 重写过程中可能误删或误改其他已发布内容（如 mermaid 图）—— 通过 git diff
  审核 + codex 终审控制
- 路由漂移脚本如果太严格，将来 next.js group/dynamic route 增减会触发噪声 —— 
  设计阶段就要预留"忽略列表"机制

## 验收

- VC1: 新 README 中提到的每一个页面/服务/API 入口都能在代码侧找到对应实现
  （路由漂移脚本通过 = 0 mismatch）
- VC2: `docs/access-pages.md` 列出的所有 `/dashboard/*` 路径都对应一个真实的
  `page.tsx`
- VC3: Quickstart 段落里每个命令在干净环境 + 默认配置下可执行（不验证完全跑通
  分析，只验证步骤序列引用真实命令）
- VC4: codex 终审报告无"高优先级遗漏 / 误判"
- VC5: 之前的小修保留：无 self-ref 段、无 `\n` literal、章节连续编号
