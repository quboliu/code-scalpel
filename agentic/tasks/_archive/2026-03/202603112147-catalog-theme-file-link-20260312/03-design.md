# 方案设计

## 1. 目录页面主题切换

- 增加 `catalogTheme` 状态（dark/light），默认 light
- 偏好保存到 `localStorage['catalog.theme']`
- 所有硬编码暗色类名改为条件表达式，根据 theme 选择暗色或浅色类
- 在 header 区域添加 Sun/Moon 图标切换按钮

## 2. 文件浏览器行号定位

- 文件浏览器新增 `line` 查询参数
- 每行 `<tr>` 添加 `id="L{lineNo}"`
- 当 `line` 参数存在时：
  - 内容加载完成后滚动到对应行
  - 高亮该行背景色
- URL 格式：`/projects/{id}/files?path={filePath}&line={lineNo}`

## 3. 目录页面文件链接

- 表格中的文件列改为 `<Link>` 组件
- 目标 URL：`/projects/{id}/files?path={file}&line={start_line}`
- 实体关系面板中的文件也同样可点击
- 文件路径中可能包含 `:行号` 后缀（如 `pkg/auth/handler.go:42:6`），需要提取纯路径

## 变更点清单

| 文件 | 变更 |
|------|------|
| `catalog/page.tsx` | 主题切换 + 文件链接 |
| `files/page.tsx` | 支持 line 参数 + 行高亮 + 滚动 |
