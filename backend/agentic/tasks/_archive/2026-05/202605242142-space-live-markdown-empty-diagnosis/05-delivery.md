# Space Live Markdown 空白诊断交付

## 文档信息

- Task ID: 202605242142-space-live-markdown-empty-diagnosis
- 日期: 2026-05-24
- 类型: 纯诊断与代码审阅，不改业务代码

## 任务目标

诊断 Space 中 `profile-card.md` 默认 Live 模式只显示 PlateContent placeholder `开始编写...`，但切到双栏后 Monaco 能显示真实 Markdown 内容的根因。重点复查 React Query v5 `isLoading` 语义、Plate v48 / Slate React 初始化行为、Markdown 解析、默认模式与潜在边界问题。

## 结论

最可能根因是 Live 编辑器把 Markdown 内容当作一次性初始化值处理：`MarkdownLiveBody` 只用 `key={path}` remount，内部 `useMemo([])` 只解析首次 `initialMarkdown`，而 `usePlateEditor` 默认依赖只有 `options.id` 和 `options.enabled`，不会因为 `value` 改变而重建 editor。React Query v5 的 `isLoading` 只代表 `status=pending && fetchStatus=fetching`，有缓存数据或背景 refetch 时会是 `isLoading=false`、`isFetching=true`。因此同一路径如果首次 render/mount 时拿到的是空内容或旧空缓存，后续真实内容进入 `contentData` 和 `draft` 后，split 模式会显示真实 draft，但 Live Plate 仍停在首次空 Slate value。

这解释了前 3 轮为什么失败：

- 只加 `key={path}`：同一路径内容从空变真不会 remount。
- 只看 `isLoading`：React Query v5 背景 refetch / cached success 不属于 `isLoading`。
- 改成 `draft || content`：只能修“同一次 mount 时 content 已经非空”的情况，不能修“首次 mount 空，随后同 path 更新”的情况。

## 关键证据

- `use-space-file.ts` 使用 `contentQuery.isLoading` 暴露加载态，未暴露 `isFetching`、`fetchStatus` 或“内容是否已可用于 Live 初始化”的判定。
- `SpaceShell.tsx` 默认 `markdownMode='live'`，未发现先 split 后 live 的过渡。
- `MarkdownEditor.tsx` live 分支以 `draft || content` 计算一次 `initialMarkdown`，但只用 `key={path}` 挂载 `MarkdownLiveBody`。
- `MarkdownLiveBody` 的 `useMemo([])` mount-only，`usePlateEditor` 也不会因 `value` 改变重建 editor。
- Plate v48 源码显示 `usePlateEditor` 的 memo deps 是 `[options.id, options.enabled, ...deps]`，不包含 `value`。
- Slate React 源码显示 `Slate` 只在首次 mount 的 `useState` 初始化里把 `initialValue` 赋给 `editor.children`。
- `parseMarkdownToValue` 对非空 Markdown 有 fallback paragraph；本地对 frontmatter/image 样例测试未发现“非空输入解析为空数组”的证据。

## 建议的最小修复路径

1. 不再把 React Query 的 `isLoading` 当作 Live 可初始化的唯一门槛；至少把 `contentQuery.fetchStatus` / `isFetching` / `dataUpdatedAt` / revision id 暴露出来，明确区分“首次无数据加载中”和“有旧数据背景刷新中”。
2. 给 Live editor 一个与内容版本绑定的 remount key，例如 `path + revisionId` 或 `path + contentData.revision.id`；如果没有 revision，可临时使用 `contentData.content` 的 hash。不要只用 `path`。
3. 更稳的结构是把 `draft` 初始化从 `useEffect` 改成随 `selectedPath` / `contentData` 同步的可判定状态，例如 `{path, value, hydrated}`，Live 只在当前 path 的 draft hydrated 后 mount。
4. 增加一个回归测试：同一 `path` 下先渲染 live 空内容，再 rerender 为真实 `content/draft`，断言 Live 不应继续显示 placeholder。这个测试会暴露当前实现。

## 验证结果

- 已运行 Space Markdown 现有 Vitest：`markdown-live-render.test.tsx` 与 `markdown-roundtrip.test.ts` 共 10 个测试通过。
- 已用本地依赖源码确认 React Query v5、Plate v48、Slate React 0.124 的初始化语义。
- 本机 `localhost:3000` 与 `192.168.67.3:3000` 未运行，无法做浏览器症状级复现。

## 闭环结论

本次是诊断闭环，不改业务代码。结论可指导下一轮最小修复：修复点应放在“Live 初始化版本门槛 / remount key / draft hydration 状态”，而不是继续围绕 `draft || content` 或 `isLoading` 做局部补丁。
