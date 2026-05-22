# 评审反馈记录

## 文档信息

- Task ID: 202605221317-profile-card-outline
- 日期: 2026-05-22

## 设计评审

### agy 结论

`agy` 对 `01-requirements.md`、`02-current-state.md`、`03-design.md` 做设计评审，结论为“有条件通过”。

### 主要意见

- 大纲解析和正文 heading id 生成若各自独立处理重复标题，可能出现 id 不一致。
- 不能依赖普通 `href="#id"`，因为 Profile Card 正文在局部滚动容器内，默认锚点可能滚动窗口而不是正文容器。
- markdown heading 解析必须跳过 fenced code block，并清洗常见行内 markdown 修饰，避免大纲 slug 与正文 slug 不一致。
- 无标题时不应显示空白大纲栏。
- 建议增加 active heading 高亮。

### 当前代理判断

- 合理并采纳：重复标题 id 去重一致性、局部容器编程式滚动、代码块跳过、markdown 修饰清洗、无标题隐藏大纲。
- 合理并采纳为低风险增强：active heading 高亮。
- 需要谨慎实现：`MarkdownView` 内部计数器必须是渲染局部状态，不使用模块级全局变量。

## 代码评审

### agy 结论

`agy` 第二轮代码评审结论为“通过，建议在下一次迭代中并入细节优化方案”。

### agy 主要意见与处理

- 合理并采纳：图片 alt 文本在大纲解析和 `MarkdownView` children 提取间可能不一致，已补 `img.alt` 提取和测试。
- 合理并采纳：滚动到底部时 active heading 可能无法切到最后一项，已补底部兜底。
- 合理并采纳：resize 后 active heading 需要重新计算，已补 `resize` 监听。
- 合理并采纳：移动端点击大纲后应自动收起，已补。
- 合理并调整采纳：渲染期重置 ref 容易被认为是 React 反模式，已改为每次 `MarkdownView` render 内创建局部计数对象，不使用 ref。
- 部分采纳：HTML 注释和列表内标题已做低成本兼容。
- 未照原样采纳：`agy` 建议直接使用 Unicode property regex 字面量，但此前 Next 构建已证明当前 TS 编译链不接受该字面量；改为 `new RegExp('[\\\\p{P}\\\\p{S}]', 'u')`。

### subagent 结论

用户要求当前代理自己的 subagent 也评审一轮。subagent `Kuhn` 给出 2 个 Medium、2 个 Low：

- Medium：大纲 id 与正文 id 在 wikilink、图片 heading 等复杂格式下可能不一致。
- Medium：ProfileCardReader 在响应式 flex 布局中可能因为缺少明确高度和 `min-h-0` 导致正文被裁剪。
- Low：Setext heading 不进入大纲。
- Low：测试缺少 DOM 层一致性和交互覆盖。

### subagent 意见处理

- 合理并采纳：wikilink 和图片 heading 一致性已补，且新增 `MarkdownView headingAnchors` DOM 测试校验 `extractMarkdownHeadings()` 与实际 heading id 一致。
- 合理并采纳：阅读器外层改为明确高度 `h-[min(620px,calc(100vh-220px))]`，正文滚动子项补 `min-h-0`。
- 合理但暂不扩大范围：Setext heading 不是 Profile Card 生成器的目标格式，本任务保持 ATX heading 解析；如后续发现生成器输出 Setext，再单独补。
- 合理并部分采纳：已新增 DOM 一致性测试；大纲点击和 active 高亮仍通过浏览器症状级验证覆盖。
