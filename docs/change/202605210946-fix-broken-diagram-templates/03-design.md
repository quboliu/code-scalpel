# 方案设计

## 文档信息

- Task ID: 202605210946-fix-broken-diagram-templates
- 日期: 2026-05-21

## 一、修复策略

### d2 容器尺寸 / 容器自环（5 张）

候选方案对比：

- 方案 A：删掉容器对象上的 width/height（及自环边）——会丢失作者刻意设定的
  尺寸与连线意图。
- 方案 B：给图显式声明 `layout-engine: elk`——ELK 布局支持容器尺寸与容器
  自环，`d2-renderer`（d2 v0.7.0）已内置 ELK（longhorn 图本就用 elk）。

**选方案 B**：在文件头部加 `vars: { d2-config: { layout-engine: elk } }`。
保留作者全部原始结构，改动最小、最忠实。涉及：静态资源提供、动态资源提供、
总的逻辑流程、一个etcd封装的逻辑、nodeMergeJoin的状态图繁版。

### longhorn…最简版

该图 `vars.d2-config` 已声明 `layout-engine: elk`，仅需删除其中 TALA 专属、
ELK 不识别的 `tala-seeds: 2` 一行。

### node-edge

文件只有 `classes`（node / edge）定义、无实际图元。补一个最小演示——两个
`class: node` 的节点 + 一条 `class: edge` 的连线，使其既能渲染又恰好演示
所定义的类。

### graphviz 测试

把破损的 HTML-like label 修正为合法形式：

1. `label=<b>…</b>` → `label=<<b>…</b>>`（补外层尖括号定界）。
2. 节点定义内 label 文本里的字面 `->` / ` > ` 转义为 `-&gt;` / ` &gt; `
   （仅限节点定义行，连线行的 `->` 是 d2... graphviz 边运算符，不可动）。

### mermaid 实验

1. 第 11 行 `client -..-> |lb|--> ingress` → `client -.->|lb| ingress`
   （合法的带标签虚线边）。
2. label 内 `\n` → `<br>`（mermaid 换行写法）。

## 二、变更点清单

| 文件 | 变更 |
| --- | --- |
| `templates/d2/静态资源提供.d2` | 头部加 elk vars |
| `templates/d2/动态资源提供.d2` | 头部加 elk vars |
| `templates/d2/总的逻辑流程.d2` | 头部加 elk vars |
| `templates/d2/一个etcd封装的逻辑(…).d2` | 头部加 elk vars |
| `templates/d2/nodeMergeJoin的状态图繁版.d2` | 头部加 elk vars |
| `templates/d2/longhorn在控制和数据平面的分布图最简版.d2` | 删 `tala-seeds: 2` |
| `templates/d2/node-edge.d2` | 追加 2 节点 + 1 连线演示内容 |
| `templates/graphviz/测试.dot` | 修 HTML label 尖括号 + 转义字面 `>` |
| `templates/mermaid/实验.mmd` | 修第 11 行边语法 + `\n`→`<br>` |
| 现网 `diagram_sets` 9 行 | 直更 `source` + 重置 `thumbnail_status='pending'` |

## 三、现网生效方式

- 模板文件修复后重建 server 镜像（`//go:embed` 重新打包），保证 fresh
  deploy 正确。
- 现网 9 个 builtin DB 行：seed 迁移 insert-if-absent 不会更新已存在行，故
  用直接 SQL 把 `source` 更新为修复版、`thumbnail_status` 重置为 `pending`，
  由 ThumbnailRunner reconciler 自动重渲染。

## 四、兼容性影响

- 仅修内置样例图数据，不涉及接口 / 库结构 / 部署配置。
- d2 加 `layout-engine: elk` 是 per-file 配置，不影响其余 d2 图。

## 五、回滚方案

- `git revert` 本次提交即回滚模板文件。
- 现网 DB：如需回滚，将 9 行 `source` 改回原值即可（无破坏性操作）；或
  直接接受修复版（builtin 数据、无业务副作用）。

## 六、验证方案

1. 逐图经对应渲染器实测：d2 → `d2-renderer`，graphviz → `go-graphviz`，
   mermaid → `mermaid-cli`，确认产出合法 SVG。
2. `go build ./...` 通过、server 镜像可重建。
3. 现网更新 DB 后，确认 9 行 `thumbnail_status` 经 reconciler 变为 `ready`。
4. 缩略图代理端点对修复后的图返回 200 + SVG。
