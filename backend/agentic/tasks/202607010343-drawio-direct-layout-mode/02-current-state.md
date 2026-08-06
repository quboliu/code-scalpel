# 02 现状分析

## 当前实现位置

- `pkg/agent/tools/drawtools/generate_source.go`
  - `engine == "drawio"` 时硬编码走 `generateDrawioIR()` → `renderDrawioIR()`。
  - 其它引擎走 `PromptCommon + EngineCheatsheet(engine)`，LLM 直接输出 DSL，`stripCodeFence` 后返回。
- `pkg/agent/tools/drawtools/modify_source.go`
  - `engine == "drawio"` 时硬编码走 `resolveCurrentIR()` + `editDrawioIR()` + `renderDrawioIR()`。
  - 其它引擎把 `current_source` 和 `instruction` 交给 LLM，要求只做最小改动并返回完整源码。
- `pkg/agent/tools/drawtools/drawio_ir.go`
  - `completeDrawioIRWithRepair()` 已有「生成 → 校验 → 带错误和上一版内容修复一次 → 再失败报错」结构。
- `pkg/agent/tools/drawtools/prompts.go`
  - `EngineCheatsheet("drawio")` 当前返回旧 IR 速查。
  - 文件中已有一段基础 `cheatDrawio` XML 速查，但没有被 drawio 生成路径使用。
- `pkg/runtimeconfig/runtime_config.go`
  - 运行时配置只有 `Generation`、`Embedding`、`Vision`。
  - `VisionSettings` / `VisionPatch` / `UpdateVision()` / `PublicVisionSettings` 是新增配置域的直接模板。
- `pkg/api/agent/handler.go`
  - 已有 `GET /agent/config`、`PUT /agent/config/generation`、`PUT /agent/config/embedding`、`PUT /agent/config/vision`。
- `pkg/agent/tools/drawtools/register.go`
  - `Deps` 只注入 `DiagramService`，`GenerateSourceTool` 和 `ModifySourceTool` 拿不到 runtime config。
- `pkg/api/agent_runtime_builder.go`
  - 调用 `drawtools.RegisterDrawTools` 时可传入 `r.runtimeConfig`。
- `code-scalpel-v2/lib/agentConfig.ts`
  - 已有 generation / embedding / vision 类型与 update API。
- `code-scalpel-v2/components/tack/ModelsView.tsx`
  - 已有 `EditableConfig` 卡片可复用，当前未展示 diagram 配置。

## 关键路径

生成路径：

1. DrawAgent 外层调用 `generate_diagram_source`。
2. 工具按 `engine` 分支。
3. drawio 当前强制生成 Semantic IR。
4. `diagramir.Layout()` 使用 Graphviz 计算布局。
5. `diagramir.RenderDrawio()` 输出 mxXML。

修改路径：

1. DrawAgent 外层调用 `modify_diagram_source`。
2. drawio 当前尝试从参数或数据库取旧 IR。
3. 如果旧 IR 不存在，LLM 根据修改指令重新生成完整 IR。
4. 新 IR 再经过 Graphviz 重排并渲染，导致局部改样式也可能全图坐标漂移。

配置路径：

1. `runtimeconfig.Store.Effective()` 读取环境默认值并合并数据库持久化配置。
2. `Snapshot.Public()` 返回给 `GET /agent/config`。
3. handler 的 PUT endpoint 调用对应 `Update*()` 并返回 public snapshot。

## 已知问题

- drawio 默认路径与产品决策冲突，仍强制 IR+Graphviz。
- drawio 修改无法保证局部改样式时 XML/坐标稳定。
- `modify_diagram_source` schema 没有表达精确 cell patch 的确定性入口，LLM 只能走自然语言重写。
- drawio direct XML 校验器不存在；如果直接启用通用路径，坏 XML 会直接落盘。
- frontend-v2 无法配置 drawio 路径。

## 影响上下游

- 上游：DrawAgent 外层 prompt 和工具 schema 需要引导 LLM 在精确命中 cell id 时传 `cell_patches`。
- 下游：画布渲染仍消费 `source.final` 中的 drawio mxXML；direct 模式不再返回 `ir`。
- 持久化：`runtime_configs` 表保存新增 diagram 配置；`diagram_sets.ir` 保留给 `ir_graphviz` 模式。
- 前端：TACK 读取 `GET /api/cs/agent/config` 新增字段并 PUT 更新。

## 调试假设

- 如果问题根因是 drawio 修改被迫重新生成 IR，那么给工具提供确定性 `cell_patches` 并绕过 LLM/Graphviz，应使非目标节点 XML 片段逐字节保持不变。
- 如果旧路径被配置保护得当，那么切到 `ir_graphviz` 后，现有 IR 单测应继续通过并返回 `ir` 字段。

