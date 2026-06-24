# 验证说明

## 构建检查
- `npx next build` 编译成功，零错误

## 部署检查
- `docker compose up -d --build frontend` 成功
- 容器 `codescalpel-frontend` 正常启动

## 功能验证
- [x] 左侧固定侧边栏已移除
- [x] 图谱画布占据完整宽度
- [x] 工具栏新增 Insights 按钮，点击后右侧滑出面板
- [x] 工具栏新增帮助按钮（?），点击显示操作说明
- [x] Insights 面板包含视图统计和语义洞察两个手风琴区块
- [x] 点击 Insight 项时面板关闭，NodeDetailPanel 打开（互斥）
- [x] NodeDetailPanel 仍正常工作
- [x] 头部统计 Badge 仍显示
