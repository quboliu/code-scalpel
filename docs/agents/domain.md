# 领域文档消费规则

Code Scalpel 是同一 Git 仓库内的 Go + Next.js monorepo，采用 multi-context 领域文档布局。工程技能在走查、诊断、设计或修改代码前，必须按下列顺序取得领域事实。

## 读取顺序

1. 读取根 `CONTEXT-MAP.md`，确定任务涉及的 context 及其权威文档。
2. 读取根 `CONTEXT.md`，取得跨前后端共享的 canonical 产品语言与核心不变式。
3. 只读与任务相关的 context 文档：
   - `backend/CONTEXT.md`：后端执行、持久化、worker 与系统领域补充。
   - `frontend/CONTEXT.md`：前端交互、Canvas、呈现与客户端能力补充。
4. 检查 `backend/docs/adr/`，只读与当前范围相关的 ADR。在 ADR registry 尚未迁到根目录前，该路径是全仓长期架构决策的权威位置。

上述路径是当前已落地的权威入口。若任一路径缺失，视为领域文档配置漂移：先核对 Git 历史与当前仓库结构，再修复入口；不得另建同义词表绕过。

## 定义优先级

- 根 `CONTEXT.md` 定义共享语言；子 context 只能补充当地语义，不得重新定义根术语。
- 一个概念只有一个 canonical 定义。子 context 需引用共享概念时，链接或简短指向根定义，不复制全文。
- Issue 标题、重构候选、诊断假设、测试名与交付文档必须使用词表中的 canonical 词汇。
- 所需概念尚未定义时，先排除同义词漂移；确认是真实缺口后，交由 `grill-with-docs` 在相应 context 补入。

## ADR 与运行事实

- 输出若与 accepted ADR 冲突，必须明示标记 ADR 及重开决策的证据，不得静默覆盖。
- ADR 是决策记录，不是当前运行状态的替代品。当源码、路由、schema、测试或部署产物已与 ADR 不一致时，先确定真实运行事实和变更来源，再把旧 ADR 标为 `superseded` 或增加后记。
- 任务级实施细节保留在 `agentic/tasks/<task-id>/`；只有跨任务长期生效的决策进入 ADR。
