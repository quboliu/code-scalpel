# 05 交付总结与闭环 — DiagramCard lazy render

## 文档信息

- Task ID: 202605190321-diagram-card-lazy-render
- 任务级别: S 级
- 日期: 2026-05-19
- 委派方式: opencode + opencode/deepseek-v4-flash-free（实施）+ 人工裁决（review）

## 委派流程实录

| 步骤 | 实施方 | 结果 |
| --- | --- | --- |
| 1. 写 01-requirements 给清楚边界 | 人工 | ✅ |
| 2. opencode run 跑改动 | opencode + deepseek-v4-flash-free | ⚠️ 主体改对，但有 1 处 Rules of Hooks 违规 |
| 3. gemini headless review | gemini-3-pro-preview | ❌ 失败：网络连不上 cloudcode-pa.googleapis.com（TLS 握手 ECONNRESET）+ trust 模式问题 |
| 4. 人工 review（兜底） | 主 Claude | ✅ 发现 `useEffect` 在 `if (compact) return` 之后，违反 Rules of Hooks |
| 5. 人工 Edit 修复 | 主 Claude | ✅ 把 useEffect 块挪到 useRef/useState 旁，所有 hook 都在 early return 之前 |
| 6. TS check + docker build 验证 | 主 Claude | ✅ TS pass + Next.js 编译产物含 lazy hash |

## 变更说明

### 改了什么

`DiagramCard.tsx` grid 模式 thumbnail 区，原来 143 张卡片一次列表全部触发 GraphRenderer 实时渲染，
现在改为 **IntersectionObserver 视窗内才渲染、首次进入视窗后永久保留（一次性懒）**。

具体：

- import 加 `{ useRef, useState, useEffect }`
- 在组件顶部（compact early return 之前）加：
  - `const buttonRef = useRef<HTMLButtonElement>(null)`
  - `const [hasBeenSeen, setHasBeenSeen] = useState(false)`
  - `useEffect(() => { observer = new IntersectionObserver(...); observer.observe(el); return () => observer.disconnect() }, [])`
- 提取 `placeholder` JSX 变量复用（既给 hasBeenSeen=false 时用，也给"不可渲染分支"用）
- button 元素挂 `ref={buttonRef}`
- canRender 分支改为三态：`hasBeenSeen ? <GraphRenderer> : placeholder`

### 不动的部分

- 紧凑行模式（compact）整块不动
- thumbnail URL 分支即时显示
- excalidraw / drawio 占位 tint 不变
- RENDERABLE_ENGINES 集合不变

### 为什么这么改

前置任务 [202605190252-draw-hash-thumbnail-drawer-fixes B](../202605190252-draw-hash-thumbnail-drawer-fixes/) 给列表
卡片加了 GraphRenderer 实时渲染，但**全部卡片同时渲**。143 卡 = 60 张客户端 WASM + 81 个 server HTTP 一次性触发，
首次打开列表卡顿 1-3 秒。本任务给视窗外的卡片显示 placeholder，只在卡片真正滚进视窗时才触发 GraphRenderer。

### 关于 opencode 输出的 hooks 违规

opencode 原始输出把 `useEffect` 写在 `if (compact) return` **之后**，造成同一组件不同 props 时 hook 调用数量不一致
（compact=true 路径 2 个 hooks，compact=false 路径 3 个 hooks）。React Rules of Hooks 明确禁止这种用法。

TypeScript 检查不会发现这类问题（类型层面合法），eslint-plugin-react-hooks 会 fail（但项目的 eslint 配置出问题没跑起来），
运行时 React 会报 `Rendered more hooks than during the previous render`。

修法：把 useEffect 块整体挪到 useRef/useState 旁边（line 56），所有 hooks 都在 early return 之前。
注释也加了一句解释"必须放 early return 之前"，防止未来重构再次踩坑。

## 回滚

单 commit。`git revert <commit>` 一次回滚。回滚后回到 143 卡同时渲染的状态（功能仍可用，只是首次打开慢）。

## 已知限制

- 用 `threshold: 0`（一像素进视窗就触发）——保守选择；如果想更激进可以加 `rootMargin: '100px'` 提前 100px 渲染。但已经从"全部立即"降到"视窗内"，先不调
- placeholder 显示期间没有 loading spinner，看起来像"未加载过"。视觉上 OK，但用户慢速滚动时可能看到一瞬间空白后被 GraphRenderer 替换。可以加 fade-in 过渡但不是必需

## 闭环验收

- ✅ React Hooks rule 合规（所有 hook 在 early return 之前）
- ✅ TS pass
- ✅ frontend image build 成功
- ⏭️ 浏览器手测：用户打开 /diagram-sets 看列表，确认：滚动到才渲染、首次打开瞬时显示 placeholder 后视窗内的卡片陆续填充图

## 委派流程的复盘

| 观察 | 结论 |
| --- | --- |
| opencode 能力够（主体逻辑对、placeholder 复用对、IntersectionObserver 用法对） | 但**漏了 React Rules of Hooks**——这是 React 入门级 / lint 工具自动捕获的错 |
| 给小模型的 prompt 已经够详尽（精确文件 + 边界 + 期望改动） | 但没提"hook 不能在 early return 之后" |
| 教训：下次给同等模型的 prompt 加一行 "Hooks 必须全部在第一个 return 之前调用" | 模型对常识性 React rule 的覆盖未必稳定 |
| gemini reviewer 网络问题 | 不是工具能力问题，是基础设施。下次试 gemini 前先确认网络/认证 |
| 人工兜底有效 | 但本次"人工 review + 人工修"占了流程一半工作量，"委派"的杠杆收益并不像理论上那样高 |

## 提交建议

单 commit：

```text
perf(diagram-sets): DiagramCard grid 模式视窗懒渲染

task: 202605190321-diagram-card-lazy-render
```
