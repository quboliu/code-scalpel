# 现状分析

## 当前页面结构

文件：`web/app/src/app/(dashboard)/codesets/page.tsx`

当前布局：
1. 标题区：h1 "项目" + 副标题 + 新建按钮
2. 统计卡片区：4 个独立 Card 占一行（总数/私有/公开/语言数）
3. 搜索栏
4. 项目卡片网格：lg 2 列，2xl 3 列

## 存在的问题

1. 标题 i18n key `projects.title` 值为"项目"
2. 统计区用 4 个独立 Card 显得臃肿
3. 项目卡片 hover 效果仅改背景色，缺乏层次感
4. 整体缺少 HuggingFace 风格的轻盈感
