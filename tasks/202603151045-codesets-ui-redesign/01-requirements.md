# 需求分析：Codesets 页面 UI 改造

## 需求背景

/codesets 页面当前存在两个问题：
1. 左上角标题仍然显示"项目"，需改为"Codesets"
2. 整体页面布局和配色风格不够美观，需参照 HuggingFace Spaces 页面风格重新设计

## 目标

1. 将页面标题从"项目"改为"Codesets"
2. 参照 HuggingFace Spaces (https://huggingface.co/spaces) 风格重新设计 /codesets 页面

## 非目标

- 不修改其他页面
- 不修改后端 API
- 不修改路由结构

## 设计参考要点（HuggingFace Spaces 风格）

- 干净的白色背景 + 柔和灰色分区
- 卡片带 1px 浅灰边框 + 轻微阴影，hover 时上浮 + 阴影加深
- 圆角 12px
- 统计数字以紧凑行内方式展示，非独立卡片
- 搜索栏带圆角 + 柔和边框
- 标签 / Badge 使用药丸形（pill）设计
- 整体 flat design，干净利落

## 验收标准

1. 页面标题显示"Codesets"而非"项目"
2. 整体视觉风格接近 HuggingFace Spaces
3. 编译通过
