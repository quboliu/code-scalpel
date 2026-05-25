# 交付总结与闭环

## 文档信息

- Task ID: 202605250029-fix-space-outline-jump-and-active
- 日期: 2026-05-25
- 任务级别: A

## 变更说明

### 改了什么

让 Space 模块右侧大纲在 Live / Read / Split 三模式下都能：
- 点击大纲条目 → 编辑区平滑滚动到对应标题
- 用户滚动编辑区 → 大纲对应条目实时高亮

### 为什么这么改

代码层定位 + puppeteer 一手证据揭示这是一个多层失效的 bug：

| 编号 | 失效点 | 后果 |
| --- | --- | --- |
| A | `SpaceShell.tsx:371` `onJump={() => undefined}` | 点击 noop |
| B | Live 模式 Plate H1-H6 用 `withProps(PlateElement, { as: 'hN' })`，PlateElement 内部 `useNodeAttributes` 只透传 Slate data-* 属性，丢弃 props 上的 `id` | DOM 没 anchor id |
| C | Read 模式 MarkdownView 未传 `headingIdPrefix` | id 缺 prefix，与 outline 算的不匹配 |
| D | Split 模式 MarkdownView 既没 `headingAnchors` 也没 prefix | 无 anchor 可跳 |
| E | SpaceShell 没有 scroll listener / `activeHeadingId` 状态 | 无滚动联动 |
| F | SpaceShell 无法拿到 MarkdownEditor 内 overflow 容器引用 | scrollTo 没目标 |

单修任何一个仍然残废，必须一次性解决全部。

### 改动的文件

| 文件 | 改动 |
| --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx` | +80 -3：持有 `markdownEditorRef` 与 `activeHeadingId`，注册 scroll listener (rAF 节流)，`handleOutlineJump` 实现 scrollTo，给 SpaceOutline 传 `activeHeadingId + onJump` |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx` | +47 -15：`forwardRef + useImperativeHandle` 暴露 scrollContainer；Read 模式 MarkdownView 加 `headingIdPrefix`；Split 模式 MarkdownView 加 `headingAnchors + headingIdPrefix + ref` |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx` | +23 -3：`forwardRef` 透传 ref，新增 `headingIdPrefix` prop |
| `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx` | +71 -8：导出 `SPACE_HEADING_PREFIX='space-h-'`；H1-H6 改为自定义 component，按 `editor.children` 顺序用 `createHeadingId` 算 idMap；用 `useLayoutEffect` 把 id 写到底层 DOM 节点（绕开 PlateElement 不透传任意 DOM props 的限制） |

无配置 / 接口 / 数据结构变更。无回滚预案需要——回滚仅需 `git revert` 即可，
不涉及 schema / daemon / 容器重启依赖。

### 协作说明

设计阶段（Claude） → 实施阶段（Codex 跑 v1） → 审核 + 修补阶段（Claude 修
Plate id 注入第二层 bug） → 症状级验证 → 闭环。

Codex 的 v1 实施按 03-design.md 完成了 5/6 层失效，但漏判了 PlateElement
不透传 id 的细节（设计文档原本指引"PlateElement 透传 id 到 DOM"，与 Plate
源码实际行为不符）。审核阶段 puppeteer dump 暴露了 Live 模式 H1-H6 仍
`hasIdAttr=false` 的硬证据，由 Claude 替换实现：

```tsx
useLayoutEffect(() => {
    if (innerRef.current && innerRef.current.id !== id) {
        innerRef.current.id = id
    }
})
```

`useLayoutEffect` 同步发生在 commit 之后 paint 之前，所以用户点击 outline
触发 getElementById 时 DOM 必带 id。

## 闭环验收

### 验收逐条结果

| 编号 | 验收项 | 是否满足 | 证据来源 |
| --- | --- | --- | --- |
| VC1 | Live 模式点击 outline → scrollTop 变化 | ✅ | 0→6444（after-fix-v2.json） |
| VC2 | Read 模式点击 outline → scrollTop 变化 | ✅ | 0→5310 |
| VC3 | Split 模式点击 outline → scrollTop 变化 | ✅ | 0→5312 |
| VC4 | 滚动正文 → outline 对应条目高亮 | ✅ | 中部 scrollTop=3235 active="4.1 核心包调用热点" |
| VC5 | build / test 通过 | ✅ | npm run build / test 全过；既有 tsc 错误与本次无关 |

### 已知遗留

- main 既有 tsc 错误（services-i18n.test.tsx）非本任务责任，未修。
- 重复标题 dedupe 依赖 outline 端与 Plate 端遍历顺序一致，本次实测样本无
  重复标题；若未来出现可扩展 prefix 为 `space-h-${path}-` 解决跨文件冲突。

### 上线建议 / 是否可发布

可发布。验证已在 `code-scalpel:fix-outline` 镜像上完成，跑在
192.168.67.3:3000。上线流程：

1. 合并 `fix/space-outline-jump-and-active` 到 main
2. `cd deployments && docker compose up -d --build frontend` 重建 latest
3. `docker rmi code-scalpel:fix-outline` 清理 fix 试错镜像
4. 删除 `fix/space-outline-jump-and-active` 分支与对应 worktree

### 后续待办

- 无强制后续。
- 可选：把 `extractMarkdownHeadings` + scroll listener + scroll-to-heading
  这套逻辑抽成 `useMarkdownOutlineSync(content, scrollContainerRef)` hook，
  供 Profile Card 和 Space 复用（当前 ProfileCard 在 `page.tsx` 内重复了
  同款逻辑）。暂不在本任务范围。
