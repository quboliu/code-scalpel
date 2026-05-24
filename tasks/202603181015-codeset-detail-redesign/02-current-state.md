# 现状分析

## 当前页面结构

```
Layout (layout.tsx):
├── 面包屑：Codesets > 项目名
├── Tab 导航：Overview | Upload | Graph | Files | Q&A | Profile | Studio
└── 子页面内容

Overview (page.tsx):
├── 项目标题 + 描述 + Badge (语言/可见性/来源类型)
├── 4 个统计卡片 (成功/运行/失败/总数)
├── 7 个操作卡片 (上传/分析/图谱/问答/文件/性能/工作台)
└── 活动时间线 (任务列表)
```

## 已知问题

1. **操作卡片过多 (7 个)**：占据大量空间，视觉重复，每个卡片样式相同没有优先级区分
2. **统计卡片过于基础**：仅显示数字，缺乏视觉层次和状态指示
3. **Tab 导航朴素**：简单的 bg-muted 切换，没有图标，缺乏视觉引导
4. **信息密度低**：大量留白，布局松散
5. **时间线缺乏视觉层级**：Job 状态颜色较弱，时间线没有竖线连接
6. **分析选项 (algorithm/stdlib) 嵌在操作卡片内**：不够醒目

## 关键代码路径

- `layout.tsx`：面包屑 + Tab 导航，useQuery 获取项目信息
- `page.tsx`：useQuery 获取项目+任务列表，useMutation 触发分析
- 依赖组件：Card, Badge, Button, Skeleton, Separator
- 工具函数：formatDate, getStatusColor
