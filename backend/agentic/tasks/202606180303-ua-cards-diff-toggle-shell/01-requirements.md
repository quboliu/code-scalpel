# 01 需求分析

## 背景

Cards 视图继续对标 Understand Anything。UA Header 中有 `DiffToggle`：只有加载到 diff overlay 数据时才可点击，开启后显示 changed / affected 计数；没有 diff 数据时按钮禁用并给出 no data 提示。

当前 Cards Header 也显示“差异”按钮，但它实际调用 `clearSelection`。这会造成两个问题：一是用户以为能进入差异模式，实际只是清掉选中；二是后续接入真实 diff overlay 时入口语义已经被污染。

## 目标

- 移除“差异按钮 = 清除选中”的错误行为。
- 新增 Cards DiffToggle 组件，语义对齐 UA：有 diff 数据时切换 diff mode，无 diff 数据时禁用。
- 当前没有 Cards diff 数据源，因此默认显示 no-data 禁用态。
- 为后续真实 diff overlay 接口预留清晰 props / 状态边界。
- 中英文文案完整。

## 非目标

- 本轮不实现后端 diff overlay API。
- 不从布局增量算法中伪造 changed / affected 节点。
- 不改变现有 selection、path、filter 行为。

## 用户故事

- 作为用户，我不希望点击“差异”后莫名其妙清掉当前选中。
- 作为后续开发者，我希望 DiffToggle 的入口边界已经符合 UA，后续只需接入 diff 数据源。

## 输入输出

- 输入：diff overlay 状态、用户点击 DiffToggle。
- 输出：禁用/启用状态、changed/affected 计数、diff mode 状态。

## 影响范围

- Cards Header。
- 新 DiffToggle component / hook。
- locale 和 CSS。

## 风险

- 当前没有数据源，若按钮仍可点击就是假功能。
- 如果把 no-data 状态隐藏，会让用户误以为 UA diff 功能不存在；应保留入口但明确不可用。

## 验收

- “差异”按钮不再清除选中。
- 当前无 diff 数据时按钮 disabled，并显示 no-data 标题。
- 未来有数据时可通过组件 props 启用，不需要再改 Header 行为边界。
- 真实浏览器无 console error，`view=map` 正常。
