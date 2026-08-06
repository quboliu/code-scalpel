# 部署与验证

## 构建检查

- Go 编译 `go build ./...`：通过
- TypeScript + Next.js 构建（Docker build frontend）：通过
- Docker server + frontend 镜像构建：成功

## 部署

- `docker compose up -d server frontend`：两个容器重新创建并启动成功
- 前端 HTTP 200

## 功能验证

| 验证项 | 结果 |
|--------|------|
| Go 编译通过 | 通过 |
| TypeScript 编译通过（含在 Docker build 中） | 通过 |
| Docker 镜像构建成功 | 通过 |
| 前端页面可访问 | 通过（HTTP 200） |
| ViewMode 从 code/graph 改为 code/analysis | 通过 |
| maxExternal 从 50 提高到 200 | 通过 |

## 待浏览器验证项

以下需要在浏览器中手动验证：

1. 选中文件后，「代码」「分析」切换按钮正常显示
2. 点击「分析」→ 上方图谱 + 下方表格布局正确
3. 拖动分隔条可调整图谱/表格比例
4. 节点表分内部/外部标签页，数据全量
5. 勾选/取消节点 → 图谱同步更新
6. 点击图谱节点 → 表中对应行滚动高亮
7. 重置按钮恢复默认选择
8. 边表全量显示
9. 筛选功能正常
