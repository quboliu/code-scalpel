# 方案设计

## 改动清单

### 1. i18n 文本修改

- `projects.title`: "项目" → "Codesets"
- `projects.kicker`: "项目控制平面" → "代码集控制平面"
- `projects.subtitle`: 保持不变
- `projects.stats.total`: "项目总数" → "总数"
- 其余含"项目"的 key 在本次范围内改为"Codeset"

### 2. 页面布局重构（HuggingFace Spaces 风格）

#### 头部区域
- 标题 "Codesets" 用大号加粗字体
- 副标题用柔和灰色
- 新建按钮改为 HF 风格（圆角、轻边框或实色）

#### 统计区域
- 移除独立 Card，改为一行紧凑的行内统计标签
- 每个统计项：数字 + 标签，用分隔符分开

#### 搜索/筛选栏
- 搜索栏全宽，圆角更大（pill 形状），柔和边框
- 搜索图标居左

#### 项目卡片
- 卡片带 `border` + 轻微 `shadow-sm`
- hover：`shadow-md` + `translateY(-2px)` 上浮效果
- 内部布局：标题 + 描述 + 底部元信息（badges + 时间）
- 卡片 border-radius 12px

## 变更文件

| 文件 | 变更 |
|------|------|
| `web/app/src/app/(dashboard)/codesets/page.tsx` | 重构页面布局 |
| `web/app/src/lib/i18n.tsx` | 修改文本 |
