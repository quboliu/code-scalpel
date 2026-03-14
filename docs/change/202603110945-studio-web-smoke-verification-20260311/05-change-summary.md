# 202603110945-studio-web-smoke-verification-20260311 修改说明

## 改了什么

- 新增一组中文文档，记录 Studio 页面级冒烟验证结果。
- 使用无头 Chromium 实际登录 Web，验证 Studio 页面总览、报告、活动等关键视图。

## 为什么这么改

- 前一轮只验证了 API 主链路，本轮需要补上页面层的真实渲染证据。
- 通过浏览器内验证，可以区分“API 可用”与“Studio 真正可操作”之间的差异。

## 改动了哪些文件

- `docs/change/202603110945-studio-web-smoke-verification-20260311/01-requirements.md`
- `docs/change/202603110945-studio-web-smoke-verification-20260311/02-current-state.md`
- `docs/change/202603110945-studio-web-smoke-verification-20260311/03-design.md`
- `docs/change/202603110945-studio-web-smoke-verification-20260311/04-verification.md`
- `docs/change/202603110945-studio-web-smoke-verification-20260311/05-change-summary.md`
- `docs/change/202603110945-studio-web-smoke-verification-20260311/06-closure.md`

## 是否有配置变更/接口变更/数据变更

- 配置变更：无
- 接口变更：无
- 数据变更：无新增业务数据，仅产生本地临时页面抓取文件

## 是否需要回滚预案

- 不涉及代码回滚
- 如需清理临时浏览器痕迹，可删除 `.tmp/studio-smoke`

## 已知限制

- 本次没有引入正式 e2e 测试框架，仍属于手工脚本式页面冒烟
- 活动页默认停留在 `v2` 产物，未在页面上进一步确认 `v1` feedback 列表展示
- 已观察到深链接硬导航会回到 `/login` 的风险
