# T7-C · K3 自主实施：Generation Run Detail

模型／任务：你是 Kimi K3。在当前独立 lane `feat/202607192147-kimi-uiux-lane-c-t7c-run-detail` 完成实施计划 T7-C（P11 #1、#3—#7；P11 #2 的取消确认已由 T1-C 完成，必须保留而非重做），然后停止。你主导实现；不得调用 subagent，也不得开始下一批。

## 已冻结的事实、目标与不可改变的契约

- 正式集成基线 `daf9460`；`main` 不可更改。
- 目标唯一页面为 `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`。当前关联产物查询固定 `api.artifacts.list(projectId, { page: 1, page_size: 20 })`，再按 `generation_run_id === run.id` 过滤；API `src/lib/api/domains/artifacts.ts:5—13` 只接受 `page/page_size`，响应有 `artifacts/total/page/page_size`，没有 run 过滤参数。这是数据完整性缺陷，不能用提高一次 `page_size` 假装修复。
- `runQuery` 的 3 秒轮询只在 `pending/planning/running/validating`；该状态机、query key、API 调用、缓存失效、取消确认与 retry 的无确认语义必须保持。终态不得继续轮询。
- T7-A 已建立 `src/components/hf/CodeBlock.tsx` 与 token，T7-B 正在消费。它当前只能渲染纯 string；P11 #4 同时明确要求 request_config 使用 canonical CodeBlock 与仓库现有 `prism-react-renderer` 的 JSON 高亮。因此仅在确有必要时，你可对 CodeBlock 做**最小、向后兼容**的可选 render slot/children 扩展，并同步其现有测试；不许重建、换色或破坏 `content/language/maxHeight/ariaLabel`、`role=region/tabIndex=0` 契约，也不许在 Run 页复制另一套暗色 `<pre>`。
- `ConfirmDialog` 已在 Run 页保护 cancel；不要改它的文案、时序、mutation 或测试语义。
- `RunSummaryBanner` 与 `WorkflowStepTimeline` 在 `codesets/[id]/_components.tsx`，同族 P08/T7-B 亦消费该文件。仅准改它们直接所需的 props／类型／import 段，不能顺手改其它共享组件。
- `docs/backend-requests.md` 现没有 B3；本批须以华文补登记：`GET /projects/{id}/artifacts` 增 `generation_run_id` server filter，说明当前前端 v1 翻页拉全只是过渡、分页/total 语义及后端落地后的切换方式。

## T7-C 必须完成的单一方案

1. **全部关联产物，而非首页假象**：用页面内纯前端 helper 先请求第 1 页（保持 `page_size: 20`），以真实 `total` 算页数，并行拉完其余必要页面，按稳定 artifact id 去重后再用 `generation_run_id === run.id` 客户端过滤。任一页请求失败必须诚实落为该区错误／可重试，不能把不完整数据渲染为“暂无产物”。在产物卡中显示清晰、locale 化的数据完整性口径（全量项目产物已扫描数／关联数或等价事实）；不改 API client、不虚构 run filter。
2. **信息顺序与元数据**：在桌面和移动 DOM 顺序中，把关联产物卡排在工作流时间线之前；三张 meta 卡收敛为语义 `dl/dt/dd`。source job id/fingerprint 以 monospace 单行截断，保留可访问完整值；fingerprint 可点击复制，必须有成功/失败可见反馈与安全 fallback（clipboard 不可用时不得静默假成功）。
3. **请求配置**：`request_config` 走 canonical CodeBlock，`ariaLabel` 使用 locale；JSON 经 `prism-react-renderer` 高亮，长内容保持可键盘滚动、不会横向撑破移动布局。若扩展 CodeBlock，请只加上述兼容 render 能力并测试旧／新 consumer。
4. **轮询与读屏**：active status 时，`RunSummaryBanner` 内有低干扰的可见“刷新中”微指示和节制的 `aria-live` 文案；`WorkflowStepTimeline` 的状态更新区域也有 `aria-live="polite"`。终态不显示刷新指示；不得更改 3 秒 interval／终态停轮询规则。
5. **终态行动闭环**：success 有已存在的最新产物入口；failed/cancelled 等可 retry 终态提供明确 retry + 返回 codeset 的下一步；无关联产物时不能虚构日志／再生成 API。行动必须符合现有 `canRetryRun/canCancelRun`。
6. **disabled 理由可见且可达**：retry/cancel 不可用时，按钮邻近显示按 locale 的具体状态原因，按钮以 `aria-describedby` 关联；可用时不保留无关说明。禁用不等于隐藏。
7. **i18n 与后端请求**：若现有 `studio`／`common` key 不足，向 `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json` 的同一 `studio` namespace 加相同 key，六语 key-set 必须完全一致、无硬编码用户可见文案。`docs/backend-requests.md` 新 B3 使用华文。

## 先读后写：精确读取范围

完整阅读，且只在下列文件／直接契约内取证：

1. `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`
2. `src/app/(dashboard)/codesets/[id]/_components.tsx`（RunSummaryBanner、WorkflowStepTimeline、ArtifactListCard、canRetryRun/canCancelRun 及直接类型）
3. `src/components/hf/CodeBlock.tsx` 与 `src/__tests__/hf/code-block.test.tsx`
4. `src/__tests__/studio/run-cancel-confirmation.test.tsx` 与相邻 T7-B Artifact Detail 测试（仅测试模式参考）
5. `src/lib/api/domains/artifacts.ts`、相关 `Artifact/GenerationRun` 类型、`src/lib/api/domains/projects.ts` 的 `listAllProjectPages` 模式
6. `src/components/studio/MarkdownView.tsx` 中现有 prism-react-renderer 采用方式、`package.json`
7. 计划 T7-C 行、评审文档 P11 章节、`docs/backend-requests.md`、六份 messages 的 `studio` 既有 key。

## 可写白名单（严格）

仅可修改／新建：

1. `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`
2. `src/app/(dashboard)/codesets/[id]/_components.tsx`（仅 RunSummaryBanner／WorkflowStepTimeline 和直接必要的类型/import）
3. 如实现 Prism 的唯一根治需要：`src/components/hf/CodeBlock.tsx` 和 `src/__tests__/hf/code-block.test.tsx`（只限兼容 render slot；不可改其设计 token 或既有 props 语义）
4. `src/__tests__/studio/run-detail-page.test.tsx`（可新建）；必要时 `src/__tests__/studio/run-cancel-confirmation.test.tsx`（仅适配本批真实回归）
5. `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`（仅 `studio` 下本批新 key，六语同步）
6. `docs/backend-requests.md`（仅新增 B3 小节）
7. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7c-run-detail-page.md`（新建报告）

本 prompt 文件不可修改。禁止改 API client、路由、其它页面、其它共享件、配置、依赖／锁文件、任务计划、commands.md 与未列文件。

## 禁止的外部／Git 操作

- 不执行 `git add`、`git commit`、`git push`、rebase、merge、reset、checkout。
- 不启动／停止／访问服务、端口、Docker、浏览器或 `:3000`；不做网络请求、部署或镜像操作。
- 不使用 subagent，不读取凭证、用户目录或项目外文件。

## 验收与自检

创建可维护的页面级 Vitest，不能只断言 class 字符串。至少覆盖：

- `total > 20` 时调用后续页、首页没有匹配但后页有匹配时仍显示完整关联产物；页失败不会伪装空态；
- cancel 仍须确认、retry 仍直接执行；
- active run 出现刷新状态与 `aria-live`，terminal run 不出现；
- CodeBlock JSON region 语义、高亮 token（如可验证）与旧 `CodeBlock` 未退化；
- fingerprint/job id 可复制的成功及失败路径；
- 产物在 Workflow 前的 DOM 顺序、meta 为定义列表；
- disabled action 的可见理由和 `aria-describedby`；success／failed／cancelled 的下一步入口。

完成后运行：

```bash
git diff --check
npx vitest run src/__tests__/studio/run-detail-page.test.tsx src/__tests__/studio/run-cancel-confirmation.test.tsx src/__tests__/hf/code-block.test.tsx
npm run typecheck
npx eslint 'src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx' 'src/app/(dashboard)/codesets/[id]/_components.tsx' 'src/components/hf/CodeBlock.tsx' 'src/__tests__/studio/run-detail-page.test.tsx'
node -e "/* 只读核对六份 messages 的 studio key-set 与本批新增 key 非空 */"
git status --short
```

实际执行能校验 messages key-set 的命令，不要只打印这个示意注释。若命令失败，先根治本批原因；若确认无关，保留失败证据并如实写报告。不要运行全量 build／gate，Codex 会终审。

报告用华文（新加坡中文）写明：逐项 P11 对应、分页完整性算法及 B3、Prism/CodeBlock 的兼容证据、i18n key-set 计数、每项真实测试与命令结果、写域／完整 git status、禁令遵守、任何失败与偏差。不能编造 session id、浏览器验证或运行时性能数字。最后在终端简述改动、测试、写域和风险，然后停止等待 Codex 审计。
