# 202603110950-dashboard-auth-deeplink-fix-20260311 方案设计

## 候选方案对比

### 方案一：在 layout 中增加本地 `authResolved` 门槛

做法：

- layout 挂载后异步执行 `checkAuth()`
- 在该调用完成前，不根据 `isAuthenticated` 做跳转
- 只显示 loading

优点：

- 改动最小
- 不影响 store 对外接口

缺点：

- layout 内部多一层状态控制

### 方案二：在 store 中增加全局 `authChecked` 状态

做法：

- `useAuthStore` 维护一次性鉴权校验完成标记
- layout 和其它页面统一依赖该状态

优点：

- 状态语义更完整

缺点：

- 变更面更大
- 需要谨慎处理 persist 和初始化行为

## 最终方案与选择理由

采用方案一。

原因：

- 当前问题集中在 dashboard layout 的冷加载竞态
- 不需要扩大到全局 store 设计
- 可用最小修改修复真实缺陷

## 变更点清单

- 在 `layout.tsx` 中增加鉴权检查完成状态
- 在 `checkAuth()` 完成前显示 loading，不执行重定向
- 仅在鉴权检查完成且仍未登录时跳转 `/login`

## 接口/数据结构/配置变更

- 接口变更：无
- 数据结构变更：无
- 配置变更：无

## 兼容性影响

- 对已登录用户，深链接冷加载体验改善
- 对未登录用户，行为保持不变

## 回滚方案

- 回滚 `layout.tsx` 的鉴权门槛逻辑即可

## 验证方案

1. 前端构建通过
2. 已登录会话直接打开 `/projects/<id>/studio`，确认不跳转
3. 未登录会话打开同一路径，确认跳转 `/login`
4. 站内正常导航仍可用
