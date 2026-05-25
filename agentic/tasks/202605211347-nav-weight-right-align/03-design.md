# 方案设计

## 文档信息

- Task ID: 202605211347-nav-weight-right-align
- 日期: 2026-05-21

## 候选方案对比

### 方案 A: 继续小幅增加 margin

优点:

- 风险小。

缺点:

- 用户已经明确认为 20px 不够，继续小幅调整意义不大。

结论: 不采用。

### 方案 B: 新增一个假的搜索框推开菜单

优点:

- 视觉最接近 Hugging Face 截图。

缺点:

- 当前没有全局搜索能力，放一个不可用的搜索框会误导用户。

结论: 不采用。

### 方案 C: 使用响应式大左边距模拟搜索区占位，同时加粗字体

优点:

- 不新增假功能。
- 能形成 Hugging Face 截图中“菜单从更右侧开始”的结构感。
- 改动范围小，适合当前验证节奏。

缺点:

- 不是逐像素复制 Hugging Face，因为缺少真实搜索框。

结论: 采用。

## 最终方案

1. Dashboard `TopNavbar`:
   - 品牌从 `text-base font-normal leading-6` 改为 `text-lg font-bold leading-7`。
   - 菜单从 `font-normal` 改为 `font-semibold`。
   - 菜单组从 `ml-5` 改为响应式右移:
     - `lg:ml-8`
     - `xl:ml-64`
     - `2xl:ml-72`
   - 保持 16px / 24px 菜单字号。
2. Mobile 菜单:
   - 同步使用 `font-semibold`，保持触摸布局不变。
3. 首页公开顶栏:
   - 品牌改为 `text-lg font-bold leading-7`。
   - 菜单改为 `font-semibold`。

## 变更点清单

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`

## 兼容性影响

- 不改变路由、API、鉴权和数据结构。
- `xl` 以上宽度菜单会明显右移；`lg` 宽度只小幅右移，避免挤压。

## 回滚方案

- 恢复本次 className 变更。
- 重新构建并重启 3002。

## 验证方案

- `npm run build`
- 重启 3002。
- Puppeteer 登录并访问 `/codesets`。
- 读取 `header nav` 与品牌 computed style。
- 截图确认菜单不再停留在左侧区域。

