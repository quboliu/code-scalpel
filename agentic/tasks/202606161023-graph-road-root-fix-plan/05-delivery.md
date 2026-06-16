# 交付总结

已结合本地诊断与 Claude 评审形成最终执行方案：

```text
agentic/tasks/202606161023-graph-road-root-fix-plan/03-design.md
```

核心结论：彻底修复不能停留在圆角、透明度或 gate 微调；必须把业务符号节点和道路中转节点拆开。符号只能作为关系端点或接入口，不能作为其他关系路径的中间路口。

下一步建议从 `main` 新建 `fix/graph-symbol-road-router` worktree，按测试先行方式实现 `symbolRoadRouter`，替换同文件关系中的 `symbolBackbone` 中转逻辑，并在预览环境做真实浏览器验证。
