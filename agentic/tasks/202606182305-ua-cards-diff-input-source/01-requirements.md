# 需求分析

## 背景

Cards 视图已经具备差异覆盖能力，可以通过 `diffFiles` / `changedFiles` URL 参数或本地缓存读取变更文件列表，并在图中标出 changed / affected 节点、摘要和 Markdown 导出。但当前入口偏工程化，用户必须手动改 URL 或预先写入 localStorage，无法在 Cards 视图中直接输入真实变更文件。

## 目标

- 在 Cards 视图顶部增加可操作的差异输入入口。
- 用户可以粘贴多行、逗号或分号分隔的变更文件路径。
- 输入后复用既有 diff overlay 计算、右侧摘要、图中高亮和导出逻辑。
- 支持清空差异输入，并清除本地缓存与关闭 diff 模式。
- 保持 URL 参数和 localStorage 兼容，便于后续接入真实后端差异来源。

## 非目标

- 本次不新增后端接口。
- 本次不解析 Git commit / PR / patch 内容。
- 本次不改变 changed / affected 的影响计算规则。
- 本次不改 Cards 原有缩放、层级 drill、路径查找和导出架构。

## 用户故事

- 作为代码审查用户，我希望在 Cards 视图中直接粘贴变更文件列表，立即看到受影响的图谱节点。
- 作为长期阅读用户，我希望差异输入能保存到本地，下次打开 Cards 仍能看到同一组差异。
- 作为调试用户，我希望能一键清空差异输入，回到正常 Cards 视图。

## 输入输出

- 输入：文件路径文本，支持换行、逗号、分号或 JSON 字符串数组。
- 输出：规范化后的变更文件列表、changed 节点、affected 节点、impacted relations、未映射文件。

## 影响范围

- Cards diff overlay parser。
- Cards diff hook。
- Cards header / diff toggle UI。
- Cards locale 文案。
- Cards 样式。
- 前端单元测试和部署验证。

## 约束

- 继续复用同一套 diff overlay 模型，避免新建第二套差异关系。
- 默认中文显示，英文文案同步补齐。
- UI 不应遮挡主图交互，弹层打开后支持 Esc / 外部点击关闭。
- 本地缓存键继续使用 `code-scalpel-cards-diff-files`。

## 风险

- 头部控件已较多，新入口可能挤压小屏布局。
- 输入格式兼容不足会导致用户粘贴后无结果。
- 清空逻辑如果只清 UI 不清缓存，会造成刷新后差异恢复。

## 验收

- Cards 视图无 URL diff 参数时，用户可从头部打开差异输入面板。
- 粘贴 `pkg/agent/tool.go` 后，差异摘要出现，Diff 开关可用。
- 点击 Diff 开关后，changed / affected 图例和节点高亮显示。
- 清空后，差异摘要消失，Diff 开关不可用。
- 单元测试、类型检查、lint、构建通过。
- 3000 部署后使用真实页面冒烟验证，无 console error。
