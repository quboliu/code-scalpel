# 验证说明

## 构建验证

```
$ npx next build
# 编译通过，所有页面构建成功
```

## 视觉改动验证

### 1. 标题文本
- `projects.title` 已从"项目"改为"Codesets"
- `projects.kicker` 已从"项目控制平面"改为"代码集控制平面"
- 相关 stats 标签已简化

### 2. HuggingFace Spaces 风格对标

| 设计元素 | HuggingFace 参考 | 本次实现 |
|----------|-----------------|---------|
| 标题 | 大号粗体 + 行内副标题 | `text-[28px] font-extrabold` + 行内灰色副标题 |
| 统计 | 行内紧凑数字 | 移除独立 Card，改为 `font-bold` 数字 + 灰色标签用 · 分隔 |
| 搜索栏 | 圆角 pill + 柔和边框 | `rounded-full` + `bg-muted/40` + focus ring |
| 卡片边框 | 1px 浅灰 | `border-border/70` |
| 卡片阴影 | 轻微 → hover 加深 | `shadow-[0_1px_3px]` → hover `shadow-[0_4px_12px]` |
| 卡片 hover | 上浮效果 | `hover:-translate-y-0.5` |
| 卡片圆角 | 12px | `rounded-xl` (12px) |
| 卡片内分割线 | badges 与 metadata 间有分割 | `border-t border-border/40 pt-3` |
| 整体风格 | Flat design, 干净利落 | 一致 |
