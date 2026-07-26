# T9-A / P16 文档阅读详情：K3 自主设计与实施包（仅桌面）

你是 Kimi Code K3。本轮由你主导 T9-A 的 UI/UX 设计决策、生产实现、测试与实施报告；Codex 只在你自然完成后做独立验收。不要只交付建议或计划，必须完成可运行的实现。

## 目标与依据

- 当前分支必须是 `feat/202607192147-kimi-uiux-lane-a-t9a-document-reader-r2`；不是则立即停止，不写任何文件。
- 先读：
  - `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 P16/T9-A；
  - `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` 的 P16；
  - 现有 document reader 源码、相邻测试，以及已有 `PaneRailChrome`、`ConfirmDialog`、`SaveStatusPill` 的真实契约。
- 以源码事实为准；在保持既有亮色基础设计语言、桌面信息密度和现有产品能力不降级的前提下，由你选择唯一、可实施的视觉和交互方案。
- 用户已明确：**不要开展移动端专项工作**。不得新增移动端断点、抽屉或专属移动交互；只可保留既有窄视口行为，不能破坏它。

## 本批完成定义

完成 P16 `/doc-collections/[documentId]` 的全部 T9-A 条目，并让每个改变可从代码与测试中验证：

1. 标题编辑入口可发现、具备准确 `aria-label`，并有明确 Enter 提交、Esc 取消语义；
2. 阅读窗格使用已有 `PaneRailChrome`，不重造共享组件；
3. 正文阅读宽度收敛到约 `max-w-[820px]`，加载骨架与真实桌面阅读结构一致；
4. Monaco/编辑器存在未保存更改时，离开或切换前使用已有 `ConfirmDialog` 保护，不吞掉用户内容；
5. 保存状态展示绝对时间，错误状态可操作且能真实重试；
6. `runExtraction` 长任务有进行中反馈、失败有可达且真实的重试路径；
7. 覆盖初始加载、空/缺失文档、保存失败、抽取失败、dirty 编辑等相关状态；键盘、焦点、ARIA、对比度与 reduced-motion 不得退化。

## 读写边界

可读：仅本前端 worktree 中与 P16、其真实依赖和测试相关的源码、`messages/*.json`、上述两份规格及现有测试。

可写仅限：

- `src/app/(dashboard)/doc-collections/[documentId]/page.tsx`；
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-reader-panes.tsx`；
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-reader-workspace.tsx`；
- `src/app/(dashboard)/doc-collections/[documentId]/_components/document-header-controls.tsx`；
- 该页面所需的直接组件/页面测试；
- 必要的六语 `messages/*.json`（同构且无新增硬编码）；
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9a-document-reader-implementation.md`；
- 本 prompt 文件本身仅在需要纠正明确事实时。

禁止：修改共享 `PaneRailChrome`/`ConfirmDialog`/全局 CSS、路由/API 合约、后端、Docker、配置、其他 T9 批次、`main`；不得提交、推送、合并、rebase、部署、启动/停止服务、占用端口、调用外部网络或委派 subagent。

## 自主实施和自检

- 直接阅读并实现；不要停在问题、选项或设计稿等待答复。
- 只在上述写入边界内做必要文件级设计；遇到必须越界的真正阻塞，停止并在报告中给出源码证据，不能以调用点 workaround 伪造完成。
- 为新增/改变的用户可见行为补充或扩展精准测试。可运行与本批相关的 Vitest、`npm run typecheck`、`git diff --check`；不得运行 Docker、部署、服务或端口操作。
- 对新增 i18n key 作六语同构检查；扫描本批写域的 `TODO|TBD|PLACEHOLDER|待补|同上|略|后续再说`，不得留下未解决占位。
- 报告必须列：逐条完成映射、实际源码证据、状态/无障碍细节、测试命令与结果、任何阻塞或风险、写入文件清单。

## 停止边界

完成并自检 T9-A 后立即停止。不要开始 T9-B 或任何其它任务；最终终端摘要只说明完成状态、改动文件、测试结果、阻塞项（若有）。
