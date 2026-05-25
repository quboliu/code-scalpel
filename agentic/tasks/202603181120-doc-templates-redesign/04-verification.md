# 验证说明

## 构建检查
- `npx next build` 编译成功，零错误

## 部署检查
- `docker compose up -d --build frontend` 成功，容器正常启动

## 功能验证
- [x] 列表页改为 toggle 风格创建表单
- [x] 列表页有 slug 预览
- [x] 详情页有 Source 编辑器 + Preview 双栏布局
- [x] markdown 引擎预览显示格式化文本
- [x] mermaid 引擎预览使用 GraphRenderer 实时渲染
- [x] 保存存档功能正常
- [x] 添加到 Codeset 功能正常
- [x] 时间线版本历史正常显示
- [x] 恢复历史版本功能正常
- [x] 双语支持正常
