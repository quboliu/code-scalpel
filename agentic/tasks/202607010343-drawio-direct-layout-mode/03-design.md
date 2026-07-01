# 03 方案设计

## 候选方案

### 方案 A：drawio 复用其它引擎通用直接生成路径

优点：改动少。

缺点：没有 XML 校验、没有 repair、没有 `cell_patches`，会把坏 XML 与全量重写风险直接带到生产路径。

结论：不采用。

### 方案 B：drawio 专用 direct XML 管线 + 可选 IR+Graphviz

优点：符合产品决策；保留旧路径兜底；可为 drawio 建专用 prompt、XML 校验和 deterministic patch；可直接锁住局部修改不漂移的回归。

缺点：改动范围较大，需要配置 API、prompt、校验器、XML patch 与前端 UI 配合。

结论：采用。

## 最终方案

### 运行时配置

新增：

- `DiagramSettings{DrawioLayoutMode string}`。
- `DiagramPatch{DrawioLayoutMode *string}`。
- `PublicDiagramSettings{DrawioLayoutMode string}`。
- 常量 `DrawioLayoutModeDirect = "direct"`、`DrawioLayoutModeIRGraphviz = "ir_graphviz"`。
- `NormalizeDrawioLayoutMode()`，空值默认 `direct`，非法值报错。
- `Store.UpdateDiagram()`。

`Snapshot`、`persistedConfig`、`mergeSnapshot()`、`save()`、`Public()` 同步携带 Diagram。

API 新增：

- `PUT /api/v1/agent/config/diagram`。
- `GET /api/v1/agent/config` 顶层增加 `diagram`。

### 工具注入

`drawtools.Deps` 增加 `RuntimeConfig *runtimeconfig.Store`，`RegisterDrawTools()` 注入到 `GenerateSourceTool` 和 `ModifySourceTool`。工具内部用 `runtimeConfig.Effective(ctx).Diagram.DrawioLayoutMode` 决定路径；nil store 或读取失败时默认 `direct`，读取失败返回错误以免误走旧路径。

### 直接生成路径

新增 `generateDrawioXMLDirect(ctx, llm, model, userPrompt)`：

1. 使用 `PromptCommon + EngineCheatsheet("drawio")` 的 XML 速查。
2. LLM 生成 mxXML。
3. `ValidateDrawioXML()` 做结构校验。
4. 若错误或高重叠警告，构造 repair prompt，贴上校验反馈和上一版内容，重试一次。
5. 再失败则返回明确错误。

Prompt 要覆盖：

- `mxfile` / `diagram` / `mxGraphModel` / `root` / `mxCell` / `mxGeometry` 正确结构。
- `mxGeometry` 必须是子元素，不能是 `mxCell` 属性。
- vertex 和 edge 的必须字段。
- style 分号键值语法。
- 网格、层级、典型尺寸、间距建议，避免严重重叠。
- XML 属性转义：`&amp;`、`&lt;`、`&gt;`、`&quot;`。
- 大图输出策略：先规划全局画布、使用短 id/短标签、必要时减少装饰但保持 XML 完整；禁止输出半截 XML 或追加说明。

### XML 校验器

新增 drawio XML 专用校验器，覆盖：

- XML well-formed。
- 支持顶层 `<mxfile>` 或 `<mxGraphModel>`；必须存在 `<mxGraphModel><root>`。
- root 内必须有 `id="0"` 和 `id="1"`。
- cell id 不重复。
- 每个 `vertex="1"` 必须有 `<mxGeometry as="geometry" x y width height>` 子元素，四个值是合法数字，width/height > 0。
- 每个 `edge="1"` 的 `source` / `target` 如存在，必须引用已存在的 cell id。
- 重叠检测作为 warning：对 vertex bounding box 计算相交比例，严重重叠进入 repair prompt，但不作为最终硬拒绝。

### 修改路径

#### 第一层：`cell_patches`

工具参数新增可选 `cell_patches`，JSON 字符串，元素：

```json
{"cell_id":"n1","style":{"fillColor":"#f8cecc"},"value":"新标签"}
```

执行：

1. 非空时解析 JSON。
2. 使用 XML token 级局部替换定位 `<mxCell ...>` 起始标签。
3. 合并 style 字符串：保留原 key 顺序和未知 key，只覆盖 patch 提到的 key，新 key 追加到尾部，序列化仍以 `;` 分隔。
4. 如传 `value`，替换属性值并 XML escape。
5. 不改 `<mxGeometry>`、其它 cell 或缩进。
6. patch 完成后运行 `ValidateDrawioXML()`；失败则报错。
7. 若 cell 不存在，返回错误。

选择 token 级替换而不是 DOM 全量 marshal，是为了满足「其它所有字节完全不动」。

#### 第二层：LLM 全量重写

无 `cell_patches` 时：

1. 使用 `PromptCommon + EngineCheatsheet("drawio")` 和增量修改约束。
2. 传入当前 XML 和修改指令。
3. 输出完整新 mxXML。
4. 复用 direct XML 校验与一次修复重试。

### IR+Graphviz 保留

`layout_mode == "ir_graphviz"` 时：

- 生成继续走 `generateDrawioIR()` → `renderDrawioIR()`。
- 修改继续走 `resolveCurrentIR()` → `editDrawioIR()` → `renderDrawioIR()`。
- 返回仍携带 `ir` 字段。

### 前端 TACK

- `lib/agentConfig.ts` 增加 `DiagramConfig`、`DiagramPatch`、`updateDiagram()`。
- `ModelsView.tsx` 加 `DiagramModeCard`，使用 select：
  - `direct`：直接生成。
  - `ir_graphviz`：IR+Graphviz 自动布局。
- 文案说明：
  - 直接生成保留 drawio 原生自由摆放。
  - IR+Graphviz 牺牲摆放自由度，换取快速层级/流程图草稿自动排版。
- `messages/en.json`、`messages/zh.json` 增加对应翻译。

## 实施切片

1. 配置域与 API：先让后端可读写 diagram 配置，默认值保持 `direct`。
2. 校验与 deterministic patch：先构建不用 LLM 的可测核心。
3. direct 生成/全量修改：接上 LLM prompt 与 repair。
4. 模式切换：把现有 IR 管线包进 `ir_graphviz` 条件。
5. 前端配置 UI：接入新 payload 和 PUT endpoint。
6. 验证与交付：跑全量构建/测试，尽力做真实 HTTP/浏览器验证。

## 接口与数据结构变更

- 新增 API：`PUT /api/v1/agent/config/diagram`。
- `GET /api/v1/agent/config` 增加：

```json
{"diagram":{"drawio_layout_mode":"direct"}}
```

- `modify_diagram_source` 参数 schema 增加 optional `cell_patches`。
- `runtime_configs.value` JSON 增加 `diagram` 字段；旧记录没有该字段时自动默认为 direct。

## 兼容性

- 旧 `runtime_configs` JSON 没有 diagram 字段时不报错。
- `DiagramSet.IR` 保留，`ir_graphviz` 模式继续使用。
- direct 模式不依赖旧 IR；若前端/LLM 仍传 `current_ir`，会被忽略。
- 其它引擎路径不改。

## 回滚方案

- 运行时快速回滚：`PUT /api/v1/agent/config/diagram {"drawio_layout_mode":"ir_graphviz"}` 可恢复旧 drawio 默认行为。
- 代码回滚：回滚本任务 commit 后，旧 IR+Graphviz 强制路径恢复。
- 数据回滚：无需 schema 回滚；若要清理配置，可删除 `runtime_configs.value.diagram` 或设回 `ir_graphviz`。

## 灰度/发布建议

- 默认 direct 直接上线，但保留 TACK 开关，遇到大图生成 XML 不稳定时可按环境切回 `ir_graphviz`。
- 观察 drawio 工具失败率、XML 校验失败率、repair 后仍失败的错误。
- 先在内部/测试账号生成 10+ 节点图和局部样式修改，再扩大到普通用户。

## 监控观察点

- `generate_diagram_source` drawio direct 校验失败和 repair 失败日志。
- `modify_diagram_source` `cell_patches` cell id 不存在错误。
- drawio 前端渲染空白或 console error。
- 用户反馈的节点严重重叠、大图截断、XML 打不开。

## 验证方案

- 单测：
  - runtime config diagram 默认值、非法枚举、持久化。
  - agent config GET/PUT diagram payload。
  - drawio XML validator 的合法/非法 XML、重复 id、坏 geometry、坏 edge 引用、重叠 warning。
  - `cell_patches` 合并 style/value，非目标节点 XML 片段逐字节不变。
  - direct 生成校验失败后 repair 成功。
  - `ir_graphviz` 模式仍调用旧路径并返回 `ir`。
- 命令：
  - 后端 `go build ./...`、`go test ./...`。
  - 前端 `npx tsc --noEmit`、`npx vitest run`。
- 端到端：
  - 若本地 server、数据库和 LLM API 可用，真实调用工具生成 10+ 节点 drawio XML，并用校验器/打开能力确认。
  - 真实调用 `modify_diagram_source` 的 `cell_patches`，比较非目标节点片段。
  - PUT 切换 `ir_graphviz` 后调用生成，确认旧路径返回 `ir`。
  - frontend-v2 若可部署到 live，再用 puppeteer 验证 TACK UI；若未部署，只报告本地编译/测试结果。

