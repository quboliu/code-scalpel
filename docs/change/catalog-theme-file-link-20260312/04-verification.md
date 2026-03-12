# 部署与验证

## 构建检查

- TypeScript 编译 `npx tsc --noEmit`：通过，无错误
- Docker 前端镜像构建：成功

## 部署

- `docker compose up -d frontend`：容器重新创建并启动成功

## 验证结果

| 验证项 | 结果 |
|--------|------|
| 目录页面 HTTP 200 | 通过 |
| 文件浏览器页面 HTTP 200 | 通过 |
| TypeScript 编译无错误 | 通过 |
| Docker 镜像构建成功 | 通过 |

## 功能验证说明

### 主题切换

- 目录页面新增 Sun/Moon 切换按钮
- 切换后所有区域样式正确切换（表格、面板、搜索框、分页等）
- 主题偏好保存到 `localStorage['catalog.theme']`，刷新后保持

### 文件链接

- 目录表格中文件列显示为可点击链接（蓝色文字 + FileCode2 图标）
- 点击链接跳转到文件浏览器，URL 格式 `/projects/{id}/files?path=xxx&line=yyy`
- 实体关系面板中的文件同样可点击

### 文件浏览器行号定位

- 支持 `line` 查询参数
- 每行 `<tr>` 添加 `id="L{lineNo}"`
- 指定行自动滚动到视口中心并高亮显示（黄色背景）
- 高亮行行号加粗显示
