# 需求分析：Draw 模块 excalidraw 引擎体验升级

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 任务分级: A 级（多文件改动，功能增强）
- 日期: 2026-05-20

## 需求背景

Draw 绘图模块支持 6 个引擎（mermaid / graphviz / d2 / plantuml / drawio / excalidraw），
带 AI 对话生成功能。其中 excalidraw 引擎是手绘风白板引擎，目前体验明显落后于其他引擎：

- 上一个任务（202605200237）已经修复「对话生成后画布空白」的硬伤：LLM 产骨架格式，
  前端用官方 `convertToExcalidrawElements` 转完整元素后再渲染。这是基础修复。
- 但生成出来的图「能渲染」不等于「好看」。当前 LLM 自行计算箭头的 x/y/width/height，
  实测经常出现：箭头不贴合形状边缘中心、箭头与形状有缝隙或穿插、width 为 0 导致线段
  退化、横向跨越的箭头几何错乱。
- excalidraw 给 LLM 的速查 cheatsheet 过于简略，没有针对不同图表类型（流程图 / 架构图 /
  时序图 / ER 图等）的视觉规范引导，生成质量随机。
- 前端对 LLM 产出的 JSON 容错能力弱：LLM 偶发产出未闭合 JSON / 多余 fence / 未转义
  引号时直接 `JSON.parse` 失败，整张图丢失。

参考开源项目 `https://github.com/liujuntao123/smart-excalidraw-next`（MIT 协议），
它的 excalidraw 生成质量明显更好，核心在于「独创的智能箭头优化算法」与「按图表类型
分别给出视觉规范的提示词」。本任务目标是把它的关键能力吸收进我们的 excalidraw 引擎。

## 目标

- 把 excalidraw 生成的图表质量显著提升：箭头自动对齐形状边缘中心，杜绝穿插/缝隙/退化。
- 给 LLM 提供按图表类型分类的视觉规范，让生成更专业、布局更合理。
- 提升前端对 LLM 产出 JSON 的容错能力，偶发畸形 JSON 不再导致整张图丢失。
- 保持与现有架构（6 引擎注册表、Go 后端 SSE、source 作为单一数据源）完全兼容。

## 非目标

- 不做「全量接入」参考仓库（其为独立 Next.js App，自带 LLM 客户端 / localStorage 配置 /
  无鉴权 / 单引擎，与本项目 6 引擎 + Go 后端 + 鉴权架构不兼容，全量接入代价过大且会
  破坏现有架构）。
- 不改动 mermaid / graphviz / d2 / plantuml / drawio 这 5 个引擎的任何行为。
- 不引入图片输入（多模态）能力 —— 参考仓库有，但超出本次范围。
- 不改 Draw 模块的鉴权、项目持久化、diagram-sets 等无关链路。
- 不引入 npm 新依赖（前端 node_modules 仅在 Docker 镜像内，新增依赖成本高且无必要）。

## 输入输出

- 输入：用户在 Draw 模块选 excalidraw 引擎后，通过 AI 对话框输入自然语言诉求
  （`POST /api/v1/draw-agent/chat`），可选 chart_type。
- 输出：excalidraw 场景 JSON（`{"type":"excalidraw","elements":[...]}` 骨架格式），
  经前端规整 + 箭头优化 + `convertToExcalidrawElements` 后渲染到画布。

## 影响范围

- 后端：`pkg/agent/tools/drawtools/prompts.go`（excalidraw cheatsheet + 图表视觉规范）。
- 后端：`pkg/api/drawchat/service.go`、`pkg/agent/tools/drawtools/generate_source.go`
  （仅 excalidraw 引擎追加图表视觉规范到 prompt）。
- 前端：`web/app/src/app/(dashboard)/draw/lib/engines/`
  - 新增 `excalidraw-arrows.ts`（箭头优化算法，TS 重写）。
  - 新增 `excalidraw-json.ts`（JSON 闭合修复，TS 重写）。
  - 改 `excalidraw-serde.ts`（在 `toExcalidrawSkeleton` 链路接入箭头优化；
    `deserializeExcalidraw` 接入 JSON 容错）。
- 前端：`web/app/src/app/(dashboard)/draw/lib/engines/prompts.ts`（excalidraw 客户端
  提示词同步升级，保持与后端 cheatsheet 一致的描述风格）。

## 约束条件

- 严格遵循 CLAUDE.md「先分析、后设计、再实施、再验证、闭环」工作流。
- 参考仓库为 MIT 协议，可借鉴算法思想，但必须按本项目代码风格（TypeScript / 注释
  规范）重写，不无脑复制整文件。
- 不破坏其它 5 个引擎；改动聚焦 excalidraw 相关文件 + drawchat 后端 excalidraw 分支。
- 不引入 npm 新依赖。
- 本任务负责到「后端数据正确 + 前端编译通过 + 逻辑闭环」；画布渲染的症状级确认由
  用户在宿主机浏览器完成。
- 不 git commit / push，改动留工作区交主代理审核。

## 风险点

- 箭头优化算法只在「箭头 start/end 同时绑定到有 id 的形状」时生效；若 LLM 不给 id，
  算法降级为「仅修复 width=0」。需保证降级路径不出错。
- 箭头优化必须发生在 `convertToExcalidrawElements` 之前（在骨架格式上算），因为转换
  后元素结构变复杂。
- JSON 容错修复是「尽力而为」，极端畸形 JSON 仍可能失败 —— 失败时必须安全降级
  （返回空场景而非崩溃），不能让画布白屏报错。
- 后端 prompt 变长会增加 token 消耗；通过「仅在 excalidraw 引擎追加、且图表视觉规范
  按需选取单条」控制增量。

## 验收标准

1. `go build ./...` 通过。
2. `docker compose build frontend` 通过（前端 TypeScript 编译 / lint 无错）。
3. excalidraw 对话生成的 JSON 中，箭头的 x/y/width/height 经优化后对齐到所绑定形状的
   边缘中心；不存在 width=0 的退化箭头。
4. 给后端传 chart_type（如 flowchart）时，system prompt 中包含对应图表类型的视觉规范。
5. 前端对未闭合 / 带多余 fence 的 LLM JSON 能修复并渲染，不再整张图丢失。
6. mermaid / graphviz / d2 / plantuml / drawio 五个引擎行为零变化。
7. 产出全部 5 份交付文档 + commands.md。
