# 02 现状分析

## 文档信息

- Task ID：`202608122222-architecture-deepening-review`
- 需求标题：整合领域文档配置并开展代码库架构深化体检
- 日期：2026-08-12
- 负责人：Codex

## 1. 迁移前实现位置

### 1.1 配置与领域文档位置

- 仓库根：无 `AGENTS.md`、`CLAUDE.md`、`CONTEXT.md`、`CONTEXT-MAP.md` 或 `docs/agents/`。
- 后端：`backend/AGENTS.md` 已有 `Agent skills` 区块；`backend/CONTEXT.md` 为 433 行综合词表；ADR 位于 `backend/docs/adr/`。
- 前端：`frontend/CLAUDE.md` 已有另一份 `Agent skills` 区块；`frontend/CONTEXT-MAP.md` 只登记 Studio；Studio 另有 119 行英文词表。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `backend/CONTEXT.md` | 当前全仓事实上的综合词表 | 是，迁移并收敛为后端补充 |
| `frontend/src/components/studio/CONTEXT.md` | Studio 局部词表 | 是，整合后移除第四层 |
| `frontend/CONTEXT-MAP.md` | 前端局部导航 | 是，转向根导航 |
| `backend/AGENTS.md` | 后端 agent 规则 | 是，修正冲突的领域布局说明 |
| `frontend/CLAUDE.md` | 前端 agent 规则 | 是，指向统一配置 |
| `backend/agentic/conventions/*.md` | 后端旧 setup 配置 | 是，改为兼容指针或消除重复 |
| `frontend/docs/agents/*.md` | 前端旧 setup 配置 | 是，改为兼容指针或消除重复 |
| `backend/docs/adr/*.md` | 当前 ADR 真源 | 否，只读与导航 |

## 2. 迁移前读取链

```text
仓库根启动 agent
  -> 根无领域导航
  -> 按触及目录偶然命中 backend/AGENTS.md 或 frontend/CLAUDE.md
  -> 后端规则要求单上下文；前端规则要求多上下文
  -> 可能漏读另一侧词表，或采用互相冲突的定义
```

## 3. 迁移前机制

### 3.1 既有保护

- 后端词表有丰富 canonical／Avoid 约束及 33 份 ADR。
- 前端 Studio 词表记录 Canvas、Canvas annotation 与 Capture bundle 等局部语言。
- 两侧都已选择 GitHub Issues 与同名五个 triage labels。

### 3.2 已确认冲突

- 后端词表明确 `Draft` 是 Document 的历史别名、不是独立实体；Studio 局部词表却把 Draft 定义为独立的未发布工作中实体。
- ADR 0031 决定 Annotation-to-AI 采用 semantic-first dual channel，drawio 不发送截图；Studio 局部词表仍写成视觉选择默认附图的 additive 模型，并引用不存在于该目录的 ADR 编号。
- ADR 0032 冻结 Studio／Workbench 语言；局部词表部分表述早于该冻结。
- 后端领域消费规则把 `backend/` 当仓库根，前端规则把 `frontend/` 当根，单仓库根没有统一路由。

## 4. 已知问题

- 领域文档的 Interface 取决于 agent 从哪个目录启动，缺乏 locality 与确定性。
- 旧配置重复且互相矛盾；每一份都很 shallow，删除任一份后规则会在另一侧以不同形式继续存在。
- 当前综合词表同时包含共享产品语言与实现细节，需在不丢知识的前提下逐步提高 locality。
- active `gh` 账号无法解析私有仓库；切换为具权 `quboliu` 账号的进程级 token 后确认仓库存在、Issues 已启用、Issue/PR 均为空，且初始仅 `wontfix` 属于五个 triage 标签之一。

## 5. 上下游影响

### 5.1 上游依赖

- 工作区继承的工程纪律。
- `setup-matt-pocock-skills` 的配置格式。
- 已接受 ADR，尤其 0008、0010、0013、0015、0016、0031、0032、0033。

### 5.2 下游影响

- `improve-codebase-architecture`、`diagnose`、`tdd` 等技能的领域语言读取。
- 后续 Issue、设计、测试名称与架构候选所采用的 canonical 词。
- 前后端 agent 启动时的上下文大小与准确性。

## 6. 工作树与远端状态

- 当前分支：`main`，起点与 `origin/main` 一致。
- 初始发现数个此前 Agent 的未跟踪任务目录；执行期间又出现一组已完成的部署边界、Go 配置与容器路径改动。用户随后明确要求统一整理、Commit 与 Push，因此这些改动改为“需逐项审计后纳入”，不是任意排除。
- 根 `commands.md` 是本轮在发现更具体任务档案规则前创建的临时记录，将无损迁入本任务目录后删除。
- 远端默认分支为 `main`；审计起点 `HEAD` 与 `origin/main` 均为 `70c35c78`，无分叉。

## 7. 现状结论

- 迁移前方案是否满足需求：否。
- 主要缺口：缺少根级真源与路由；局部定义冲突；重复配置没有单一维护点。
- 后续设计重点：先建立真实、可验证的文档 Interface，再以该 Interface 约束架构走查。
