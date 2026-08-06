# 01 需求分析

## 背景

上一切片真实浏览器验证 PathFinder 时，Header 的 Path 按钮没有稳定 `data-testid`，只能按按钮文字定位。后续 Cards 视图要持续对标 UA，PathFinder 还会继续迭代；缺少稳定入口会让症状级验证不稳定。

## 目标

- 给 Header Path 按钮增加稳定 `data-testid="ua-cards-path-button"`。
- 不改变按钮视觉、文案和点击行为。
- 用真实 3000 页面验证该 test id 可打开 PathFinder。

## 影响范围

- `CardsHeader.tsx`
- PathFinder 冒烟验证脚本

## 验收

- `ua-cards-path-button` 存在。
- 点击后 `ua-cards-path-from` 和 `ua-cards-path-to` 出现。
- Console errors 为 0。
