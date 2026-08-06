# 03 方案设计

## 文档信息

- Task ID: 202606040225-composer-diagram-preview-bugfix
- 需求标题: 修复 Composer `@` 浏览图集时预览破图
- 日期: 2026-06-04
- 负责人: Codex

## 1. 设计目标

- 按 `$diagnose` 建立真实页面复现环。
- 用证据区分 thumbnail URL 问题、数据字段问题、组件渲染问题。
- 做最小修复，优先保证不显示破图，并尽可能保留可用缩略图。

## 2. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 直接移除 Diagram set 的 `<img>`，只显示源码 | 立即避免破图 | 有源码时仍缺少图形预览 | 否 |
| B | 复用/抽取 thumbnail URL 解析逻辑，修正 src | 保留可用缩略图 | 复现中 API base thumbnail 也 404，不能解决本症状 | 否 |
| C | `<img>` 加 `onError` fallback，失败后隐藏图片显示源码 | 稳健，不阻塞源码预览 | 仍会先发 404 请求并产生 console error | 否 |
| D | 增加图引擎实时渲染预览 | 体验最好 | 范围大，需处理多引擎 | 否 |
| E | Diagram set 在 BrowseModal 内优先用已内联 source + GraphRenderer 静态渲染；不可渲染时才保留图片/源码兜底 | 不请求缺失 thumbnail，保留图形预览和源码 | 只覆盖 GraphRenderer 已支持的引擎 | 是 |

## 3. 最终方案草案

先建立真实页面复现脚本：

- 打开 Cody。
- 输入 `@` 并点击 Browse all。
- 切到 Diagram set。
- 选择截图中的“未命名图”或第一个带 thumbnail 的 diagram set。
- 采集右侧 preview 的 img `src/currentSrc/naturalWidth/complete`、network response status、console error 和截图。

实际修复方案：

- `BrowseModal.Preview` 对 `diagram_set` 且 `engine ∈ {mermaid, graphviz, d2, plantuml}` 且存在源码时，优先渲染 `GraphRenderer interactionMode="static"`。
- 继续显示源码 `<pre>`，保证 GraphRenderer 渲染失败时用户仍能看到可读内容。
- 只有不可即时渲染的非图集/资源才继续使用 thumbnail `<img>`。
- 补组件测试，确保带 stale thumbnail 但有 mermaid source 的 diagram set 不渲染 `<img>`，而渲染 GraphRenderer。

## 4. 实施切片

| 切片 | 内容 | 验证 |
| --- | --- | --- |
| S-1 | 任务文档与复现脚本 | 脚本能输出破图证据 |
| S-2 | 定位 thumbnail 形状与网络状态 | 记录 img src/status/naturalWidth |
| S-3 | 最小修复与测试 | BrowseModal 组件测试通过 |
| S-4 | 部署与真实页面回归 | 修复后截图无破图，console error 0 |

## 5. 验证方案

- 前端单测覆盖 stale thumbnail + diagram source 时优先 GraphRenderer 的逻辑。
- `npm run build`。
- Docker 重建并重启 frontend，必要时 server。
- 真实页面脚本截图与 DOM 验证。

## 6. 诊断假设

1. 如果 `thumbnail` 是相对 path 且只因打到前端 3000 才 404，那么 API base URL 会返回 2xx。实测 API base 仍 404，假设不成立。
2. 如果 thumbnail 对应对象缺失或后端 proxy 404，那么 `<img>` 会 `naturalWidth=0` 并产生 console 404。修复应避免在可源码渲染的 diagram set 上请求 thumbnail。实测成立。
3. 如果 GraphRenderer 可渲染该 mermaid source，那么修复后 overlay 内不会有 `img`，会出现图形预览和源码 `<pre>`，console error 为 0。

## 7. 设计结论

先复现，不直接改。复现证据将决定采用 B、C 或 B+C。
