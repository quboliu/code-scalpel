# 方案设计：Draw 模块 excalidraw 引擎体验升级

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 日期: 2026-05-20

## 一、候选方案对比

### 方案 A：全量接入 smart-excalidraw-next

把参考仓库整套搬进来，替换我们的 excalidraw 引擎。

- 优点：一次到位，能拿到它全部能力（含图片输入、历史记录 UI）。
- 缺点：参考仓库是独立单引擎 App，自带 LLM 客户端 / localStorage 配置 / 无鉴权 /
  自成一套 UI。我们 Draw 模块是 6 引擎注册表 + Go 后端 SSE + JWT 鉴权 + 统一
  `DrawShell`。全量接入要么推翻我们的多引擎架构，要么在 excalidraw 单引擎里塞进
  一套平行的前端 LLM 链路 —— 都严重破坏现有架构、违反「不扩大改动范围」约束。
- 结论：**否决。**

### 方案 B：吸收关键能力（采用）

只把参考仓库三项「与引擎无关、可独立移植」的核心能力按本项目代码风格重写并接入：

1. 箭头优化算法（最大价值，README 称「独创连接算法」）。
2. 分图表类型的视觉规范提示词。
3. LLM JSON 容错修复。

- 优点：改动聚焦 excalidraw 相关文件 + drawchat 后端 excalidraw 分支，零侵入其它
  5 引擎与鉴权链路；不引入新依赖；与现有 `convertToExcalidrawElements` 链路天然衔接。
- 缺点：不含图片输入 —— 但这本来就是非目标。
- 结论：**采用。**

## 二、最终方案

采用方案 B。三项能力分别落到后端 + 前端：

```text
[后端]  prompts.go cheatExcalidraw 升级 + 图表视觉规范
            ↓  service.go / generate_source.go（excalidraw 分支追加视觉规范）
        LLM 产出更专业的骨架 JSON
            ↓  SSE source.final
[前端]  deserializeExcalidraw  ← 接入 JSON 容错（excalidraw-json.ts）
            ↓
        toExcalidrawSkeleton  ← 接入箭头优化（excalidraw-arrows.ts）
            ↓
        convertToExcalidrawElements → updateScene → 画布
```

## 三、变更点清单

### 3.1 后端

**`pkg/agent/tools/drawtools/prompts.go`**

- 重写 `cheatExcalidraw` 常量：从 16 行扩展为完整的 ExcalidrawElementSkeleton 速查
  —— 形状/文本/箭头/线/分组的属性说明、关键用例、布局与配色最佳实践。借鉴参考
  仓库 `SYSTEM_PROMPT` 的结构，但精简为「足够消歧」的篇幅、用中文、对齐本项目
  「骨架格式 + 前端 convertToExcalidrawElements」的实际链路。
- 新增 `ExcalidrawChartSpec(chartType string) string` 函数：返回指定图表类型的视觉
  规范（流程图 / 思维导图 / 时序图 / 类图 / ER / 架构图 / 状态图 / 泳道图 / 思维
  导图等常用类型，每条一段形状+布局+配色约定）。未知类型返回空串。

**`pkg/api/drawchat/service.go`**

- 在拼 `systemPrompt` 后，若 `req.Engine == "excalidraw"` 且 `req.ChartType != ""`，
  把 `drawtools.ExcalidrawChartSpec(req.ChartType)` 追加到 systemPrompt。
- 仅 excalidraw 分支生效，其它引擎完全不受影响。

**`pkg/agent/tools/drawtools/generate_source.go`**

- 同上：engine=excalidraw 且 chart_type 非空时，把图表视觉规范追加到 `sys`。

### 3.2 前端

**新增 `web/.../draw/lib/engines/excalidraw-arrows.ts`**

- TS 重写参考仓库 `optimizeArrows.js` 的几何算法。导出 `optimizeArrowGeometry(elements)`：
  入参为骨架格式元素数组，对每个 `arrow`/`line`：
  - 若 `start.id` / `end.id` 都能在元素表里查到形状 → `determineEdges` 判定边 →
    `getEdgeCenter` 取边中心 → 覆盖 `x/y` 并重算 `width/height`。
  - 兜底：`arrow`/`line` 的 `width === 0` → 改成 1。
  - 不绑定 / 查不到形状的箭头原样保留（只做 width=0 兜底）。
- 纯函数、无浏览器依赖、对非法输入安全降级（try/catch，异常时返回原数组）。

**新增 `web/.../draw/lib/engines/excalidraw-json.ts`**

- TS 重写参考仓库 `json-repair.js` 的核心：导出 `safeParseExcalidrawJson(text)`，
  返回 `{ ok, value } | { ok:false }`。流程：去 fence → 直接 parse → 失败则
  `repairJsonClosure`（栈补齐括号/引号、去尾逗号、提取首个 JSON 块）→ 再 parse。
- 不引入 `jsonrepair` npm 包（参考仓库是 optional 依赖，我们不引新依赖）；
  保留纯算法版本即可覆盖 LLM 绝大多数畸形输出。

**改 `web/.../draw/lib/engines/excalidraw-serde.ts`**

- `deserializeExcalidraw`：把 `JSON.parse` 换成 `safeParseExcalidrawJson`，畸形输入
  能修复则修复，彻底失败仍返回 `{ elements: [], appState: {} }`（不返回 null
  破坏调用方 —— 当前 null 路径仅 validate 用，保留 validate 的严格 parse）。
- `toExcalidrawSkeleton`：在现有规整（内联 text→label、binding→start/end）之后，
  追加一步 `optimizeArrowGeometry`，让箭头几何在喂给 `convertToExcalidrawElements`
  之前被吸附到形状边缘中心。

**改 `web/.../draw/lib/engines/prompts.ts`**

- `EXCALIDRAW.systemPrompt` 同步升级为「骨架格式 + label.text + start.id/end.id」
  的描述，与后端 cheatsheet 风格一致（当前客户端 prompt 还在教 LLM 用
  `startBinding` 旧写法，与后端不一致，需对齐）。
- `EXCALIDRAW.supportedDiagramTypes` 扩充为常用图表类型集合。

## 四、接口/数据结构/配置变更

- HTTP 接口：无变更。`POST /api/v1/draw-agent/chat` 的 `Request` 结构不变
  （`chart_type` 字段本就存在，本次只是让后端在 excalidraw 分支真正用它）。
- 数据结构：无破坏性变更。`ExcalidrawSource` 接口不变。
- 配置：无变更，不新增环境变量、不新增 npm 依赖。
- 后端导出新增函数 `drawtools.ExcalidrawChartSpec`，纯增量，不影响既有调用方。

## 五、兼容性影响

- 其它 5 引擎（mermaid/graphviz/d2/plantuml/drawio）：零影响。后端改动全部包在
  `engine == "excalidraw"` 条件分支内；前端改动全部在 `excalidraw-*.ts` 文件内。
- excalidraw 既有已保存项目：`deserializeExcalidraw` 对合法 JSON 行为不变（先尝试
  直接 parse，成功即返回，与原逻辑等价）；`toExcalidrawSkeleton` 只对 `arrow`/`line`
  追加几何优化，对已是完整元素的场景，`normalizeElements` 走的是 `allFull` 分支根本
  不调用 `toExcalidrawSkeleton`，所以历史项目不受箭头优化干扰。
- 箭头优化对「无 id 绑定的箭头」只做 width=0 兜底，不会破坏手绘箭头。

## 六、回滚方案

- 本任务无数据库 / 接口破坏性变更，回滚成本低。
- 回滚方式：`git revert` 本次 commit，或单独还原以下文件即可：
  - `pkg/agent/tools/drawtools/prompts.go`
  - `pkg/api/drawchat/service.go`
  - `pkg/agent/tools/drawtools/generate_source.go`
  - 删除 `excalidraw-arrows.ts` / `excalidraw-json.ts`
  - 还原 `excalidraw-serde.ts` / `prompts.ts`
- 回滚后重新 `docker compose build server frontend && up -d --force-recreate`。

## 七、验证方案

1. `go build ./...` —— 后端编译通过。
2. `go test ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...` —— 既有测试不回归。
3. `docker compose build server frontend` —— 前后端镜像构建通过（含前端 TS 编译）。
4. 重启后 `curl POST /api/v1/draw-agent/chat`（excalidraw + 流程图诉求）：
   - 检查 `source.final` 的箭头几何是否合理。
   - 带 `chart_type` 再发一次，确认效果。
5. 前端 JSON 容错：构造一段未闭合 JSON，单元逻辑（或临时脚本）验证
   `safeParseExcalidrawJson` 能修复。
6. 箭头优化算法：对已知形状坐标手算期望边中心，验证 `optimizeArrowGeometry` 输出。
7. 浏览器症状级确认（用户在宿主机做）：选 excalidraw 引擎 → 对话生成流程图 →
   画布上箭头贴合形状边缘、无穿插无缝隙、无退化线段。

## 八、取舍说明

- 为什么不接入图片输入：超出需求非目标，且需要后端多模态链路改造，风险与范围都
  超标。
- 为什么 chart_type 不强制前端必须发：本次先把后端能力补齐（后端有 chart_type 就用、
  没有就走 auto），前端是否加 chart_type 选择器属于后续 UI 增强，不在本次最小闭环内 ——
  但本次会确保「前端发了 chart_type 就有效果」，链路打通即可。
- 为什么 JSON 容错不引 `jsonrepair` 包：参考仓库自己也是把它作为 optional 依赖、
  纯算法版本已覆盖主要场景；引新依赖会增加镜像构建复杂度，不划算。
