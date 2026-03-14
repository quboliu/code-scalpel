# 05 修改说明

## 文档信息

- Task ID: `202603101147-observability-scroll-fix`
- 需求标题: 修复可观测性中心页面无法滚动的问题
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改了什么

- 为 observability 页面补上独立纵向滚动容器。
- 保持 dashboard 左侧菜单固定，不回退文件页的滚动修复。

## 2. 为什么这么改

- dashboard 主内容区已经固定高度并 `overflow-hidden`。
- observability 页面没有自己的滚动容器，导致内容被裁切，派生指标和任务分布不可见。

## 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/observability/page.tsx` | 修改 | 为页面主体建立独立滚动容器 |
| `docs/change/202603101147-observability-scroll-fix/*.md` | 新增 | 补齐本次变更闭环文档 |

## 4. 配置 / 接口 / 数据变更

### 4.1 配置变更

- 是否有: 否
- 详情: 无

### 4.2 接口变更

- 是否有: 否
- 详情: 无

### 4.3 数据变更

- 是否有: 否
- 详情: 无

## 5. 风险与回滚

### 5.1 是否需要回滚预案

- 需要，若页面出现双滚动或布局断裂

### 5.2 回滚方式

- 回退 `web/app/src/app/(dashboard)/observability/page.tsx`
- 重建 frontend 容器

## 6. 已知限制

- 本轮未执行浏览器手工滚动验证。

## 7. 交付说明

- 代码是否完成: 是
- 文档是否同步: 是
- 验证是否完成: 部分完成
