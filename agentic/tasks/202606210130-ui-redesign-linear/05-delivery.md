# 05 交付总结与闭环

## 任务目标

接手被中途打断的 Code Scalpel 全站 UI 重设计（Linear 方向），在 worktree `feat/ui-redesign-linear` 内继续完成、独立部署到 `:3011` 供用户验收。

## 设计语言定位（一句话）

纯白工作区 + 中性冷灰阶 + 单一靛蓝强调色（#5E6AD2）、1px 细边框、紧凑高密度、键盘优先（⌘K 命令面板）、克制阴影——对标 Linear 的工程师工具美学，仅亮色。

## 变更说明

### 沿用并接入上一轮的设计系统骨架
- 上一轮已建：Inter 字体、靛蓝 token、`brand-50..900` 色阶、Linear 阴影、`.linear-card/.linear-row/.kbd-light/.nav-item` utility、命令面板组件（未接入）。

### 本轮新增/修改（呈现层）
- **外壳**：`(dashboard)/layout.tsx` 接入 `CommandPaletteProvider`（全站 ⌘K 生效）；`top-navbar.tsx` Linear 化（h-14、靛蓝 active pill、⌘K 触发 pill、头像 amber→靛蓝、border-border + backdrop-blur；主导航右对齐让开 Cody 栖木）。
- **认证页**：`login`/`register` 去 amber 渐变底、prefill hint 与链接改靛蓝、卡片 `rounded-[12px]` + `shadow-linear-md`。
- **landing**：amber→靛蓝、能力胶囊靛蓝、module 卡 `hf-card`、descriptor 冷渐变。
- **核心内容页（3 个 sonnet subagent 并行）**：codeset detail / analysis / insights、codesets list / market / skills、tasks 全家 / files 外层 chrome——token 化、清除装饰暖色（保留语义状态色）、收紧圆角与密度、靛蓝 active/选中。
- graph deck.gl 渲染未动（黑盒），仅 chrome 继承浅色。

### 涉及文件（呈现层，未碰数据层）
设计系统：`tailwind.config.js`、`globals.css`、`ui/button.tsx`、`ui/card.tsx`、`i18n.tsx`；外壳：`top-navbar.tsx`、`(dashboard)/layout.tsx`、新增 `layout/command-palette.tsx`；页面：`page.tsx`、`login/page.tsx`、`register/page.tsx`、`codesets/page.tsx`、`codesets/[id]/{page,_components,layout,analysis,insights}`、`market/*`、`skills/*`、`tasks/*`、`tasks layout`。

## 闭环验收

- ✅ build 零报错（local + docker，两轮）。
- ✅ 部署 `:3011`（网络 `csui_csui`），curl 200，真实后端 8085 真实数据。
- ✅ 12 核心页 + draw + 命令面板 puppeteer 截图渲染正确、真实数据加载。
- ✅ **console error 总数 = 0**（14 个测点）。
- ✅ navbar / 命令面板几何量测正确（无 fixed 退化、无错位）。
- ✅ 命令面板 ⌘K 可唤起、分组、键盘导航——Linear 标志交互成立。
- ✅ 不丢功能（仅改呈现层，路由/数据/交互对等）。
- ✅ 无暖色基调泄漏（装饰暖色已清除；语义状态色与品牌资产保留）。
- ✅ 红线全程遵守：未碰主站、未跑 compose、共用后端只读、仅亮色、未改数据层、graph 当黑盒。

## 已知项 / 未尽项

- 品牌橙色 wordmark 与绿色鹦鹉吉祥物为品牌资产，按规保留（非基调暖色）。
- 其余约 48 页通过设计系统自动继承新风格，未逐页深做（符合 BRIEF：保证可用不破版即可）；workbench/doc、tack 子页、diagram-sets 等仅 token 继承，未深度重做。
- 未 push（按 BRIEF 要求，仅 worktree commit）。

## 访问地址

http://localhost:3011 （demo: admin@codescalpel.local / Admin123456!）
