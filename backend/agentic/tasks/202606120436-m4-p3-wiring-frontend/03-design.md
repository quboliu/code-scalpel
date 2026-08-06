# 03 方案设计

## 文档信息

- Task ID: 202606120436-m4-p3-wiring-frontend
- 需求标题: Code Scalpel M4 P3 接线与前端收官
- 日期: 2026-06-12
- 负责人: Codex

> 设计原则（借鉴 Matt Pocock `to-prd`）：本文档**只记决策**——接口/schema/契约/交互级的决定，
> **不钉死具体文件路径与代码片段**（它们随实现快速漂移、最先过期；真实路径落在实施 commit 与
> `04-verification.md`）。例外：原型产出的状态机/reducer/schema/类型形状这类"决策即代码"的片段，
> 可截取关键部分内联，并注明来自原型。

## 1. 设计目标

- 在不重构 P1/P2 的前提下完成 P3 接线。
- 使用确定性数据摘要，不引入 LLM。
- API 保持向后兼容，新增能力 owner-scoped。
- 所有系统预制 Routine 默认 disabled，避免上线即执行。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 artifact processor 成功终态后检查四轨并写 memory | 接近真实终态，worker/API 都能复用 | processor 增加 memory 依赖 | 采用 |
| B | 只靠 artifact.track_finished hook 写 memory | 与事件模型一致 | 需要额外系统 hook/脚本资产，链路更长且更难测幂等 | 不采用 |
| C | memory REST 复用 agent handler 扩展 | 兼容现有前端路径，改动少 | handler 继续依赖 engine/store 适配 | 采用 |

## 3. 最终方案

### 3.1 方案说明

- Artifact processor 注入 memory store；每条轨道成功后读取同 project/version 四轨 run，只有四轨均为 succeeded 时生成一条 project scope conclusion memory。meta 写入 `artifact_conclusion_key` 做幂等。
- Orchestrator 增加单轨重派接口，供 `lexicon_refresh` handler 使用；接口只重置/派发指定 track。
- Routine handler registry 增加 `lexicon_refresh` 与 `health_digest`。`health_digest` 读取近 24h `artifact_runs/routine_runs/jobs(hook_execute)` 聚合计数，summary 直接进入 RoutineRun。
- Router seed 两条 system Routine，owner 使用平台账户，state 为 paused。
- Memory REST 新增 query filter、promote、全局 delete；前端使用 `scope/kind/source` 契约。
- Tack 增 Hook tab/page，使用既有 `/hooks` REST 做列表和 enabled patch。

### 3.2 选择理由

- 选择 processor 接线是因为结论依赖四轨终态和 artifact_meta，能直接用 DB 快照判断，不需要额外事件消费者。
- 单轨重派接口保持 Orchestrator 权责，避免 handler 直接复制 job 创建细节。
- 前端只做管理面最小 UI，沿现有亮色 dashboard 样式。

## 4. 实施切片（Vertical Slices）

> 借鉴 Matt Pocock `to-issues`：把最终方案拆成**端到端薄切片（tracer bullet）**，每片纵贯所有
> 集成层（schema/API/UI/测试），独立可演示/可验证。宁可多个薄切片，不要少数厚切片。
> - **类型**：AFK＝可由自动 agent 零人工上下文实现并合并；HITL＝需人介入（架构决策/设计评审）。优先 AFK。
> - **依赖**：填"被哪些切片阻塞"，按依赖顺序实施。
> - 即使本仓库不开 GitHub issue，此清单也用来指导并行实施与交付顺序。

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 四轨结论写记忆 | AFK | — | 1 | artifact 单测验证四轨后只写一次 |
| S-2 | Routine handler 扩充与 seed | AFK | S-1 | 2,3 | handler mock DB 单测 |
| S-3 | Memory REST/API/UI | AFK | — | 4 | API 单测 + tsc/build |
| S-4 | Hook UI | AFK | — | 5 | tsc/build |
| S-5 | 全量验证与报告 | AFK | S-1..S-4 | 1-5 | 指定命令全过并写 `/tmp/m4-p3-report.md` |

## 5. 变更点清单

> 记决策级变更（见顶部原则），避免逐文件罗列。

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | artifact processor/memory writer、routine handlers、memory API、frontend tack | 最小接线 |
| 接口 | 新增 memory promote/global delete/filter | 兼容旧端点 |
| 配置 | 无 | 不新增环境变量 |
| 部署 | 无 | 不跑 docker |
| 文档 | task docs 与 `/tmp/m4-p3-report.md` | 新加坡中文 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: `GET /agent/memory?scope=&kind=&source=&limit=`、`POST /agent/memory/:memory_id/promote`、`DELETE /agent/memory/:memory_id`。
- 请求: promote/delete 只含路径参数；list 使用 query。
- 响应: 统一返回 P1 memory 字段。
- 兼容性: 原 project-scoped memory 路径保留。

### 6.2 数据结构变更

- 不新增表；memory meta 增 `artifact_conclusion_key/source/analysis_version/tracks`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 既有 memory/hook/routine 路径不删除。
- 前端兼容: 更新类型后以新字段渲染。
- 数据兼容: 新增 memory/routine seed 行可保留。
- 部署兼容: 无迁移脚本变更。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 重复结论 | 记忆噪音 | meta key 查重 | memory kind/source 计数 |
| 单轨重派误改其他轨 | 额外 job | Orchestrator 单轨接口只处理指定 track | artifact_runs/job 数 |
| Handler 统计慢 | 摘要运行超时 | 24h 窗口 + group count | routine run duration |
| 前端误删 | 数据丢失 | owner-scoped delete，仅明确按钮触发 | API error/log |

## 9. 回滚方案

### 9.1 回滚条件

- 发现结论记忆重复、handler 误派发或前端 API 契约异常。

### 9.2 回滚步骤

1. 停用相关系统预制 Routine。
2. 回滚本次代码改动。
3. 如需清理数据，按 `artifact_conclusion_key` 删除自动生成 conclusion memory。

### 9.3 回滚影响

- 回滚代码后已写入的 auto memory 不影响主流程；可保留或按 meta 精确删除。

## 10. 验证方案

### 10.1 构建验证

- `GOCACHE=/tmp/codex-gocache go build ./...`
- `npm run typecheck` / `npm run build`

### 10.2 测试验证

- `GOCACHE=/tmp/codex-gocache go test ./...`
- 定向 handler/API 单测在全量测试内覆盖。

### 10.3 冒烟验证

- 前端 build 作为最小冒烟；如时间允许启动本地前端做页面症状检查。

### 10.4 监控观察点

- 

## 11. 设计结论

- 是否可实施:
- 实施边界:
- 需补充事项:
