# T7-B · K3 自主实施：Codeset Artifact Detail

模型／任务：你是 Kimi K3。在当前独立 lane `feat/202607192147-kimi-uiux-lane-c-t7b-artifact-detail` 完成实施计划 T7-B（P08 #1、#3—#8），然后停止。你主导实现；不要把任务拆给 subagent，也不要启动下一批。

## 已冻结的事实与本批目标

- 正式集成基线是 `3d6ca9c`，`main` 不可更改。
- `src/components/hf/CodeBlock.tsx` 与 `src/app/globals.css` 的 `--code-bg/--code-fg` 已由祖先提交 `40dfe10` 建立，并已有 `src/__tests__/hf/code-block.test.tsx`；它们不是本批写域，也不得重建、修改或复制。
- 本批唯一页面是 `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`。它当前并列发起 artifact、content、report、feedback、lineage 五个查询，却以一个总 loading gate 和局部错误处理遮蔽部分可用数据；下载动作也没有 pending 状态；两处手写 `<pre>` 尚未消费 canonical `CodeBlock`。
- 实施计划 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T7-B 是唯一任务依据：
  1. 五个查询拆为各自合理的加载／错误／内容区域，主 artifact 不可用时维持明确页面级错误；任何辅助查询失败不得不必要地遮蔽已获得的 artifact 或其它独立区块。
  2. artifact 与 report 下载按钮有准确 pending／disabled 语义，防重复触发，成功／失败既有提示与 API 契约不变。
  3. 两处代码／文本预览消费 `CodeBlock`，提供必填、按 locale 取值的 `ariaLabel`，保留内容、滚动、高度和现有设计语言。
  4. lineage 具备当前项的语言化 selected 语义与 `aria-current`；窄屏提供可用的版本选择入口，保留现有 URL／导航契约。
  5. 不可读的 UUID／长标识按保留必要前后缀的规则截断，并可键盘操作地展开／收回完整值；不能用仅 CSS 隐藏来丢失可访问内容。
  6. `FeedbackList` 获得 `highlightId` 能力，并只在有真实匹配项时施加可感知但不过度动画的高亮；调用方的既有行为不得退化。
  7. `StudioTopNav` 的 badges 在 `<sm` 可正常换行，`sm` 以上保持当前紧凑布局。
- 不得引入后端 API、不得改变现有 query key、缓存失效、路由、下载文件名、revision workflow 或确认语义。选择一个可维护的实现，不留 “A/B” 或 TODO。

## 先读后写：精确读取范围

先完整阅读以下文件和它们直接用到的类型／现有 i18n key；不要为找灵感扫其它页面：

1. `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`
2. `src/app/(dashboard)/codesets/[id]/_components.tsx`（重点 `FeedbackList`、`StudioTopNav`、相关 props／导入）
3. `src/components/hf/CodeBlock.tsx` 与 `src/__tests__/hf/code-block.test.tsx`（只读契约）
4. `src/__tests__/studio/artifact-revision-confirmation.test.tsx`、相邻 artifact 页面测试，以及本页使用的 API 类型／i18n keys。
5. 计划中的 T7-B 行。

若计划所要求的文案在现有六语 messages 中无可复用 key，不可擅自改 messages 或写硬编码用户文案；在报告如实说明并在不降低既有功能的前提下采用已有可用文案。

## 可写白名单（严格）

仅可修改或新建：

1. `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`
2. `src/app/(dashboard)/codesets/[id]/_components.tsx`，且仅限 `FeedbackList`、`StudioTopNav` 与它们直接所需的类型／import／本地 helper 段
3. `src/__tests__/studio/artifact-detail-page.test.tsx`（可新建）以及必要时 `src/__tests__/studio/artifact-revision-confirmation.test.tsx`（只为适配本批真实回归；不可借机重写无关测试）
4. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7b-artifact-detail-page.md`（新建报告）

本 prompt 文件不可修改。禁止改动 `CodeBlock.tsx`、`globals.css`、messages、API client、其它页面、共享 UI、配置、依赖、锁文件、任务计划、commands.md 与任何未列文件。

## 禁止的外部／Git 操作

- 不执行 `git add`、`git commit`、`git push`、rebase、merge、reset 或 checkout。
- 不启动／停止／访问服务、端口、Docker、浏览器或 `:3000`；不做网络请求、部署、镜像操作。
- 不使用 subagent，不读取凭证／用户目录／本项目以外内容。

## 验收与自检

先实施再为本批关键行为写可维护的页面级 Vitest（不能只断言 class 字符串）：至少覆盖辅助 query 单独失败仍保留独立内容、下载 pending 防重、CodeBlock 语义输入、lineage 当前项／窄屏入口、长 id 展开及 FeedbackList `highlightId` 的匹配与不匹配。保留既有 revision-confirmation 测试的行为。

完成后运行：

```bash
git diff --check
npx vitest run src/__tests__/studio/artifact-detail-page.test.tsx src/__tests__/studio/artifact-revision-confirmation.test.tsx src/__tests__/hf/code-block.test.tsx
npm run typecheck
npx eslint 'src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx' 'src/app/(dashboard)/codesets/[id]/_components.tsx' 'src/__tests__/studio/artifact-detail-page.test.tsx'
git status --short
```

如某命令因环境或路径失败，先根治本批原因；若确认与本批无关，保留失败证据并如实写报告，不能伪称通过。不要运行全量 build／gate，Codex 会在终审执行。

报告须用华文（新加坡中文），包含：实际修改文件与逐项 P08 对应关系、每项源码证据、测试覆盖／命令结果、可访问性与窄屏处理、明确说明未改消息／API／路由／CodeBlock foundation、完整 `git status`、任何失败或边界偏差（零偏差才可写无）。不得编造运行时测量、session id 或浏览器验证。

最后在终端给简洁摘要：改动、测试结果、写域是否严格、尚存风险。停止等待 Codex 审计。
