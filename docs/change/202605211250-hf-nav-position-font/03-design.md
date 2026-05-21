# 方案设计

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
- 日期: 2026-05-21

## 候选方案对比

### 方案 A: 继续保留加粗，只右移菜单

优点:

- 改动小。

缺点:

- 不满足“完全照搬人家的字体粗细、字体大小设置”。

结论: 不采用。

### 方案 B: 原样搬 Hugging Face x 坐标

优点:

- 坐标高度一致。

缺点:

- Hugging Face 顶栏有搜索框，本项目没有同样结构，原样搬会造成大面积空洞。
- 会挤压右侧语言和用户菜单。

结论: 不采用。

### 方案 C: 照搬字体参数，按结构右移菜单组

优点:

- 字体大小和粗细与 Hugging Face 顶栏一致。
- 菜单组整体右移，但不破坏本项目现有右侧工具区。
- 改动范围小，可快速验证。

缺点:

- 位置不是 Hugging Face x 坐标的逐像素复制。

结论: 采用。

## 最终方案

1. Dashboard 顶栏:
   - `Code Scalpel`: 改为 `text-base font-normal leading-6 text-black`。
   - 顶级菜单普通项与 active 项: 改为 `text-base font-normal leading-6 text-black`。
   - 菜单链接左右 padding 调为 `px-2`，贴近 Hugging Face 的 `px-2`。
   - 菜单组增加 `ml-5`，整体右移 20px。
   - 保留 active 背景提示，但不再通过字重强化 active 字体。
2. 首页公开顶栏:
   - `Code Scalpel`: 改为 `text-base font-normal leading-6 text-black`。
   - 菜单: 改为 `text-base font-normal leading-6 text-black`。
3. 不改全局 Source Sans Pro 字体栈。

## 变更点清单

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `docs/change/202605211250-hf-nav-position-font/*`

## 兼容性影响

- 不改变路由、权限、API 和数据结构。
- 去掉菜单字重差异后，active 仍通过背景保留识别。
- 菜单右移 20px 仅影响大屏横向布局；移动端菜单不需要右移。

## 回滚方案

- 恢复 `top-navbar.tsx` 和 `page.tsx` 中本次 className 变更。
- 停止并重启 3002 预览服务。

## 验证方案

- `npm run build`
- 重启 `npm run dev -- -H 0.0.0.0 -p 3002`
- Chromium 访问首页和登录后的 `/codesets`。
- 读取 computed style，确认品牌和顶级菜单为 16px / 24px / 400。
- 截图确认 dashboard 菜单整体右移。

