# 方案设计

## 文档信息

- Task ID: 202605212201-home-dashboard-visual-unification
- 日期: 2026-05-21

## 候选方案对比

### 方案 A: 修改首页去适配 dashboard

优点:

- dashboard 改动少。

缺点:

- 与用户要求相反，用户明确要求以主页为准。

结论: 不采用。

### 方案 B: 只改 `/codesets`

优点:

- 改动小。

缺点:

- 用户要求全局调整，其他功能页仍会割裂。

结论: 不采用。

### 方案 C: 修改 dashboard 全局布局与顶栏

优点:

- 通过 `ImmersiveLayout` 和 `TopNavbar` 一次性覆盖所有功能页。
- 与用户“全局调整”的要求一致。
- 不影响业务逻辑。

缺点:

- 所有 dashboard 页面背景都会变化，需要验证核心入口。

结论: 采用。

## 最终方案

1. `TopNavbar`:
   - 顶栏背景从 `bg-white` 改为 `bg-[#fbfbf8]/90 backdrop-blur-md`。
   - 顶栏边框从 `border-border/50` 改为 `border-black/[0.06]`。
   - 移除白色顶栏阴影，改为与首页同样的平直边界。
   - 品牌和菜单字体保持首页参数: 品牌 18px / 700，菜单 16px / 600。
2. `ImmersiveLayout`:
   - 非沉浸 dashboard 外层背景从 `bg-gray-50/50` 改为 `bg-[#fbfbf8] text-[#151714]`。
   - 沉浸模式外层背景也改为 `bg-[#fbfbf8]`，让全局底色一致；全屏图/编辑器内部仍可由页面自身覆盖。
3. 验证:
   - `npm run build`。
   - 重启 3002。
   - 浏览器访问首页和 `/codesets`，分别读取背景和顶栏 computed style。
   - 切换中文模式后验证 `/codesets` 顶栏文字。

## 变更点清单

- `web/app/src/components/layout/top-navbar.tsx`
- `web/app/src/components/layout/immersive-mode.tsx`
- `docs/change/202605212201-home-dashboard-visual-unification/*`

## 兼容性影响

- 不改变菜单项、路由或权限。
- 不改变 API 调用。
- 中文模式下菜单文字较长，需要以浏览器截图和 computed style 验证。

## 回滚方案

- 恢复 `TopNavbar` 和 `ImmersiveLayout` 的 className。
- 重新执行构建并重启 3002。

## 验证方案

- `npm run build`
- `npm run dev -- -H 0.0.0.0 -p 3002`
- Chromium 访问 `/`、`/codesets` 英文模式、`/codesets` 中文模式。
- 记录截图和 computed style。

