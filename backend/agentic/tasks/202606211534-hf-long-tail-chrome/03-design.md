# 03 方案设计

## 文档信息

- Task ID: 202606211534-hf-long-tail-chrome
- 需求标题: Code Scalpel 长尾页面 HF chrome 轻量统一
- 日期: 2026-06-21
- 负责人: Codex

## 1. 设计目标

- 将指定长尾页面的外壳统一到 HF 风格：亮底、细黑边、紧凑密度、黑 primary、无金色主题。
- 保持所有数据调用、编辑器、画布、预览、SSE streaming 与 i18n。
- 只在简单信息页做 full-HF；在编辑/控制台页面只改 chrome。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只改页面级 header、loading、empty、card/button 类名，不重构核心组件 | 风险低，符合“借皮不借骨” | 个别深层旧样式仍会存在 | 采用 |
| B | 全面替换旧 UI 原语和编辑/控制台布局 | 视觉最彻底 | 极易破坏编辑器、canvas、streaming 与尺寸行为 | 不采用 |
| C | 修改全局 UI 组件或 Tailwind token | 覆盖广 | 会影响未列出页面，违反约束 | 不采用 |

## 3. 最终方案

### 3.1 方案说明

- 简单信息页：
  - `workbench/page.tsx` 使用 `PageHeader`、`EmptyState`、`CardSkeleton`、`Tag` 和 HF 卡片样式完整收敛。
  - `workbench/code/page.tsx` 改为 HF 空态占位。
- 编辑器/画布页：
  - `workbench/doc/page.tsx` 只改加载、错误、无文档空态、保存徽标。
  - `DocWorkbenchShell` 只改顶栏、菜单、发布按钮、AI rail 外框和状态提示；保留 `DocCanvas`、`DocAiRail`、chat hook。
  - `workbench/draw/page.tsx` 路由包装保持；改 `DrawShell` 和 layout toolbar 的按钮/状态/chrome；保留 `CanvasArea` 的核心渲染分发与 engine adapter。
- codeset 长尾页：
  - run/artifact/decks 页面改 header/loading/empty/card/tabs/buttons。
  - agent run console 只改配置卡、预览卡、步骤状态和结果容器；保留 SSE `startStream` 与 `GraphRenderer`/`MarkdownView`。

### 3.2 选择理由

- 用户明确要求“chrome-only unless simple info page”，该方案可最大限度降低编辑器与 streaming 风险。
- 共享 `hf/` 组件现有能力足够，不需要扩展设计系统 API。
- 不改全局组件，避免影响未列出页面。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | Workbench home/code full-HF 与 doc/draw chrome | AFK | — | US-1, US-2, US-4 | 静态检查页面仍调用原 API/核心组件 |
| S-2 | codeset run/artifact/decks 详情 chrome | AFK | — | US-1, US-3, US-4 | 静态检查数据/mutation/下载/反馈入口保留 |
| S-3 | agent run console chrome | AFK | — | US-1, US-2, US-3, US-4 | 静态检查 `api.agent.stream`、状态更新与预览渲染未改 |
| S-4 | 文档闭环与命令记录 | AFK | S-1/S-2/S-3 | US-3 | `git diff --check` 与交付文档 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 页面 chrome 样式收敛 | 使用 HF 组件和 Tailwind 类名替换旧外壳 |
| 代码（模块/接口级） | 去金处理 | 将琥珀/黄色主题提示改为中性或黑/红点状态 |
| 接口 | 无 | API 不变 |
| 配置 | 无 | 配置不变 |
| 部署 | 无 | 部署脚本不变 |
| 文档 | 任务过程文档 | 按仓库流程落盘 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无。
- 请求: 无。
- 响应: 无。
- 兼容性: 完全兼容。

### 6.2 数据结构变更

- 无。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是，不改 API 和数据。
- 前端兼容: 保留原路由、状态和核心组件。
- 数据兼容: 无数据迁移。
- 部署兼容: 无部署变更。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 编辑器或 canvas 尺寸受外层样式影响 | 重交互页面不可用 | 保持 `h-full/min-h-0/flex` 核心布局，不重排核心区域 | Reviewer screenshot 与交互冒烟 |
| streaming 控制台被重构破坏 | agent run 状态丢失 | 不改 `startStream`、event switch、状态字段 | 运行页 SSE 输出 |
| 去金误删语义状态 | 状态识别变差 | 成功/失败保留 emerald/destructive，未发布变更用红点/中性文字 | 页面状态 badge |
| 未跑 build | 类型错误延后 | 只做小范围静态改动，执行 `git diff --check` | Reviewer build |

## 9. 回滚方案

### 9.1 回滚条件

- Reviewer build/typecheck 失败。
- 页面截图显示编辑器、canvas、streaming console 被遮挡或无法操作。
- 核心按钮或数据入口丢失。

### 9.2 回滚步骤

1. 通过 git revert 或手动回退本任务改动文件。
2. 保留任务文档中的失败原因。
3. 针对失败页面拆更小 chrome-only 任务重做。

### 9.3 回滚影响

- 仅恢复视觉外壳，不影响服务端或数据。

## 10. 验证方案

### 10.1 构建验证

- 按用户要求不运行 `npm`/build。

### 10.2 测试验证

- 不运行自动测试；本任务仅做静态复核。

### 10.3 冒烟验证

- 静态确认核心组件和关键函数仍存在：
  - `DocWorkbenchShell`、`DocCanvas`、`DocAiRail`
  - `DrawShell`、`CanvasArea`、`GraphRenderer`
  - `api.agent.stream`
  - feedback/revision/download/run mutation

### 10.4 监控观察点

- Reviewer 后续 screenshot 中关注 header、toolbar、tabs、empty/loading、按钮颜色，以及 editor/canvas/streaming 是否正常。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只改指定页面和直接承载其 chrome 的局部组件。
- 需补充事项: 无。
