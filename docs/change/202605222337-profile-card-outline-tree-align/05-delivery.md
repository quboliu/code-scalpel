# 交付总结与闭环

## 文档信息

- Task ID: `202605222337-profile-card-outline-tree-align`
- 日期: 2026-05-22

## 改了什么

1. 将 Profile Card Outline 从 flat list 迁移为树形目录。
2. 新增 heading 树构建逻辑：
   - `OutlineNode`
   - `buildOutlineTree`
   - `findActiveAncestorIds`
   - `isActiveBranch`
3. 为有子节点的目录项增加展开/收起箭头。
4. 为层级增加竖向导线。
5. active 项改为参考截图方向的灰色块，不再使用黄色边框、彩色线或 ring。
6. 滚动定位到隐藏子节点时，会自动展开其祖先分支，避免 active 项不可见。

## 为什么这么改

用户明确指出不是做最小实现，而是“最标准的迁移和对齐”。参考截图中的 Outline 是树形文档目录，而不是简单缩进列表。因此本次按树形组件迁移，而不是继续调 className。

## 改动文件

- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx`
- `docs/change/202605222337-profile-card-outline-tree-align/*`

## 配置、接口与数据变更

- 无 API 变更。
- 无数据库变更。
- 无配置变更。
- 无新增依赖。

## 验收结果

| 验收项 | 结果 |
| --- | --- |
| 树形导线 | ✅ 已实现 |
| 展开/收起箭头 | ✅ 已实现 |
| 灰色 active 块 | ✅ 已实现 |
| 无黄色边框/彩色线/ring | ✅ 已验证 |
| 点击折叠可用 | ✅ 链接数从 14 变 1 |
| 构建通过 | ✅ `npm run build` |
| Docker 3000 部署 | ✅ 已部署 |
| 目标页截图验证 | ✅ `/tmp/profile-card-outline-tree-align-desktop.png` |

## 回滚预案

如树形目录仍不符合预期，可回滚本次 commit，恢复上一版简化 Outline。后端、数据库和配置无需回滚。

## 闭环结论

本任务已完成标准迁移：Profile Card Outline 已对齐参考截图的树形文档导航方向，并通过构建、部署和目标页面截图验证。
