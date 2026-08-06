# 04 部署与验证

task: 202606022225-draw-source-view-modes

## 构建
- `docker compose build frontend`：next build（无 ignoreBuildErrors，即类型检查）×3 次（含 1 次工具栏溢出修复重建），均 exit 0。本机无 node_modules，tsc 走 next build 内置类型检查。
- `docker compose up -d --no-deps frontend`：仅 recreate frontend，不碰 server / postgres / DB。

## puppeteer 真实 live 验证（http://192.168.67.3:3000/workbench/draw，真实登录 token）
| 验收点 | 结果 |
| --- | --- |
| code 引擎三态条出现、默认 Preview 选中 | ✅ Preview/Source/Split 三 tab，x=704/788/866 全显 |
| 三态条不被裁切（工具栏溢出修复后） | ✅ 左组引擎/模板库横向可滚，右组三态条+缩放 shrink-0 永不裁切 |
| Preview 渲染图 | ✅ Mermaid 流程图正常渲染（截图） |
| Source → Monaco DSL 编辑器挂载 | ✅ 主区切到 Monaco；headless 首次显 Editor 自带「Loading…」（CDN AMD loader），重载后 `.monaco-editor` 实渲染（monaco:true） |
| Split → 左源码右渲染 + AIChat 自动收起 | ✅ 左 Monaco / 右 Mermaid；AIChat 塌成右边缘「AI ASSISTANT」竖排窄轨（railExpandBtn=true） |
| 退出 Split → AIChat 恢复 | ✅ railExpandBtn=false、chat 可见 |
| viewMode localStorage 全局记忆 + 刷新保持 | ✅ `workbench.draw.viewMode`=source；reload 后 Source 仍选中 |
| AIChat 在右侧 | ✅ 截图确认 AI Assistant 面板在画布右侧（对齐 doc） |
| canvas 引擎（Excalidraw）无三态条 | ✅ 切 Excalidraw 后无切换条 |
| canvas 顶栏 Source 按钮 → 浮窗只读 | ✅ 浮窗打开、Read-only 徽标在（floatPanel/readonlyBadge=true） |
| 全程 console 错误 | ✅ 0 |

## Monaco「headless 假阴性」排查记录（调试纪律）
- 现象：Source/Split 首查 `.monaco-editor` 缺失。
- 取证：① jsdelivr CDN 可达（opaque/200）② 无 CSP 头挡 CDN ③ 同构建 canvas 浮窗（已上线同组件路径）行为一致 ④ 截图显示主区为 Editor 自带「Loading…」⑤ 重载后 monaco:true 实渲染。
- 结论：Monaco 经 CDN AMD loader 异步加载，headless 首查时机早于加载完成 = 时序假阴性，非集成缺陷；真实浏览器（CDN 可达 + 无 CSP）正常渲染。

## 验证脚本
`/tmp/verify_draw_view_modes.cjs`（功能）、`/tmp/shot_draw.cjs`（截图）、`/tmp/probe_*.cjs`（Monaco/CDN 取证）。
