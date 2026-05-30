# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605300952` |
| 2 | `mkdir -p ... && cat > 01/02/03/commands.md` | 创建本次任务需求、现状、设计和命令记录 | 成功 |
| 3 | `apply_patch` | 首次尝试修改 `/workbench/doc` 版本区 | 失败，页面内部组件名与记忆中的 `WorkbenchTracePanel` 不一致 |
| 4 | `rg -n "function .*Trace|版本|revisions:|Revision|ProposalEvidencePanel|type ProposalEvidenceView" web/app/src/app/(dashboard)/workbench/doc/page.tsx` | 硬失败后定位相关局部函数 | 成功，确认组件名为 `TracePanel` |
| 5 | `sed -n '40,95p' ... && sed -n '1060,1255p' ...` | 硬失败后读取类型定义和版本区局部代码 | 成功 |
| 6 | `apply_patch` | 在 `TracePanel` 中新增 revision 查看/对比 UI 与 helper | 成功 |
| 7 | `cat > 04-verification.md && cat > 05-delivery.md && cat > commands.md` | 补齐验证说明、交付总结和命令记录 | 成功 |
