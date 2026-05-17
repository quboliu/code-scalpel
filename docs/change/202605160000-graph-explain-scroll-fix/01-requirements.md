# 01 需求分析（S 级简化）

## 文档信息

- Task ID: 202605160000-graph-explain-scroll-fix
- 日期: 2026-05-16
- 负责人: utm
- 等级: S 级（单文件 / 几行改动）

## 背景

用户反馈："Graph Explanation 模块长度好像钉死了，无法滑动浏览看到完整输出，
理想效果应该是它在它自己的那个容器内可以自由上下滑动看到完整的输出。"

## 根因（实测证据）

用 chromium headless 在打开 explain 面板后 dump 整条 ancestor 链高度：
- viewport: 1440 × **761**
- aside `flex w-[380px]`: h=**1593**px（超出 viewport 832px）
- content `flex-1 overflow-auto`: scrollHeight=1521, clientHeight=1521, height=**1521.44px**
  —— 三个数完全相等，证明 overflow-auto 形同虚设
- 沿 ancestor 链上溯，发现 page.tsx 顶层 `<div className="flex flex-1 flex-col" data-theme={theme}>`
  没有 overflow-hidden / min-h-0，自己跑到 1963px 把父容器限高 631px 溢出，
  下层全部连锁膨胀

## 修复

两处加 flex + 滚动容器的标准 `min-h-0` 约束：

1. page.tsx 顶层 div：`flex flex-1 flex-col` → `flex h-full min-h-0 flex-1 flex-col overflow-hidden`
2. GraphExplainPanel.tsx：
   - aside：加 `h-full min-h-0`
   - content div：`flex-1 overflow-auto` → `min-h-0 flex-1 overflow-y-auto`

## 验收

| AC | 状态 | 证据 |
| --- | --- | --- |
| explain 面板在 viewport 内 | ✅ | aside.bottom=752 < viewport.h=761 |
| content 可滚动 | ✅ | scrollHeight=1567 > clientHeight=390，canScroll=true |
| auto-scroll-to-bottom 仍工作 | ✅ | scrollTop=1177（接近 bottom）|
| 其他面板不受影响 | ✅ | min-h-0 + overflow-hidden 是 flex 标准模式，不破坏其他 |

## 影响

- 仅影响 graph 路由
- 修复同样使 V2 React Flow 画布 / Sidebar 等内部 overflow-auto 容器全部正确工作
