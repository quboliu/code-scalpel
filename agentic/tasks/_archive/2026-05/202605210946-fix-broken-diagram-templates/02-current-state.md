# 现状分析

## 文档信息

- Task ID: 202605210946-fix-broken-diagram-templates
- 日期: 2026-05-21

## 一、内置图来源与 seed 机制

- 内置图源文件位于 `internal/bootstrap/templates/{mermaid,graphviz,d2,plantuml}/`，
  以 `//go:embed` 打包进 server 二进制。
- `internal/bootstrap/migrate_diagram_templates.go` 的
  `EnsureBuiltinDiagramSetsFromTemplates` 在 bootstrap 时遍历这些文件，每个
  文件插一行 `diagram_sets`（`source_kind=builtin`），名字为
  `<文件名> (<引擎>)`。
- **幂等策略：按 `(name, source_kind=builtin)` 去重，insert-if-absent**——
  已存在的行不会被更新。

由此推出：

- fresh deploy（空库）→ 读 embed 模板文件插入 → 修文件即可。
- 现网 redeploy（库非空）→ 行已存在 → 迁移跳过 → 必须另行直更 DB。

## 二、各坏图的根因（经渲染器实测定位）

### d2（7 张）—— 经 `d2-renderer` 容器实测报错

| 图 | 报错 | 根因 |
| --- | --- | --- |
| 静态资源提供 | `Object "control-planne" has width/height … layout engine "dagre" does not support dimensions set on containers` | 容器对象带 width/height，dagre 布局不支持 |
| 动态资源提供 | 同上 | 同上 |
| 总的逻辑流程 | `Object "startEtcd" has width/height …` | 同上 |
| 一个etcd封装的逻辑 | `Object "Library_Layer" has width/height …` | 同上 |
| nodeMergeJoin的状态图繁版 | `Connection "(EXEC_MJ_ENDOUTER -> EXEC_MJ_ENDOUTER)[0]" is a self loop on a container … dagre does not support` | 容器自环，dagre 不支持 |
| longhorn…最简版 | `"tala-seeds" is not a valid config` | `vars.d2-config` 里有 TALA 专属配置 `tala-seeds` |
| node-edge | `failed to read output` | 文件只有 `classes` 定义、无任何实际节点 / 边，d2 编译产物为空 |

> 共性：前 5 张图原本是为 TALA / ELK 布局引擎编写的（容器尺寸、容器自环
> 是 TALA/ELK 支持、dagre 不支持的特性）。`d2-renderer` 默认用 dagre。

### graphviz（1 张）—— 经 `go-graphviz` 实测

`测试 (graphviz)`：`syntax error in line 14 near '('`。根因：HTML-like label
写成单尖括号 `label=<b>…</b>`（应为双 `label=<<b>…</b>>`）；且 label 内
代码片段含字面 `->` / `>`，未转义为 `&gt;`，破坏 HTML label 的尖括号配平。

### mermaid（1 张）—— 经 `mermaid-cli` 实测

`实验 (mermaid)`：第 11 行 `client -..-> |lb|--> ingress` 边语法完全错误
（`-..->` 非法、`|lb|-->` 拼接非法）。另第 3 行节点 label 用 `\n` 而非
mermaid 的 `<br>` 换行。

## 三、当前状态

- 经 202605210841 缩略图任务，这 9 张图在 `diagram_sets` 表中
  `thumbnail_status='failed'`，前端卡片降级到客户端渲染 / 占位。
- 模板文件与 DB 行内容一致（DB 行即由这些文件 seed 而来）。
