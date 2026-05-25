# 202603110945-studio-web-smoke-verification-20260311 闭环说明

## 需求是否完成

已完成。

本次已通过真实浏览器会话完成 Studio 页面级冒烟，并确认页面能够消费前一轮 API 验证生成的数据。

## 验收项是否逐条满足

### 1. 能否登录并进入 Studio 页面

已满足。

- 登录成功进入 `/projects`
- 通过站内点击成功进入项目 Studio 页面

### 2. 页面是否展示模板、运行记录、artifact 与 lineage

已满足。

- 页面展示模板 `Workspace Verification Template`
- 页面展示两次 runs 与两个 artifact 版本
- 页面展示 `修订链路`，并标明当前位置 `2/2`

### 3. 页面是否展示 report / workflow / evidence

已满足。

- 报告标签页显示 `证据覆盖`、`使用的数据源`、`报告正文`
- 正文包含 revision parent artifact 与检索证据文件

### 4. 页面是否展示 feedback / revision 操作区

已满足。

- 活动标签页显示反馈表单与创建修订表单
- 当前选中 `v2` 时反馈数为 `0`，与 API 数据一致

### 5. 是否存在页面级遗留问题

已满足且发现问题。

- 站内点击路径可用
- 深链接硬导航存在登录态丢失/守卫竞态风险

## 验证证据

- 页面抓取文件：
  - `.tmp/studio-smoke/studio-overview.html`
  - `.tmp/studio-smoke/studio-activity-v1.html`
  - `.tmp/studio-smoke/studio-page.html`
- 关键页面路径：
  - `/login`
  - `/projects`
  - `/projects/96eab938-68c1-464a-a415-389cb6777742`
  - `/projects/96eab938-68c1-464a-a415-389cb6777742/studio`
- 关键页面文案：
  - `知识生成工作台`
  - `Workspace Verification Template`
  - `修订链路`
  - `执行步骤快照`
  - `证据覆盖`
  - `创建修订`

## 遗留问题

- 已登录会话下使用整页硬导航访问项目深链接，会回到 `/login`
- 这很可能意味着 `web/app/src/app/(dashboard)/layout.tsx` 的 `checkAuth` 与重定向逻辑存在冷启动竞态
- 页面级自动化仍未固化为正式测试脚本

## 上线建议/是否可发布

可以继续推进，但不建议忽略深链接问题。

- 从站内使用路径看，Studio 已具备可用性
- 在正式发布前，建议优先修复深链接登录态问题，否则刷新页面或分享深链可能影响使用体验

## 后续待办

- 修复 dashboard 冷加载时的鉴权守卫竞态
- 为 Studio 主路径补一套可重复执行的浏览器自动化 smoke
- 页面上补测 `v1` feedback 列表可视化展示
