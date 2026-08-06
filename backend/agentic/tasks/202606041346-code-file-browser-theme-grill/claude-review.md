# Claude Review 记录

## Review 结论

Claude 对当前方案的总体结论是：**需修订后实施**。方向、范围和风险识别被认可，但实现约束需要写得更明确，否则容易出现 Monaco 默认主题闪回、选区/焦点仍残留 VS Code 蓝、状态栏浅底白字不可读、以及其他 Monaco surface 被运行时全局 theme 影响等问题。

## 必须采纳

- Monaco 自定义主题必须在 `beforeMount` 注册，不能放在 `onMount`。
- `--fb-*` 外壳 CSS 变量与 Monaco `defineTheme.colors` 是两套系统，必须分别列出并手工对齐色值。
- 必须完整替换 `--fb-bg-status`、`--fb-border-focus`、`--fb-indicator`、`--fb-drop-indicator`、`--fb-bg-selection`、`--fb-bg-ctx-hover` 等 VS Code 蓝来源。
- 状态栏改中性 surface 时必须同步调整 `--fb-text-status`，确保 light/dark 可读。
- `MonacoViewer` 只能通过 `theme` prop 应用专属主题，禁止裸调全局 `monaco.editor.setTheme()`。
- 验证必须包含其他 Monaco surface 的运行时截图，证明 Draw、Skill editor、Markdown source editor 没被全局 theme 污染。

## 已修订

- `03-design.md` 已补充 `beforeMount` 注册、`defineTheme.colors` 覆盖清单、蓝色替换清单、status bar 对比联动、minimap 开关语义、低饱和 token rules 和其他 Monaco 运行时截图回归。
- `01-requirements.md` 已将截图级验收和主题持久化补为 AC。

