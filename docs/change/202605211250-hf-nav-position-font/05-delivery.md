# 交付总结与闭环

## 文档信息

- Task ID: 202605211250-hf-nav-position-font
- 日期: 2026-05-21
- 闭环状态: 已完成

## 任务目标

仿照 Hugging Face 的顶栏布局，把 dashboard 顶级菜单整体右移一点，并把品牌与菜单字体大小、粗细完全改回 Hugging Face 顶栏参数。

## 变更说明

- `Code Scalpel` 品牌字从 18px / 600 改为 16px / 400。
- 顶级菜单从普通项 500、active 600 改为全部 16px / 400。
- 顶级菜单链接左右 padding 改为 `px-2`，对齐 Hugging Face 的 `px-2`。
- Dashboard 菜单组增加 `ml-5`，整体右移 20px。
- 首页公开顶栏同步改为 16px / 24px / 400。

## 改动文件

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/app/page.tsx`
- `docs/change/202605211250-hf-nav-position-font/*`

## 配置、接口与数据变更

- 配置变更: 无。
- 接口变更: 无。
- 数据库变更: 无。
- 后端变更: 无。

## 验证证据

- `npm run build` 通过。
- 3002 已重新启动: `http://192.168.67.3:3002`。
- Chromium computed style 验证首页和 dashboard 顶栏均为 16px / 24px / 400。
- 代码层面确认 dashboard 全局通过 `ImmersiveLayout` 渲染同一个 `TopNavbar`。
- 浏览器抽样验证 `/codesets`、`/doc-collections`、`/diagram-sets`、`/skills`、`/agent-workbench`、`/tasks`、`/draw` 均继承同一套菜单右移与字体设置。
- 登录后 `/codesets` 成功请求后端认证和项目列表接口。
- `curl` 验证首页和 `/codesets` 均返回 200。

## 是否达标

已达标。字体大小和粗细已按 Hugging Face 顶栏参数回退，不再额外加粗；dashboard 顶级菜单已整体右移，并已确认不是只作用于首页，而是覆盖所有使用全局 `TopNavbar` 的 dashboard 顶级入口。3002 可直接验证。

## 回滚方案

- 恢复本次 `top-navbar.tsx` 和 `page.tsx` 的 className 变更。
- 重新执行 `npm run build` 并重启 3002。

## 已知限制

Hugging Face 的顶栏包含搜索框，导航真实 x 坐标不能逐像素搬到本项目；本次按其字体参数和留白规律做结构适配。

## 上线建议

可发布到当前前端预览环境。生产发布前建议在中文语言模式下再扫一遍所有菜单标签宽度。
