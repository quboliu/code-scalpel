# 现状分析

## 当前布局结构

```
FileBrowserPage
├── 顶部标题栏（固定高度 ~80px）
└── grid [300px | 1fr]
    ├── 左侧文件树 Card（固定 300px 宽）
    └── 右侧内容 Card
        ├── CardHeader（文件路径 + 模式切换）
        └── CardContent
            ├── 代码模式: 代码表格
            └── 分析模式: AnalysisView
                ├── 图谱区（splitPercent% 高）
                ├── 分隔条（8px）
                └── 表格区（flex-1）
```

## 关键样式

- 外层 grid: `xl:grid-cols-[300px_minmax(0,1fr)]`
- 文件树 Card: `flex min-h-0 flex-col overflow-hidden`
- 分析视图分割: `style={{ height: splitPercent + '%' }}`

## 改动点

1. 文件树 Card 需变为可折叠，grid 列宽需动态切换
2. AnalysisView 的图谱/表格区需各自可折叠，分隔条需适配
