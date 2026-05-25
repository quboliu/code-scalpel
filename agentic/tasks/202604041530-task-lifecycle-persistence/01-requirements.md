# 需求分析

## Task ID: 202604041530-task-lifecycle-persistence

## 需求背景

用户反馈：切换页面后 QA 对话及 Agent 任务消失。当前所有 LLM 任务的状态仅存在于页面组件本地 `useState`，组件卸载即丢失。

## 目标

所有涉及 LLM 的任务（QA 问答、Agent Ask/Analyze/Card/Skill、Advisor）必须满足：
1. **可中断** — 用户可以随时取消正在执行的任务
2. **Memory 集成** — 通过开关接入 Memory 系统
3. **切页面不中断** — 导航离开后任务继续执行，返回后可恢复查看
4. **任务中心监控** — 所有运行中的任务在任务中心可见

## 非目标

- 不改变后端 Agent 执行机制（已使用 `context.Background()`）
- 不改变 QA 后端流式接口
- 不重构 Advisor（已有独立 Zustand store）

## 影响范围

- QA 页面（`codesets/[id]/qa/page.tsx`）
- Agent 页面（`codesets/[id]/agent/page.tsx`）
- 任务中心活跃任务页
- API 客户端（`api.ts`）
- 新增全局任务 Store

## 验收标准

1. QA 页面发起问答后，切换到其他页面再切回来，对话内容保留，流式输出继续
2. Agent 任务发起后，切换页面，任务中心能看到该任务
3. 所有运行中的 LLM 任务均可在任务中心点击"停止"取消
4. QA/Agent 页面有取消按钮
