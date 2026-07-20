# Lane B / T1-C / Artifact 与 Run 确认门报告

## 结果

- Artifact 的“创建修订运行”现在先打开共享 `ConfirmDialog`；只有确认才以最新且已 trim 的修订说明调用 `createRevision`。
- Run 的“取消运行”现在先确认，文案只陈述已证实的停止语义；“重试运行”维持直接执行，不增加确认摩擦。
- 两个确认框均透传 mutation pending，防止重复提交和在途关闭；成功后关闭，失败时保持可重试。
- 六个新文案 key 已登记到 `requests/lane-b-i18n.md`，本 lane 未修改翻译 JSON。

## 验证

- `npx vitest run src/__tests__/studio/artifact-revision-confirmation.test.tsx src/__tests__/studio/run-cancel-confirmation.test.tsx`：2 files / 3 tests 全绿。
- `npm run typecheck`：通过。
- 四个改动文件定向 ESLint：零 error；仅 Artifact 页原有 `lineage` hook dependency warning。
- Studio ST 必须在含本分支代码的 deployed integration endpoint 上执行；当前正式栈不含本分支且 `:3000` 受保护，本微批不以打旧栈制造假绿。集成验收阶段执行 smoke，并在最终部署候选上执行全量 ST。

## Kimi 协作实录

按用户要求将单 session 的等待窗口延长到约 9 分 40 秒。服务进程稳定、输出持续返回，但 Kimi 始终停在 fixture、Radix Tabs 与 mock 细节推演，产品与测试 diff 均为零；Codex 采用其中已证实的测试陷阱分析后直接实施。本报告不把推演记成 Kimi 的代码产出。
