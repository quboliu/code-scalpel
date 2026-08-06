# 05 交付总结与闭环

> task：202606220616-profile-frontend-deeplinks（profile 切片5，前端，主线最后一切片）。状态：**已闭环**（puppeteer 症状级坐实）。

## 一、变更
- `MarkdownView.tsx`：`fileLinkBase` 可选 prop + remark 闭包插件 `transformFileRefs`（文本节点 + 内联代码里的 `path/file.ext:line` → 跳文件查看器内链 `?path=&line=`，要求路径含 `/`，跳过 fenced code / 既有 link）；`a` 组件覆盖（`/` 内链走 next/link SPA 导航）。
- `page.tsx`：`ProfileCardReader` 两条 render 路径的 MarkdownView 均透传 `fileLinkBase=/codesets/{id}/files`。
- 后端零改动（文件查看器已支持 `?path=&line=` 深链）。

## 二、闭环验收
- tsc 无新错；frontend-verify（puppeteer）live：11 个 file:line 成 code-ref 链接、点击 SPA 跳转文件查看器并打开正确文件、fenced 块内引用不误转、console error 0。

## 三、遗留
- 文件查看器 scroll-to-line（line 参数已传，viewer 消费时序）—— 既有组件，非本切片。
- 同源 backlog 不变（Go source-scoping / A7、insights UI 外部依赖伪包）。

## 四、主线收口
profile-cards 五切片全部完成：①图谱架构图 ②读真实源码+file:line ③分章节 agentic（重构单轮）④关键流程调用链图 ⑤file:line 深链导航。门面已从"幼稚单篇"升到"分章、图文并茂（架构图+流程图）、引用真实代码且可点击跳转"的对标超越级形态。
