# 05 交付
- Task ID: 202605311111-doc-publish-dialog · 状态: 已闭环上线
## 变更
新增 DocPublishDialog 补全发布闭环：项目下拉 + 路径 + 可见性 + 覆盖 → publishDraft → Space。page.tsx 接 onPublish 打开、发布按钮恢复显示。i18n 双语。
## 验证
publish API 真后端 curl 成功（space_item.path）；对话框 UI + 错误处理截图证实；tsc 干净；frontend 已部署（commit 23978ba）。
## Follow-up
- 发布历史/已发布标记（当前发布后仅 toast 式提示）；revision_id 精确指定（当前发布当前态）；发布成功后跳转 Space 链接。
## 闭环结论
创作→评审→发布到 Space 全流程打通、上线。
