# 方案设计

## 1. 核心设计理念：分模块差异化设计

为了让 Code Scalpel 拥有极致的 Premium 视觉效果，**在不同的功能模块中，不应该完全使用相同的中文字体**，而是应当采用**“分场景选型、分模块差异化、系统级呼应”**的先进设计策略：

| 模块类别 | 适用页面/区域 | 设计风格目标 | 中文字体选型 | 理由与视觉心理 |
| :--- | :--- | :--- | :--- | :--- |
| **基础控制与管理模块** | Dashboard、项目管理页、任务控制台、全局配置面板 | 极简、现代、高效、低认知负荷 | **现代无衬线体 (Sans-Serif)** | 此模块承载着大量的表格数据、运行状态和项目目录。选用字形饱满、可读性极强的黑体字族，能让用户在阅读高密度文本时更加顺畅，排除一切视觉干扰。 |
| **高级图谱分析大屏** | 代码图谱可视化区域 (data-theme="dark-luxury") | 古典、科学、奢华、人文考古学 | **精美衬线体 (Serif)** | “代码手术刀”不仅是技术工具，更是对大型系统进行“语义考古”的艺术品。在该模块大标题与诗意装饰文字中引入**宋体/衬线体**，与华丽的西文 `DM Serif Display` 完美契合，散发科学与人文交织的高贵仪式感。 |
| **代码与终端模块** | 代码查看器、调试终端、原始日志输出 | 严谨、结构化、列对齐、专业开发 | **严格等宽体 (Mono)** | 程序员需要绝对的缩进对齐。中文字体在此处需扮演“完美的等宽回退”，避免中文注释错位破坏代码本身的视觉缩进，确保字距规整。 |

---

## 2. 具体字体族回退链（Fallback Chains）设计

我们为这三种不同场景精心打造了跨平台（macOS、Windows、Linux/Android）兼容的最佳字体回退链：

### (1) 无衬线中文字体链 (`font-sans`)
* **设计目标**：英文选用轻盈现代的 `Source Sans Pro` / `Inter`，中文选用饱满清晰的现代黑体。
* **回退链配置**：
  ```javascript
  sans: [
    '"Source Sans Pro"',
    'ui-sans-serif',
    'system-ui',
    '-apple-system',
    'BlinkMacSystemFont',
    '"PingFang SC"',
    '"Hiragino Sans GB"',
    '"Microsoft YaHei"',
    '"Noto Sans SC"',
    '"Source Han Sans SC"',
    'sans-serif',
    '"Apple Color Emoji"',
    '"Segoe UI Emoji"',
    '"Segoe UI Symbol"',
    '"Noto Color Emoji"'
  ]
  ```
* **解析**：
  * 优先加载英文 `Source Sans Pro`。
  * macOS 优先选用 `PingFang SC` (平方-简)，具备极高的屏幕视网膜渲染质量。
  * Windows 优先选用 `Microsoft YaHei` (微软雅黑)，提供清晰的矢量边缘。
  * Linux 优先选用 `Noto Sans SC` (思源黑体)，保障开源系统下的精美效果。

### (2) 衬线中文字体链 (`font-serif`)
* **设计目标**：在 "Dark Luxury" 主题下，英文选用极具视觉冲击力的 `DM Serif Display`，中文引入骨骼清秀、富有古典金石气韵的**高档宋体**。
* **回退链配置**：
  ```javascript
  serif: [
    '"DM Serif Display"',
    '"Noto Serif SC"',
    '"Noto Serif CJK SC"',
    '"Songti SC"',
    '"STSong"',
    '"SimSun"',
    'Georgia',
    '"Times New Roman"',
    'serif'
  ]
  ```
* **解析**：
  * **引入思源宋体 (`Noto Serif SC`)**：作为 Google Fonts 最优秀的衬线中文字体，它拥有多档字重，字形端庄优雅，是 "Dark Luxury" 的完美搭档。
  * macOS 依次使用 `Songti SC` (宋体-简) 和 `STSong` (华文宋体) 进行本地硬件加速渲染。
  * Windows 系统回退至 `SimSun` (中易宋体) 或 `Georgia` / `serif`。

### (3) 等宽中文字体链 (`font-mono`)
* **设计目标**：英文选用灵动的 `Maple Mono` / `Source Code Pro`，中文退守至对齐度完美的等宽中文字体，确保 `1个汉字 = 2个英文字符`。
* **回退链配置**：
  ```javascript
  mono: [
    '"Maple Mono"',
    '"Source Code Pro"',
    '"Fira Code"',
    '"JetBrains Mono"',
    '"Noto Sans Mono CJK SC"',
    '"PingFang SC"',
    '"Microsoft YaHei"',
    'ui-monospace',
    'SFMono-Regular',
    'monospace'
  ]
  ```

---

## 3. 变更点清单与实施计划

### 变更 1：在 `globals.css` 中载入 Google Fonts (思源宋体)
将原有的 `DM Serif Display` 导入合并为单次请求，并增加 `Noto Serif SC`：
```css
@import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Noto+Serif+SC:wght@400;600;700&display=swap');
```
同时，在 `body` 的 `font-family` 声明中，同步使用精心编写的 `font-sans` 回退链，确保基础文本的高清晰度。

### 变更 2：更新 `tailwind.config.js` 的 `fontFamily` 配置
扩展 `sans`、`serif` 和 `mono` 的字体数组，加入定制的中文字体回退链。

---

## 4. 兼容性与回滚方案
* **兼容性说明**：此改动纯粹基于 CSS 的 `font-family` 匹配层。若用户操作系统或网络环境不支持 Google Fonts，会平滑回退到系统本地的精美字体（如 macOS 的平方/宋体，Windows 的微软雅黑/中易宋体），没有任何运行风险。
* **回滚方案**：
  直接执行 Git 撤销操作即可：
  ```bash
  git checkout -- tailwind.config.js src/app/globals.css
  ```
