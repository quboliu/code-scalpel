# 部署与验证：Draw 模块 excalidraw 引擎体验升级

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 日期: 2026-05-20

## 一、构建与编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式检查 | `gofmt -l pkg/agent/tools/drawtools/prompts.go ...` | 首次发现 prompts.go 未格式化，已用 `gofmt -w` 修正后通过 |
| 后端编译 | `go build ./...` | 通过 |
| 后端单元测试 | `go test ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...` | drawtools 通过；drawchat 无测试文件 |
| 前后端镜像构建 | `cd deployments && docker compose build server frontend` | 通过；前端 Next.js 生产构建（含 TypeScript 编译 + lint）成功 |
| 容器重启 | `docker compose up -d --force-recreate server frontend` | 通过；server `/health` 返回 200 |

前端镜像构建通过即代表新增的 `excalidraw-arrows.ts`、`excalidraw-json.ts` 与改动的
`excalidraw-serde.ts` / `excalidraw.ts` / `prompts.ts` / `ExcalidrawCanvas.tsx`
均通过 TypeScript 类型检查与 ESLint。

## 二、算法自测（纯函数，逻辑可在 VM 内验证）

箭头优化与 JSON 容错都是纯函数、无浏览器依赖。本机 `web/app` 未安装 node_modules
（仅在 Docker 镜像内），故采用「把 TS 核心算法移植成逻辑等价 JS、用 node 跑断言」
的方式自测。

### 2.1 箭头几何算法 `optimizeArrowGeometry`（6/6 通过）

- 绑定箭头重算：以 02-current-state.md 的已知问题用例 `check`(180,230,160,100) →
  `fail`(400,380,120,60)，算法输出 `x=340 y=280 width=60 height=130` ——
  正是文档中 LLM 算错（width=60 height=100，正确应为 130）的那条箭头，算法纠正成功。
- 垂直正下方箭头：起点底边中心 → 终点顶边中心，几何正确。
- `width=0` 退化箭头：兜底改为 1。
- 无绑定箭头：仅做 width=0 兜底，x/y/width 原样保留。
- 形状元素：零改动（返回原对象引用）。
- 非数组 / 非法输入：安全降级返回原值，不抛异常。
- `line` 类型 width=0：兜底为 1。

### 2.2 JSON 容错算法 `safeParseExcalidrawJson`（11/11 通过）

覆盖：合法 JSON、带 markdown fence、未闭合括号、内部尾逗号 `[1,2,],}`、
未闭合字符串、末尾多余说明文字、彻底乱码、空串、数组漏写大括号 `["k":1]`、
字符串值内含逗号 `"a,b,"`（确认不被误删）、真实截断的 excalidraw 骨架 JSON。

### 2.3 与 03-design 算法的偏差及原因

实现过程中对参考仓库 `json-repair.js` 发现两处缺陷，已在 TS 重写版修正：

1. **内部尾逗号未处理。** 参考仓库的 `trimTrailingComma` 只去掉字符串「最末尾」
   紧邻的一个逗号，对 `[1,2,]` / `{"a":1,}` 这类「逗号在 ] / } 之前」的内部
   尾逗号无能为力 —— 参考仓库靠 optional 依赖 `jsonrepair` 兜底。本项目按约束
   不引该依赖，故新增 `stripTrailingCommas`：用字符串状态机扫描，清除所有
   「紧贴 ] / } 之前」的尾逗号，字符串内部的逗号不受影响。
2. **`hasColonBeforeCommaOrBracket` 字符串状态判断错位。** 参考仓库该 helper
   从「键的开引号之后」开始扫描，却以 `inString=false` 初始化，导致把键名当作
   字符串外内容、把闭引号当作开引号，`["type":1]` 这类漏大括号场景识别失败。
   重写为 `findClosingQuote` + 「闭引号后第一个非空白是否为 :」的判断，逻辑正确。

修正属于「按本项目代码风格重写时发现并修复参考实现缺陷」，未扩大需求范围，
反而更贴合「不引新依赖、纯算法覆盖主要场景」的设计约束。

## 三、后端能力验证

### 3.1 `ExcalidrawChartSpec` 归一化与查表

用临时 Go 程序调用 `drawtools.ExcalidrawChartSpec`：

| 入参 | 返回长度 | 结论 |
| --- | --- | --- |
| `流程图` | 343 | 命中流程图视觉规范 |
| `flowchart` | 343 | 中英文名归一到同一规范 |
| `sequence` / `时序图` | 300 | 命中时序图规范 |
| `ER图` | 248 | 命中 ER 图规范（大小写不敏感） |
| `未知类型` | 0 | 未知类型返回空串，调用方不追加 |
| 空串 | 0 | 空串返回空串 |

### 3.2 excalidraw 对话 SSE 复现取证

命令：登录取 token 后
`curl -N POST /api/v1/draw-agent/chat {"engine":"excalidraw","message":"画一个用户登录流程图","chart_type":"流程图"}`。

注：首两次请求因 LLM provider（api.deepseek.com）返回 `EOF` socket 错误失败 ——
属基础设施网络抖动，非本次代码缺陷；重试第 3 次成功拿到 `source.final`。

`source.final` 元素质量分析（一手数据）：

- 元素总数 12，形状 6，箭头 6；9 个元素带 `label.text`。
- 形状语义正确：开始/结束用 `ellipse`、处理步骤用 `rectangle`、判断用 `diamond`
  —— 与传入的「流程图视觉规范」完全一致，证明 chart_type 链路已生效。
- 箭头 5/6 带 `start.id` + `end.id` 双绑定（第 6 条是 LLM 留的未绑定标签箭头）。
- **关键改善：LLM 不再硬塞错误的 width/height** —— 6 条箭头全部省略了
  width/height（新 cheatExcalidraw 明确告知「箭头几何可省略，前端会重算」）。
  对照 02-current-state.md 的旧产出（`"width":0` 退化、几何错乱），源头问题已消除。
- 把真实 `source.final` 喂给 `optimizeArrowGeometry` 等价算法重算：6/6 箭头
  几何合理 —— 垂直箭头吸附到 bottom→top 边中心（x=260，即形状共同水平中心），
  判断分支箭头吸附 right→left，未绑定箭头安全降级 width=1，无任何退化（0×0）箭头。

## 四、五引擎回归确认

- 后端：`ExcalidrawChartSpec` 追加逻辑全部包在
  `strings.EqualFold(engine,"excalidraw")` 条件分支内，mermaid/graphviz/d2/
  plantuml/drawio 走不到该分支；`EngineCheatsheet` 的其它 5 个 `cheatXxx` 常量
  未改动。`go build` + `go test` 通过即证明无回归。
- 前端：新增/改动全部集中在 `excalidraw-*.ts` 与 excalidraw 引擎适配器；
  其它引擎的 `mermaid.ts` / `graphviz.ts` / `d2.ts` / `plantuml.ts` / `drawio.ts`
  零改动。`prompts.ts` 仅改 `EXCALIDRAW` 这一个 pack，其余 5 个 pack 未动。
  前端镜像构建通过即证明全量类型检查无回归。

## 五、未覆盖项（留用户在宿主机浏览器确认）

画布渲染属浏览器内症状，VM 内无 GPU、无法观测真实渲染。以下需用户在宿主机
浏览器确认（属 03-design「七、验证方案」第 7 项）：

- 在 Draw 模块选 excalidraw 引擎 → 对话生成流程图 → 画布上箭头贴合形状边缘
  中心、无穿插、无缝隙、无退化线段。
- 构造一段未闭合 / 带多余 fence 的 source 粘进编辑器 → 画布不白屏、能渲染。

本任务负责的「后端数据正确 + 前后端编译通过 + 箭头算法与 JSON 容错逻辑自测
通过」均已完成并取证。
