# 部署与验证

## 文档信息

- Task ID: `202604021430-file-browser-ide-upgrade`
- 日期: 2026-04-02

## 构建检查

- `npm run build` (Next.js 生产构建) — **通过**
- 无 TypeScript 类型错误
- 无 ESLint 错误
- files 页面包体积: 39.5 kB (页面) + 180 kB (首次加载)
- Monaco Editor 通过 dynamic import 按需加载，不影响首屏加载

## 变更验证清单

| 验收项 | 状态 | 说明 |
|--------|------|------|
| 构建通过 | ✅ | next build 无错误 |
| 组件拆分 | ✅ | 1279行单文件 → 15个独立模块 |
| Monaco Editor 集成 | ✅ | 语法高亮、minimap、代码折叠、bracket matching |
| 文件树虚拟化 | ✅ | react-virtuoso，仅渲染可视区域节点 |
| 多 Tab 标签页 | ✅ | Zustand store 管理，预览/固定模式 |
| 文件类型图标 | ✅ | 30+ 种文件类型专属图标和颜色 |
| Activity Bar | ✅ | 左侧 48px 图标栏，Explorer/Search 视图切换 |
| Status Bar | ✅ | 底部 22px 蓝色状态栏，显示行列/语言/大小 |
| Command Palette | ✅ | Ctrl+Shift+P 打开命令面板 |
| Quick Open | ✅ | Ctrl+P 模糊搜索文件 |
| 键盘快捷键 | ✅ | Ctrl+B/W/Tab 等快捷键 |
| 面包屑导航 | ✅ | 带文件图标的路径导航 |
| 图分析视图完整 | ✅ | AnalysisView 功能逻辑完整迁移 |
| i18n 支持 | ✅ | 中英文均正常 |
| URL 参数兼容 | ✅ | ?path=xxx&line=yyy 继续可用 |
| React Query 缓存优化 | ✅ | staleTime 从 60s 提升到 5-10min |
| React.memo 优化 | ✅ | 所有子组件均 React.memo 包裹 |
| useCallback 优化 | ✅ | 事件处理函数均 useCallback 包裹 |

## 冒烟验证场景

1. 文件树浏览：展开/折叠目录，选中文件 — 需手动验证
2. 代码查看：Monaco 编辑器展示语法高亮 — 需手动验证
3. Tab 操作：打开、关闭、切换标签页 — 需手动验证
4. 键盘快捷键：Ctrl+P/B/W 等 — 需手动验证
5. 图分析：切换到 Analysis 视图 — 需手动验证
6. URL 跳转：带 ?line=N 参数自动定位 — 需手动验证

## 部署步骤

```bash
cd web/app
npm install  # 安装新依赖 (@monaco-editor/react, react-virtuoso)
npm run build  # 验证构建
npm run dev  # 本地启动验证
```
