# 部署与验证

## 构建检查

- TypeScript 编译（Docker build frontend）：通过
- Docker frontend 镜像构建：成功

## 部署

- `docker compose up -d frontend`：容器重新创建并启动成功

## 功能验证

| 验证项 | 结果 |
|--------|------|
| TypeScript 编译通过 | 通过 |
| Docker 镜像构建成功 | 通过 |
| 前端页面可访问 | 通过 |

## 待浏览器验证项

1. 文件树左侧 CardHeader 出现折叠按钮（PanelLeftClose 图标）
2. 点击折叠 → 文件树变为 40px 窄条，显示竖排"文件树"文字和展开按钮
3. 点击展开 → 恢复 300px 完整文件树
4. 内容区自动占满剩余宽度
5. 分析模式下图谱区标题栏出现折叠按钮（ChevronUp）
6. 点击折叠图谱 → 图谱缩为 32px 标题栏，表格占满
7. 分析模式下表格区标题栏出现折叠按钮（ChevronDown）
8. 点击折叠表格 → 表格缩为 32px 标题栏，图谱占满
9. 不允许同时折叠图谱和表格（展开一个自动取消另一个的折叠）
10. 拖动分隔条仅在两者都展开时显示
11. 折叠/展开有平滑过渡动画（transition-all duration-200）
