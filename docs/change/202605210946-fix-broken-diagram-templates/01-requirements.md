# 需求分析

## 文档信息

- Task ID: 202605210946-fix-broken-diagram-templates
- 日期: 2026-05-21
- 任务分级: A 级（内置图集模板数据修复，多文件改动；无库结构 / 部署变更）
- 关联: 202605210841（缩略图预渲染——本任务修复的正是其 reconciler 渲染失败的图）

## 需求背景

`/diagram-sets` 中有若干内置图源码本身存在语法错误，缩略图预渲染时落
`thumbnail_status=failed`、卡片只能降级占位。用户在页面上观察到 9 张图有
语法问题，要求修复，并确保后续重新部署也是修复后的版本。

## 目标

修复以下 9 张内置图，使其能被服务端渲染器正确渲染；同时保证 fresh deploy
（从 `templates/` 模板文件重新 seed）得到的也是修复版本。

| # | 图名 | 引擎 |
| --- | --- | --- |
| 1 | 静态资源提供 | d2 |
| 2 | 动态资源提供 | d2 |
| 3 | 总的逻辑流程 | d2 |
| 4 | 一个etcd封装的逻辑(…) | d2 |
| 5 | nodeMergeJoin的状态图繁版 | d2 |
| 6 | node-edge | d2 |
| 7 | longhorn在控制和数据平面的分布图最简版 | d2 |
| 8 | 测试 | graphviz |
| 9 | 实验 | mermaid |

## 非目标

- 不改渲染器 / 渲染容器（d2-renderer / go-graphviz / mermaid-renderer 不动）。
- 不改缩略图预渲染流水线（202605210841 已交付）。
- 不处理 `任期号的变更 (graphviz)`（源码为 0 字节空文件，属内容缺失而非
  语法问题，无法在不臆造内容的前提下修复——单独记录，不在本任务范围）。
- 不动 drawio / excalidraw「空白画布」（本就是有意留空的占位模板）。

## 输入输出

- 输入：`internal/bootstrap/templates/{d2,graphviz,mermaid}/` 下 9 个模板文件
  及其在 `diagram_sets` 表中的对应行。
- 输出：9 个模板文件语法修正；现网 9 个 DB 行的 `source` 同步更新并触发
  缩略图重渲染。

## 影响范围

- `internal/bootstrap/templates/` 下 9 个模板文件。
- 现网数据库 `diagram_sets` 表 9 行（仅 builtin 图，`source` + 重置
  `thumbnail_status`）。
- server 镜像（模板以 `//go:embed` 打包，需重建使 fresh deploy 生效）。

## 约束条件

- 修复以「让图能正确渲染」为准，尽量保留作者原始结构 / 配色 / 尺寸意图，
  不做无谓重绘。
- builtin 图在 service 层只读（`ErrBuiltinReadOnly`），现网 DB 行更新走
  直接 SQL。
- 文档落盘用新加坡中文。

## 风险点

- 模板文件以 `//go:embed` 打包进 server 二进制，只改文件不重建镜像则
  fresh deploy 仍是旧版本——必须重建 server 镜像。
- seed 迁移按 `(name, builtin)` 幂等、insert-if-absent，不会更新已存在行——
  现网修复必须另走 DB 直更。

## 验收标准

1. 9 张图经各自引擎的服务端渲染器渲染成功（产出合法 SVG）。
2. 现网 9 个 DB 行 `thumbnail_status` 重渲后变为 `ready`。
3. 模板文件已修正并提交，`go build` 通过、server 镜像可重建。
4. 修复后 fresh deploy 路径（从 `templates/` seed）得到的是修复版本。
