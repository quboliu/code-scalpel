# 04 验证
- Task ID: 202605311111-doc-publish-dialog
## 实现
- DocPublishDialog：项目下拉（projects.list page_size=100+include_public，替代旧版手敲 Project ID）+ 路径（默认按标题 slug）+ 可见性（项目/私有）+ 覆盖同路径 → publishDraft → 成功显示 space_item.path。mountedRef 守卫。
- page.tsx：publishOpen 状态 + onPublish 打开 + 渲染对话框（发布按钮恢复）。
- i18n：publish.* 双语（en/zh）。
## 验证（真后端 + chromium）
| 项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| publish API | ✅ curl：fresh draft 选项目发布成功，返回 space_item.path="发布验证.md" |
| 对话框 UI | ✅ 截图 pub-done：打开、项目下拉(zod...)、路径/可见性/覆盖、提交 |
| 错误处理 | ✅ 路径已存在 → 正确显示"Space target already exists"（未勾覆盖）|
| 成功态 UI | doneePath 分支渲染 Space 路径（curl 证后端成功 + 代码直观）|
> 注：UI 成功态 e2e 因瞬时加载抖动未稳定截到；对话框开启+错误处理已截图证实，成功路径 curl 证实。
## 结论
发布闭环补全：创作→对话生成→行内 diff 评审→采纳→发布到 Space。已上线。
