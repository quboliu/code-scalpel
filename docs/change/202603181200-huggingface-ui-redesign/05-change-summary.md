# 修改说明

## 改了什么

以 HuggingFace 为参照风格，全面重设计前端 UI 的设计系统、核心组件和主要页面。

## 改动文件

| 文件 | 说明 |
|------|------|
| `globals.css` | 精调 HSL 配色、新增 hf-gradient-bar / hf-card / hf-section-title 工具类 |
| `tailwind.config.js` | 新增 shadow-hf / shadow-hf-hover / shadow-hf-lg 阴影系统 |
| `button.tsx` | 圆角 rounded-xl→rounded-lg、cursor-pointer、hover 用 brightness |
| `card.tsx` | 使用 shadow-hf、边框 border-border/60 |
| `badge.tsx` | 配色微调，secondary 改为 gray-100/gray-700 |
| `top-navbar.tsx` | 高度 12→14、白底、Logo 改为黄色渐变 |
| `page.tsx` (Landing) | 全新布局：渐变 Hero + 能力卡片(渐变图标) + 流程步骤 + 平台指标 |
| `login/page.tsx` | 渐变背景 + 居中 Logo + 卡片式表单 + amber 配色 |
| `register/page.tsx` | 与登录页统一风格 |
| `(dashboard)/layout.tsx` | 背景改为 gray-50/50 |
| `codesets/page.tsx` | 卡片阴影改用 shadow-hf 系列 |
