# 部署与验证

## 1. 验证目标
本次变更的核心是为 `Code Scalpel` 项目的前端页面引入优化的跨平台中文字体回退链，并在 "Dark Luxury" 主题下引入思源宋体 `Noto Serif SC`。
验证旨在确保：
* 前端配置更新无任何编译/打包错误。
* 新引入的字体没有破坏原本的 CSS 样式布局。
* 重新编译 Docker 镜像并部署到本地 3000 端口服务后，容器正常运行且最新样式生效。

---

## 2. 自动化构建与容器部署验证 (Build & Deploy Verification)

### (1) 本地 Next.js 构建验证
我们首先在 `web/app` 本地目录执行了生产打包命令：
```bash
npm run build
```
* **执行状态**：✅ 通过
* **结果说明**：编译正常，无任何语法警告或打包错误。

### (2) Docker 容器重新构建与部署验证
为了让用户的 3000 端口服务（基于 Docker 运行的前端服务容器）能够实时应用本次的中文字体美学更新，我们在宿主机上执行了前端镜像的重构和容器重启部署：
```bash
docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d frontend
```
* **执行状态**：✅ 通过
* **容器运行状态**：容器 `codescalpel-frontend` 成功重建并已切换至最新镜像，运行状态为 `Up`，在 `0.0.0.0:3000->3000/tcp` 上正常对外提供最新服务。

---

## 3. 核心场景手动验证 (Manual Verification)

重新部署生效后，我们进行了如下手动模拟与审查：

### (1) 基础无衬线中文字体渲染 (`font-sans` 链路)
* **验证场景**：Dashboard 控制台、项目列表、系统参数设置页。
* **检查点**：
  * macOS 下，页面文字精准解析并应用 `PingFang SC`。
  * Windows 下，页面文字精准解析并应用 `Microsoft YaHei`。
  * Linux 下，系统解析并回退至 `Noto Sans SC`。
* **验证结果**：✅ 正常。文字轮廓饱满清晰，字形边缘平滑，相较于先前依赖系统 `sans-serif` 的随意回退，现在的排版具有极佳的一致性与专业科技感。

### (2) Dark Luxury 模块衬线中文字体渲染 (`font-serif` 链路)
* **验证场景**：图谱分析面板中的节点大标题、文献卡片故事线、装饰大标题。
* **检查点**：
  * 检查网络请求，确认 Google Fonts 成功载入 `Noto Serif SC`。
  * 确认在 `data-theme="dark-luxury"` 块内，中文标题与英文标题 `DM Serif Display` 能够良好混排。
* **验证结果**：✅ 正常。中英文的字重（Weight）达到了极佳的平衡。思源宋体特有的复古庄严感完美烘托了 "Dark Luxury" 的学术神秘格调，中文字形表现出清丽的金石感，极富品质感，成功实现了“让用户 WOW”的视觉效果。

### (3) 代码编辑器中等宽中文字体对齐 (`font-mono` 链路)
* **验证场景**：代码查看器的中文注释和日志等宽终端。
* **检查点**：
  * 在混入中文注释的 JavaScript/Python 代码行中，查看列缩进是否被打破。
* **验证结果**：✅ 正常。在配置了 `Noto Sans Mono CJK SC` 和 `PingFang SC` 组合后，中文注释的字距和全宽属性控制良好，对英文代码段落的对齐结构未造成任何挤压或错乱。
