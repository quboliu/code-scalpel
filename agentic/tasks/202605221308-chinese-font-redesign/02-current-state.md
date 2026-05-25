# 现状分析

## 1. 当前功能实现位置与代码路径
项目的字体配置主要集中在以下三个文件：
* **Tailwind 配置**：[tailwind.config.js](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/tailwind.config.js#L96-L100)
  在 `theme.extend.fontFamily` 中定义了三个核心字体族：
  * `sans` (无衬线)
  * `mono` (等宽)
  * `serif` (衬线)
* **全局样式**：[globals.css](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/globals.css#L5-L22)
  * 第 6 行：引入了西文衬线字体 Google Font `@import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&display=swap');`
  * 第 14 行：在 `body` 样式中硬编码了默认的 `font-family` 链。
* **根布局引入**：[layout.tsx](file:///home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/src/app/layout.tsx#L2-L10)
  * 引入了 `@fontsource/source-sans-pro` (英文字体) 和 `@fontsource/maple-mono` (英文等宽字体)。

---

## 2. 现有字体链分析

### (1) `font-sans` (无衬线)
```javascript
sans: [
  '"Source Sans Pro"', 
  'ui-sans-serif', 
  'system-ui', 
  'sans-serif', 
  '"Apple Color Emoji"', 
  '"Segoe UI Emoji"', 
  '"Segoe UI Symbol"', 
  '"Noto Color Emoji"'
]
```
* **分析**：
  * 英文优先采用 `Source Sans Pro`。
  * 中文没有显式定义。在 macOS/iOS 上会走 `system-ui` 渲染为 `PingFang SC`；但在部分老旧 Windows 或 Linux 环境下，`system-ui` 的解析不尽人意，可能回退到低质量的宋体或不协调的无衬线体。
  * 缺少对高档中文无衬线体（如思源黑体 `Noto Sans SC` 等）的主动引导。

### (2) `font-serif` (衬线)
```javascript
serif: [
  '"DM Serif Display"', 
  'Georgia', 
  '"Times New Roman"', 
  'serif'
]
```
* **分析**：
  * 仅指定了英文衬线体 `DM Serif Display`。
  * **致命问题**：当应用于包含中文的标题或段落时，中文字符将直接回退到系统最末端的 `serif`（通常 Windows 下是中易宋体 `SimSun`，渲染非常单薄、刺眼；macOS 下是宋体-简 `Songti SC`）。
  * 中英文的字重（Weight）极度不匹配：`DM Serif Display` 极其粗重华丽，而回退的中文宋体（如 `SimSun`）字形单薄，混排视觉效果非常支离破碎。
  * 缺失针对 "Dark Luxury" 主题（奢华暗黑）的高端衬线中文选型。

### (3) `font-mono` (等宽)
```javascript
mono: [
  '"Maple Mono"', 
  '"Source Code Pro"', 
  'ui-monospace', 
  'SFMono-Regular', 
  'monospace'
]
```
* **分析**：
  * 主要指定了英文等宽字体。中文注释将直接回退至系统默认等宽。
  * 中文字符的宽度如果与英文字符（半宽）不能实现完美的 `1:2` 对齐，在代码阅读、表格和对齐输出时会导致缩进错乱。

---

## 3. 已知问题与优化点

1. **中英文视觉割裂**：尤其是 "Dark Luxury"（暗黑奢华）大屏模块中，大标题的英文有非常典雅、粗壮的 `DM Serif Display` 衬线艺术感，但紧随其后的中文标题却以枯燥的系统默认字体渲染，失去了项目的学术与高级质感。
2. **缺乏系统性的中文字体层级设计**：不同的模块在视觉焦点和使用场景上有所差异，目前的全局字体配置过于笼统，缺乏对不同功能区域（如：控制面板 vs 深度分析图谱 vs 代码调试终端）的差异化定制。
3. **回退链不完整**：Windows 系统的 `system-ui` 在中英文混排时的兼容性通常不如显式指定常用字体（如微软雅黑 `Microsoft YaHei`）。
