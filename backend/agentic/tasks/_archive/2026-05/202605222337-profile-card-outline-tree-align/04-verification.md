# 部署与验证

## 文档信息

- Task ID: `202605222337-profile-card-outline-tree-align`
- 日期: 2026-05-22

## 构建与检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| 补丁空白检查 | `git diff --check` | ✅ 通过 |
| 前端生产构建 | `npm run build` | ✅ 通过 |

本次主要是 UI 结构迁移，没有新增独立 helper 文件；树构建 helper 位于页面局部，已通过 TypeScript 构建检查。

## Docker 部署

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- ✅ `codescalpel-frontend` 已重新构建并启动在 `3000`。
- ✅ `codescalpel-server` 因 compose 依赖被重建/重启，服务启动正常。
- ✅ `curl` 访问目标页返回 `200`。

## 浏览器症状级验证

目标页面：

```text
http://192.168.67.3:3000/codesets/d90cc154-53cc-4693-809b-94d201f26af0
```

截图文件：

```text
/tmp/profile-card-outline-tree-align-desktop.png
```

Puppeteer 验证结果：

| 项目 | 结果 |
| --- | --- |
| Outline 存在 | ✅ |
| 展开按钮数量 | `4` |
| 初始目录链接数量 | `14` |
| 树形导线存在 | ✅ |
| active 项文本 | `Gin Web Framework 深度画像分析报告` |
| active 项背景 | `rgb(243, 244, 246)` |
| active 项左边框宽度 | `0px` |
| active 项 box-shadow | `none` |
| active 项包含 `border-primary` | `false` |
| active 项包含 `ring-border` | `false` |
| 第一层折叠后链接数量 | `1` |
| 第一层折叠后 `aria-expanded` | `false` |
| Console 错误 | `0` |

## 视觉对齐结论

对照用户截图，本次已迁移到相同方向的树形文档目录设计：

1. 由 flat list 改为树形目录。
2. 增加层级竖线。
3. 增加展开/收起箭头。
4. active 项使用灰色背景块，不使用黄色边框或彩色线。
5. 目录文本权重按层级区分，扫描体验更接近参考图。

## 已知限制

1. Profile Card 当前左侧栏宽度仍沿用旧版 `lg:w-64`，没有为了 Outline 单独加宽。
2. 本次只迁移 Profile Card Outline，不影响其它页面的目录样式。
