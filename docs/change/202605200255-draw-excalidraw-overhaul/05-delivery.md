# 交付总结与闭环：Draw 模块 excalidraw 引擎体验升级

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 任务分级: A 级
- 日期: 2026-05-20

## 一、变更说明

### 1.1 改了什么

按 03-design「方案 B：吸收关键能力」，把参考仓库 smart-excalidraw-next
（MIT 协议）的三项核心能力按本项目代码风格用 TypeScript / Go 重写并接入：

1. **箭头连接优化算法** —— 新增 `excalidraw-arrows.ts`，把绑定到形状的箭头
   吸附到「起点形状边缘中心 → 终点形状边缘中心」，杜绝穿插/缝隙/退化。
2. **分图表类型视觉规范提示词** —— 后端新增 `ExcalidrawChartSpec`，重写
   `cheatExcalidraw`，按 chart_type 给 LLM 注入对应图表类型的形状/布局/配色约定。
3. **LLM JSON 容错修复** —— 新增 `excalidraw-json.ts`，畸形 JSON（未闭合、
   多余 fence、尾逗号、漏大括号）能修复则修复，彻底失败安全降级为空场景。

### 1.2 为什么这么改

excalidraw 引擎「能渲染」但「不好看」：箭头几何由 LLM 手算、经常错乱；
cheatsheet 过简、生成质量随机；前端 JSON 容错弱、偶发畸形 JSON 整张图丢失。
吸收参考仓库的成熟能力可显著提升生成质量，且三项能力与引擎注册表/鉴权链路
无关、可独立移植，零侵入其它 5 个引擎。

### 1.3 改动的文件

**新增（前端，2 个）**

- `web/app/src/app/(dashboard)/draw/lib/engines/excalidraw-arrows.ts`
  —— `optimizeArrowGeometry`：箭头几何优化纯函数。
- `web/app/src/app/(dashboard)/draw/lib/engines/excalidraw-json.ts`
  —— `safeParseExcalidrawJson` / `repairJsonClosure`：JSON 容错纯函数。

**修改（后端，3 个）**

- `pkg/agent/tools/drawtools/prompts.go`
  —— 重写 `cheatExcalidraw`（16 行 → 完整骨架速查）；新增 `ExcalidrawChartSpec`
  及 `excalidrawChartSpecs` / `chartTypeAliases`（10 种图表类型视觉规范，
  中英文名 + 同义词归一化）。
- `pkg/api/drawchat/service.go`
  —— excalidraw 引擎且 chart_type 非空时，把 `ExcalidrawChartSpec` 追加到
  systemPrompt（仅 excalidraw 分支生效）。
- `pkg/agent/tools/drawtools/generate_source.go`
  —— 同上，DrawAgent 工具链里 excalidraw 分支追加视觉规范。

**修改（前端，3 个）**

- `web/app/src/app/(dashboard)/draw/lib/engines/excalidraw-serde.ts`
  —— `deserializeExcalidraw` 改用 `safeParseExcalidrawJson` 容错解析、永不返回
  null（畸形输入降级为空场景）；新增严格解析 `parseExcalidrawStrict` 供 validate
  用；`toExcalidrawSkeleton` 末尾追加 `optimizeArrowGeometry`。
- `web/app/src/app/(dashboard)/draw/lib/engines/excalidraw.ts`
  —— `validate` 与 `export` 改用 `parseExcalidrawStrict`（编辑器/导出需如实
  反馈 JSON 是否合法，不做容错修复）。
- `web/app/src/app/(dashboard)/draw/lib/engines/prompts.ts`
  —— `EXCALIDRAW` pack 的 systemPrompt 对齐骨架格式（label.text + start.id/
  end.id，弃用旧的 startBinding 写法）；`supportedDiagramTypes` 扩充为 12 种。

**修改（前端，1 个，签名变更的连带清理）**

- `web/app/src/app/(dashboard)/draw/components/canvas/ExcalidrawCanvas.tsx`
  —— `deserializeExcalidraw` 不再返回 null，删去 `updateFromSource` 里
  已恒为 false 的 `if (!data) return` 死分支，补注释说明。

### 1.4 配置 / 接口 / 数据变更

- HTTP 接口：无变更。`POST /api/v1/draw-agent/chat` 的 `Request` 结构不变
  （`chart_type` 字段本就存在，本次只是让后端在 excalidraw 分支真正用它）。
- 数据结构：`ExcalidrawSource` 接口不变；`deserializeExcalidraw` 返回类型由
  `ExcalidrawSource | null` 收窄为 `ExcalidrawSource`（永不 null），调用方已
  同步适配。
- 配置：无变更，不新增环境变量、不新增 npm 依赖。
- 后端新增导出函数 `drawtools.ExcalidrawChartSpec`，纯增量。

### 1.5 回滚预案

无数据库 / 接口破坏性变更，回滚成本低。回滚方式：`git revert` 本次 commit，
或还原上述 7 个改动文件 + 删除 2 个新增文件，再
`docker compose build server frontend && up -d --force-recreate`。

### 1.6 已知限制

- 箭头优化只在「箭头 start.id / end.id 都绑定到有 id 的形状」时重算几何；
  未绑定箭头仅做 width=0 兜底（这是设计内的降级路径）。
- JSON 容错是「尽力而为」的纯算法版本，覆盖 LLM 绝大多数畸形输出，但极端
  畸形 JSON 仍可能失败 —— 失败时安全降级为空场景，不会让画布崩溃。
- chart_type 的前端选择器 UI 不在本次范围（03-design「八、取舍说明」已说明）：
  本次只保证「前端发了 chart_type 就有效果」，链路已打通。

## 二、闭环验收

### 2.1 验收项逐条核对（对应 01-requirements「验收标准」）

| # | 验收项 | 结果 |
| --- | --- | --- |
| 1 | `go build ./...` 通过 | 通过 |
| 2 | `docker compose build frontend` 通过（TS 编译/lint 无错） | 通过（server + frontend 镜像均构建成功） |
| 3 | 箭头几何经优化对齐形状边缘中心、无 width=0 退化 | 通过：真实 source.final 6/6 箭头优化后几何合理，无退化；算法自测 6/6 |
| 4 | 传 chart_type 时 system prompt 含对应图表视觉规范 | 通过：`ExcalidrawChartSpec("流程图")` 命中规范，SSE 产出按流程图规范用 ellipse/rectangle/diamond |
| 5 | 前端对未闭合/带 fence 的 JSON 能修复并渲染 | 逻辑通过：`safeParseExcalidrawJson` 自测 11/11；浏览器渲染留用户确认 |
| 6 | 其它 5 引擎行为零变化 | 通过：后端改动全包在 excalidraw 分支内，前端改动全在 excalidraw-* 文件，`go build`/`go test`/镜像构建均通过 |
| 7 | 产出全部 5 份交付文档 + commands.md | 通过：01~05 + commands.md 齐备 |

### 2.2 验证证据

- 后端编译/测试/镜像构建结果、算法自测断言、`ExcalidrawChartSpec` 查表结果、
  excalidraw 对话 SSE 复现的元素质量分析 —— 详见 `04-verification.md`。
- 关键证据：真实 `source.final` 中 LLM 已不再硬塞错误的箭头 width/height
  （6 条箭头全部省略几何字段），对照 02-current-state.md 的旧产出
  （`"width":0` 退化），源头问题已消除。

### 2.3 遗留问题

- 无功能性遗留。chart_type 前端选择器属后续 UI 增强，不在本次最小闭环内。

### 2.4 上线建议

- 后端数据正确性、前后端编译、箭头算法与 JSON 容错逻辑均已自测通过。
- 画布渲染属浏览器内症状（VM 内无 GPU 无法观测），按 CLAUDE.md「调试纪律」，
  本任务定级为「**代码已就绪，等待浏览器症状级验证**」—— 建议用户在宿主机
  浏览器选 excalidraw 引擎对话生成流程图，确认箭头贴边、无穿插/缝隙/退化后
  再正式发布。
- 本任务不 git commit / push，改动留工作区交主代理审核。

### 2.5 后续待办

- 用户在宿主机浏览器完成 excalidraw 画布渲染的症状级确认。
- （可选）后续为 Draw 模块前端补 chart_type 选择器，把后端已打通的能力
  暴露给终端用户。
