# 交付总结：项目代码导读（前端篇 + 后端篇）

## 任务目标

为新加入者产出一份覆盖全项目的代码导读，分前端篇、后端篇两部分，要求结论**全部基于源码核对**（用户明确指出仓库文档与代码实现存在漂移）。

## 产出

- `docs/onboarding/README.md`：索引 + 项目定位 + 阅读顺序
- `docs/onboarding/前端篇.md`：Next.js SPA 工程底座 / 路由页面全图 / 状态管理 / API 客户端 / 共享组件 / 设计系统 / 数据流
- `docs/onboarding/后端篇.md`：服务入口 / 数据模型 / 代码分析主流水线 / API 全图 / Agent Harness / RAG / 生成服务 / 存储
- `docs/onboarding/_codex-review.md`：codex 事实核查报告 + 主持者（Claude）逐条裁决说明

## 关键过程与决策

1. 先读 CONTEXT.md + README 建立领域与架构心智，再派 5 个并行 explore agent 摸前后端结构。
2. **不直接采信 subagent 报告**——它们把设计文档（CONTEXT/ADR）的意图与代码实现混在一起；落盘前逐条用 grep/read 复核 load-bearing 事实。
3. 应用户要求，又派 codex（gpt-5.5）做逐行对照源码的事实核查；**作为主持者再逐条复核 codex 结论**，不盲信。

## 闭环验收

- codex 报 18 条问题；主持者复核后 **17 条成立并已据此修正三份文档**。
- **唯一例外 Finding 5**：codex 说 compose 服务数是 26，复核发现 codex 也错——`docker-compose.yml` 顶层仅 `services:`(行1) 与 `networks:`(行760) 两段，codex 把 networks 段下的 `codescalpel`/`render-internal` 误当 service；精确数为 **24 个 service**（README 旧值 21 亦为漂移，已改）。
- 顺带修正 README 两处实锤漂移：「21 个 compose 服务」→「24」；`DRAW_AI_*` env（代码中不存在）→ 真实的 `GENERATION_*`/`DEEPSEEK_*`/`PROVIDER_*`/`CUSTOM_LLM_*`/`EMBEDDING_*`。
- 三份导读文末均加「核对说明」，区分「代码已验证」与「设计意图/项目记忆」。

## 经验沉淀

文档会漂移、subagent 与 codex 都会误判——任何事实性结论只能以源码为准（已写入长期记忆 feedback_conclusions_from_source_not_docs）。
</content>
