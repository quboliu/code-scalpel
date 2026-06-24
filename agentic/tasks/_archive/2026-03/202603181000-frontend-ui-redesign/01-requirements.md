# 需求分析：前端页面全面重新设计

## 需求背景

Code Scalpel 是一个语义代码分析平台，当前前端使用 Next.js 14 + React 18 + Tailwind CSS + Radix UI (shadcn) 构建。用户希望对所有前端页面及交互进行全面重新设计，提升视觉品质、交互体验和专业感。

## 目标

1. **视觉升级**：重新设计整体视觉风格，从 HuggingFace 模仿风格转为独立的、专业的开发者工具视觉体系
2. **交互优化**：改善页面间导航流程、操作反馈、加载状态等交互细节
3. **信息架构**：优化页面布局和信息层级，提升信息密度和可读性
4. **一致性**：统一所有页面的设计语言、组件使用和交互模式
5. **响应式**：确保移动端和桌面端都有良好体验

## 非目标

- 不涉及后端 API 改动
- 不涉及功能新增或删减
- 不涉及数据库结构变更
- 不改变技术栈（仍使用 Next.js + Tailwind + shadcn）

## 涉及页面清单

### 认证相关
- `/` — 首页/Landing Page
- `/login` — 登录页
- `/register` — 注册页

### 项目管理（Codesets）
- `/codesets` — 项目列表
- `/codesets/new` — 创建项目
- `/codesets/[id]` — 项目概览
- `/codesets/[id]/upload` — 上传源码
- `/codesets/[id]/graph` — 知识图谱可视化
- `/codesets/[id]/graph/catalog` — 实体目录
- `/codesets/[id]/files` — 文件浏览器
- `/codesets/[id]/qa` — 问答与查询
- `/codesets/[id]/profile` — 性能分析
- `/codesets/[id]/studio` — 生成工作台
- `/codesets/[id]/studio/runs/[runId]` — 运行详情
- `/codesets/[id]/studio/artifacts/[artifactId]` — 产出物详情

### 任务管理（Tasks）
- `/tasks` — 任务总览
- `/tasks/jobs` — 分析任务
- `/tasks/generation` — 生成任务
- `/tasks/services` — 服务状态

### 知识图谱数据库（Graph DB）
- `/graph-db` — 图谱入口
- `/graph-db/[codesetId]/explorer` — 图谱浏览
- `/graph-db/[codesetId]/catalog` — 实体目录
- `/graph-db/[codesetId]/query` — Cypher 查询
- `/graph-db/[codesetId]/qa` — 问答
- `/graph-db/[codesetId]/insights` — 洞察
- `/graph-db/[codesetId]/analysis` — 分析详情

### 模板管理
- `/doc-templates` — 文档模板
- `/doc-templates/[templateId]` — 模板详情
- `/graph-templates` — 图表模板
- `/graph-templates/[templateId]` — 模板详情

## 输入输出

- **输入**：当前前端代码、用户反馈、UI/UX 最佳实践
- **输出**：全新的页面设计方案和实现代码

## 影响范围

- `web/app/src/app/` 下所有页面文件
- `web/app/src/components/` 下所有组件文件
- `web/app/src/app/globals.css` 全局样式
- `web/app/tailwind.config.js` Tailwind 配置
- `web/app/src/lib/i18n.tsx` 可能需要新增翻译键

## 约束条件

1. 保持 Next.js 14 App Router 架构不变
2. 保持 shadcn/Radix UI 组件库不变
3. 保持 Tailwind CSS 作为样式方案
4. 保持所有现有 API 调用和数据流不变
5. 保持双语 (EN/ZH) 支持
6. 保持现有路由结构不变

## 风险点

- 大规模前端改动可能引入回归 Bug
- 国际化文本可能需要调整
- 自定义组件（如图谱可视化）改动需谨慎

## 验收标准

1. 所有页面视觉风格统一、专业
2. 交互流畅、反馈及时
3. 响应式布局正常工作
4. 双语切换正常
5. 所有现有功能保持可用
6. 编译无错误
