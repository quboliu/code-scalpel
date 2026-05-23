# Codex Spark Round 4 实施指令

你是 codex spark，在 worktree `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/space-module-redesign` 内实施 Round 4 修复。

【**必读**】实施依据：`docs/change/202605221327-space-module-redesign/_live-preview-round4-proposal-v2.md`
其中第 3 节是完整代码骨架。**严格按 v2 第 3 节的代码骨架实施**，不准擅自改方案。
背景文件可读但不要重复评审：v1 提案 / agy 评审 / codex 评审都在同目录下 `_live-preview-round4-*` 系列文件。

## 任务清单（按顺序）

### 1. 新增文件 `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`
照 v2 第 3.1 节代码骨架原样落地。注意：
- 文件顶部 `'use client'`
- import 自 `'@udecode/plate-core/react'`：`PlateElement, PlateLeaf, withProps`
- import GraphRenderer / GraphEngine 自 `'@/components/graph-renderer'`
- `GRAPH_ENGINES` + `getCodeBlockSource` + `CodeBlockElement` 三段直接复制
- 最后 `export const MARKDOWN_COMPONENTS = { ... }` 一个对象，元素键 + mark 键齐全（按 v2 列表）

### 2. 修改 `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
- 删掉 `renderCodeElement` 整段函数（约 28 行）
- 删掉 GraphRenderer 相关 import 和 GRAPH_ENGINES 常量（已搬到 markdown-components.tsx）
- 在 import 区加：`import { MARKDOWN_COMPONENTS } from '../../_lib/markdown-components'`
- `usePlateEditor` 调用补 `components: MARKDOWN_COMPONENTS`
- `<Plate ...>` 上不再传 `renderElement={renderCodeElement}`
- 其它（`key={path}`, things-markdown wrapper class 等）保持不变

### 3. 修改 `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts`
基本不动。除非你发现 `GRAPH_ENGINES` 或 `getCodeBlockSource` 之前是在 markdown.ts 里 export 给别处用 —— 此时按需 re-export，否则不要动。

### 4. 新增测试 `web/app/src/__tests__/space/markdown-live-render.test.tsx`
- 用 vitest + @testing-library/react
- import MarkdownEditor 从对应路径
- 渲染 `mode='live'`，content/draft 用一份典型 markdown：

```
# 标题一

**粗体** 和 `内联代码` 和 ~~删除线~~

| a | b |
|---|---|
| 1 | 2 |

> 引用块

- 列表项
```

- 断言 container.querySelector('h1') 非空
- 断言 container.querySelector('strong') 非空
- 断言 container.querySelector('code') 非空
- 断言 container.querySelector('del') 非空
- 断言 container.querySelector('table') 非空
- 断言 container.querySelector('blockquote') 非空
- 断言 container.querySelector('li') 非空
- 如果 jsdom + Plate 渲染有 SSR/异步问题，使用 await waitFor / findBy* 形式重试

### 5. 验证
跑三件事，把输出贴在最终汇报里：
- a) `cd web/app && npx tsc --noEmit`
- b) `cd web/app && npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts`
- c) `cd web/app && npm test -- --run src/__tests__/space/markdown-live-render.test.tsx`

其中 c 必须**全部断言通过**才算成功；如果断言失败，分析原因，**修改 components map 直到通过**（不可改测试断言去迁就实现）。
**禁止**：跳测试，禁止 `.skip`，禁止减少断言项，禁止 `expect.poll`。

### 6. 不要 docker build / 不要起容器
我会自己重启容器做症状级视觉验证。

### 7. 不要 git commit
我会人工审核后再 commit。

### 8. 汇报格式

最终回复必须包含三个 markdown 章节：

```markdown
## 改动文件清单
- 路径：增加/删除行数

## 验证结果
- tsc：exit code + stdout 摘要
- markdown-roundtrip：exit code + 用例统计
- markdown-live-render：exit code + 断言统计

## 风险或异常
实施时遇到的任何意外（依赖、类型、Plate API 差异等）
```

开始干。完成后正常退出，无需 stdin 输入。
