# 现状分析：前端页面与交互

## 技术栈

| 层级 | 技术 |
|------|------|
| 框架 | Next.js 14.2 (App Router) |
| UI 库 | React 18.3.1 |
| 组件库 | Radix UI (shadcn/ui 风格) |
| 样式 | Tailwind CSS + CSS 变量 |
| 状态管理 | Zustand (认证) + TanStack React Query (服务端状态) |
| 图表 | AntV G6 5.0+ (图谱)、Mermaid、Graphviz、D2、PlantUML |
| 国际化 | 自定义 React Context + localStorage |
| 字体 | Inter (正文) + Maple Mono (代码) |

## 当前设计风格

### 配色方案
- **主色**：HSL(47, 100%, 56%) — 仿 HuggingFace 的暖黄色
- **背景**：纯白 (0 0% 100%)
- **前景**：深灰 (220 15% 16%)
- **次要色**：浅灰 (220 14% 96%)
- **破坏性**：红色 (0 72% 51%)
- **边框**：淡灰 (220 13% 90%)

### 已知问题

1. **视觉同质化**：整体风格高度模仿 HuggingFace，缺乏产品独立辨识度
2. **信息密度不均**：部分页面（如项目概览）信息密度低，大量留白；部分页面（如图谱页）信息过载
3. **导航层级复杂**：顶部导航 + 项目内 Tab + 图谱内工具栏，三层导航容易迷失
4. **移动端适配不足**：图谱可视化、文件浏览器等核心页面在小屏设备上体验差
5. **加载状态单一**：大部分页面使用简单 Spinner，缺乏骨架屏等优化
6. **暗色模式缺失**：CSS 变量预留了 dark 模式但未实现
7. **表单交互粗糙**：表单验证仅在提交时触发，缺乏实时反馈
8. **组件样式不一致**：部分页面直接使用 Tailwind 类名，部分使用 shadcn 组件，风格不统一

## 关键代码路径

### 页面结构
```
web/app/src/app/
├── layout.tsx              — 根 Layout (字体、Provider)
├── page.tsx                — Landing Page
├── providers.tsx           — QueryClient + I18n + Tooltip
├── globals.css             — 全局样式 + CSS 变量
├── login/page.tsx          — 登录
├── register/page.tsx       — 注册
└── (dashboard)/
    ├── layout.tsx          — 认证守卫 + TopNavbar
    ├── codesets/           — 项目管理 (7 个页面)
    ├── graph-db/           — 图谱数据库 (7 个页面)
    ├── tasks/              — 任务管理 (4 个页面)
    ├── doc-templates/      — 文档模板 (2 个页面)
    └── graph-templates/    — 图表模板 (2 个页面)
```

### 组件结构
```
web/app/src/components/
├── ui/                     — 14 个基础 UI 组件 (button, card, badge, input 等)
├── layout/                 — 导航栏、Logo
├── graph-renderer/         — 图表渲染器 (Mermaid/Graphviz/D2/PlantUML)
└── templates/              — 模板列表组件
```

### 数据流
```
页面 → useQuery/useMutation → api.ts → fetch → 后端 API
                                          ↓
                          Zustand (auth) / React Query Cache
```

## 各页面现状摘要

| 页面 | 现状 | 主要问题 |
|------|------|----------|
| Landing | 仿 HuggingFace 卡片式布局 | 缺乏产品特色 |
| 登录/注册 | 居中卡片表单 | 样式简陋 |
| 项目列表 | 卡片网格 + 搜索 | 信息密度低 |
| 项目概览 | 统计卡片 + 操作卡片 | 卡片过多，层级不清 |
| 上传 | 拖拽上传 + 步骤流 | 流程尚可 |
| 图谱可视化 | G6 画布 + 6 面板 | 面板过多，信息过载 |
| 文件浏览器 | 树形 + 代码查看 | 功能完整但样式粗糙 |
| Q&A | 聊天 + 查询控制台 | 交互尚可 |
| 性能分析 | 上传 + 热点表格 | 功能简单 |
| Studio | 模板绑定 + 编辑器 | 布局拥挤 |
| 任务管理 | 统计卡片 + 子页面 | 信息组织松散 |
| 图谱 DB | Explorer + Catalog + Query | 功能全但体验分散 |
| 模板管理 | 列表 + 创建表单 | 样式基础 |

## 可能受影响的上下游

- **API 客户端** (`src/lib/api.ts`)：不需要改动
- **状态管理** (`src/stores/`)：不需要改动
- **国际化** (`src/lib/i18n.tsx`)：可能需要新增翻译键
- **图谱组件** (`graph/_components/`)：需要视觉调整但保持功能
