# 03 方案设计

## 文档信息

- Task ID: 202606060048-homepage-redesign
- 需求标题: 首页重设计前端复刻与部署 (v2 Surgical Atlas)
- 日期: 2026-06-06
- 负责人: Antigravity

## 1. 设计目标

利用 Next.js, React 和 Tailwind CSS，以最高还原度前端复刻 v2 版首页的 4 张设计图。确保在 3002 (或 Next.js 默认运行端口) 下能成功预览，并且保持亮色风格与工业精密感。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| 方案 A | 在 `web/app/src/components/home-v2/` 下创建子组件，并在 `src/app/page.tsx` 中做完全替换，保留多语言骨架。 | 结构化清晰，开发不影响原有工程核心代码；可以高内聚实现 4 个 Section；保留 i18n 逻辑。 | 需要编写大量自定义的精细样式（如 3D 折叠和正交折线图）。 | **是 (采用)** |
| 方案 B | 用一整张切好的大图直接贴在首页，加上简单的锚点。 | 开发极快。 | 无法体现网页交互、悬浮卡片、文字缩放、仪表盘图表等动态细节，无法通过“一模一样还原”的最终验收。 | **否** |

## 3. 最终方案

### 3.1 方案说明

- 采用 **方案 A**。
- 我们将在 `web/app/src/components/home-v2/` 目录下创建以下组件：
  1. `V2Navbar.tsx`: 高保真专有导航条。
  2. `HeroSection.tsx`: 包含巨型文字标题与带有猩红切痕 Code Knowledge Atlas 的 SVG 星图。
  3. `MapSection.tsx`: Subway 地图风格的代码知识图谱浏览器窗口（交互式，点击可展示 callers/callees 信息）。
  4. `AnatomySection.tsx`: 代码被猩红切线精准割开，并运用 CSS 3D 呈现 AST、调用图和数据流的层级堆叠效果；下方包含 Understand/Evaluate/Generate 三立柱卡片。
  5. `CapabilitiesSection.tsx`: 展示硬指标、重叠文档卡片与可观测仪表盘小图表，以及底部的 Analyze your repo 终极 CTA 按钮。
- 所有文字采用极紧字距（`-0.05em`），排版干净考究。
- 将 `web/app/src/app/page.tsx` 修改为全新 v2 首页的入口。

### 3.2 选择理由

- 使用组件化开发，能够确保各 Section 的逻辑高内聚、易于调试。
- 只有使用 React + SVG + CSS 动画，才能完美复现设计图中描述的高精细交互（如点击详情、仪表盘微动效、解剖图 3D 层叠）。

## 4. 实施切片（Vertical Slices）

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 骨架与专有 Navbar 搭建 | AFK | — | US-1 | 在 page.tsx 中引入新骨架，检查基础布局和 Navbar |
| S-2 | HeroSection 模块高保真开发 | AFK | S-1 | US-1 | 检查猩红切割切口和 SVG 知识星图效果 |
| S-3 | MapSection 模块 Subway 图谱开发 | AFK | S-2 | US-2 | 交互测试：点击节点是否能高亮并更新右侧面板数据 |
| S-4 | AnatomySection 3D 代码解剖开发 | AFK | S-3 | US-3 | 检查代码块切割和 3D 层叠堆叠的几何投影及立柱卡片 |
| S-5 | CapabilitiesSection 仪表盘及 CTA | AFK | S-4 | US-4 | 检查大数字指标、可观测图表以及底部的 CTA 按钮 |
| S-6 | 整体联调与 Puppeteer 冒烟门禁 | AFK | S-5 | — | 本地构建 Next.js，使用脚本或手动检测 console errors 与还原度 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码 | `web/app/src/app/page.tsx` | 重构为 v2 首页的渲染入口 |
| 代码 | 新增 `web/app/src/components/home-v2/` 目录 | 包含 `HeroSection`、`MapSection`、`AnatomySection`、`CapabilitiesSection` 等组件 |
| 配置 | 无 | 无需改动全局 Tailwind 配置，全部使用原生 CSS / inline 类 |
| 部署 | Next.js dev 启动 | 本地运行 Next.js 验证页面 |
| 文档 | 任务交付文档 | 更新任务目录下的 delivery 与 verification 文档 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无

### 6.2 数据结构变更

- 无

### 6.3 配置变更

- 无

## 7. 兼容性影响

- 向后兼容: 本次只修改落地页，其余子页面全部无影响。
- 前端兼容: 完美契合主流桌面端浏览器。
- 数据兼容: 无影响。
- 部署兼容: 沿用 Next.js 的常规启动流程。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 3D 层叠效果在某些低端浏览器中渲染异常 | 视觉扭曲 | 采用高保真扁平倾斜作为后备方案，配合 transform-style 保证平滑过渡 | 渲染的层叠倾角与阴影 |
| SVG 正交连接线过于死板 | 缺乏科技感 | 适当添加蓝绿微光效果与 hover 虚线连线流动动画 | 页面操作卡顿感 |

## 9. 回滚方案

### 9.1 回滚条件

- 若用户觉得 v2 效果不合适需要完全重写或退回到原有首页。

### 9.2 回滚步骤

1. 使用 `git checkout -- web/app/src/app/page.tsx` 恢复原有的 page 入口。
2. 彻底删除 `web/app/src/components/home-v2/` 目录。
3. 重启前端服务。

### 9.3 回滚影响

- 瞬间恢复到旧版，无任何数据库和后端服务影响。

## 10. 验证方案

### 10.1 构建验证

- 运行 `npm run build` 或 `next build` 确保 Next.js 前端编译通过，无类型和构建错误。

### 10.2 测试验证

- 本地启动 dev 并运行基本的渲染测试，确认 HTML 结构。

### 10.3 冒烟验证

- 检查控制台（Console）是否有 Error 或 Warning。
- 针对四个 Section 依次进行视觉自检。

## 11. 设计结论

- 是否可实施: 是
- 实施边界: 仅在前端 `web/app` 项目中进行修改。
- 需补充事项: 无
