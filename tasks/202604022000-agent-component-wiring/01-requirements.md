# 需求分析：Agent 组件接入 & 代码清理

## 文档信息

- Task ID: 202604022000-agent-component-wiring
- 任务级别: A 级
- 日期: 2026-04-02

## 需求背景

P0-P3 架构改造和 LLM Provider 适配已完成。但多个已实现的组件尚未接入运行路径，需要完成最后的接线工作。

## 目标

完成以下组件接入：

1. **AbortController 替换裸 context** — 在 executeToolBatchConcurrent 中使用 SiblingGroup，一个工具失败取消同批次其他工具
2. **Prompt Cache BuildBlocks** — runNativeToolUse 使用 BuildBlocks 替代 Build，支持 prompt cache
3. **Background Agent 暴露** — spawn_agent.go 增加 mode 参数，支持 sync/background 模式
4. **Extended Thinking** — runNativeToolUse 设置 Thinking 配置
5. **Token 统计回写** — session 完成时回写 total_prompt_tokens 和 total_completion_tokens

## 非目标

- Memory 系统集成（需要额外的 LLM 调用来提取记忆，复杂度较高，单独任务）
- engine.go 死代码清理（需要仔细检查引用关系，单独任务）

## 验收标准

1. `go build ./...` 编译通过
2. 现有测试不受影响
3. 每个组件接入点逻辑正确
