# 05 交付总结（S 级）— 文件浏览器背景与站点主题协调

## 需求
用户反馈 `/codesets/<id>/files` 页背景色与整站不协调。整站默认浅色（#ffffff），
但文件浏览器 codeTheme 默认 `dark`（--fb-bg #1e1e1e）→ 浅色站点上的深色孤岛。

## 现状分析
- 站点背景：globals.css `--background` 浅色 0 0% 100%(#fff)。
- 文件浏览器：`getThemeVars(codeTheme)` 出 --fb-*；`codeTheme` 来自
  use-file-browser-store，默认值写死 `'dark'`，独立于站点主题。
- 浅色 lightThemeVars `--fb-bg` 已是 #ffffff（与站点一致），问题只在「默认走 dark」。

## 变更
1. `web/app/src/components/file-browser/use-file-browser-store.ts`：codeTheme 默认
   `'dark'` → `'light'`，浅色站点下文件浏览器默认浅色，#fff 匹配站点 #fff。用户仍可
   工具栏切 dark（localStorage `files.code-theme` 记住）。
2. `web/app/src/components/file-browser/constants.ts`：darkThemeVars 背景色阶锚定到
   站点深色背景 #0a0a0a（原 #1e1e1e 偏亮）+ 面板微抬升——让「站点也切深色」时
   文件浏览器深色亦协调。对浅色默认无影响。

## 验证（真实浏览器，puppeteer + chromium）
- 默认（不设 files.code-theme）开 files 页：站点 body bg 与文件浏览器根容器
  computed bg **均 rgb(255,255,255)**，截图确认整页浅色协调、孤岛消除。
- codeTheme=dark 截图：文件浏览器 bg = rgb(10,10,10) = #0a0a0a（= 站点深色背景），
  深色模式渲染正常、文字可读。
- 重建 frontend 镜像（ops/rebuild.sh frontend）部署后验证。

## 闭环
已闭环。浅色（默认）下文件浏览器背景与站点一致；深色模式亦锚定站点深色背景。
