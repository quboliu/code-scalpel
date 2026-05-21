# 方案设计

## 文档信息

- Task ID: 202605211042-homepage-logo-refresh
- 日期: 2026-05-21

## 候选方案对比

### 方案 A: 只把顶栏 Logo 链接改成 `/`

优点:

- 改动最小。

缺点:

- 首页仍是旧版，不足以承担默认入口。
- 登录 / 注册成功后仍会进入旧默认页。
- Logo 视觉问题没有解决。

结论: 不采用。

### 方案 B: 新增 `/home`，保留 `/` 和 `/codesets` 行为

优点:

- 不影响现有根路径。

缺点:

- 用户明确要求“默认进入首页”，额外 `/home` 会增加概念。
- 左上角 Logo 回 `/home` 与用户直觉的根路径首页不一致。

结论: 不采用。

### 方案 C: 重构 `/` 为正式首页，并统一 Logo / 登录注册落点

优点:

- 符合“默认进入首页”的产品语义。
- 顶栏 Logo 行为清晰。
- 能同步解决首页、Logo、登录注册跳转三个体验断点。
- 不影响 `/codesets` 作为工作区业务页继续存在。

缺点:

- 改动涉及多个前端文件，需要完整验证。

结论: 采用。

## 最终方案

重构 `app/page.tsx` 为新的产品首页。首页采用白底、高留白、轻量导航、真实工作台预览和下方能力入口露出，借鉴 Hugging Face 的结构但使用 Code Scalpel 自己的产品语言。

将工作区顶栏 Logo 链接从 `/codesets` 改为 `/`。登录和注册成功后跳转 `/`，让首页成为统一默认落点。首页中根据认证状态提供“打开工作区 / 开始使用 / 登录”等明确入口。

替换 `Logo` 组件为明亮的“语义切片 + 图谱节点”标识：用柔和暖黄、青绿、蓝色表现代码分析、知识图谱和智能工作台，避免黑底。同步更新 favicon。

## 变更点清单

- `web/app/src/app/page.tsx`
  - 重构首页布局、文案和产品预览。
  - 增加登录态感知，已登录用户可直接进入 `/codesets`。
  - 保留中英文切换。

- `web/app/src/components/layout/top-navbar.tsx`
  - 左上角 Logo 链接改为 `/`。
  - Logo 外观改为直接展示新 SVG，不再套黑底。

- `web/app/src/components/layout/logo.tsx`
  - 替换为明亮多色 SVG。
  - 支持小尺寸显示。

- `web/app/src/app/login/page.tsx`
  - 登录成功跳转 `/`。
  - 登录页 Logo 外层改为浅色品牌容器或直接展示新 Logo。

- `web/app/src/app/register/page.tsx`
  - 注册成功跳转 `/`。
  - 注册页 Logo 外层改为浅色品牌容器或直接展示新 Logo。

- `web/app/public/favicon.svg`
  - 替换为与新 Logo 一致的浅色版本。

- `web/app/src/lib/i18n.tsx`
  - 更新首页相关中英文文案。

- `docs/change/202605211042-homepage-logo-refresh/logo-prompt.md`
  - 记录 GPT-image-2 Logo 生成提示词。

## 接口 / 数据结构 / 配置变更

- 无后端接口变更。
- 无数据库结构变更。
- 无部署配置变更。
- 前端路由语义调整:
  - `/` 是正式首页。
  - `/codesets` 仍是登录后代码集列表页。

## 兼容性影响

- 旧书签 `/codesets` 仍可访问。
- 未登录访问 `/codesets` 仍会被现有逻辑引导到登录页。
- 登录和注册成功后不再直接进入 `/assistant` 或 `/codesets`，而是先到首页；首页提供进入工作区的 CTA。

## Logo 方向

Logo 关键词:

- 语义代码切片
- 知识图谱节点
- 清新的工程工具
- 明亮、干净、有空间感
- 避免黑底、重金属、赛博暗黑

图形构成:

- 中心使用抽象的精密切片 / 手术刀负形，但不做具象刀具。
- 两侧使用 2-3 个图谱节点和连线表达知识图谱。
- 颜色使用暖黄、青绿、蓝色和少量石墨灰。
- 适配 16px favicon 和 32px 导航尺寸。

## 回滚方案

- 将 `top-navbar.tsx` Logo 链接恢复为 `/codesets`。
- 将 `login/page.tsx` 和 `register/page.tsx` 跳转恢复原值。
- 恢复旧 `logo.tsx` 与 `favicon.svg`。
- 恢复旧 `app/page.tsx` 和 i18n 文案。

## 验证方案

- 执行前端构建或至少执行 `npm run build`。
- 使用浏览器截图验证：
  - `/` 展示新首页。
  - 登录后 `/codesets` 顶栏 Logo 点击目标为 `/`。
  - `/login` 和 `/register` Logo 显示不再黑底。
- 如可用，执行静态截图或手动浏览器验证。
- 检查 `rg` 确认顶栏 Logo 不再链接 `/codesets`。
