# 04-验证

## 静态门禁
- 前端：tsc 干净（仅 src/__tests__ 既有旧账）、vitest 530 全绿、next build 通过。
- 后端：go build/vet 干净；迁移规划器单测（归档序/canonical 占位/正则边界）+
  artifact/graph/space/api-artifact 四包回归全绿。

## 症状级验证（live 栈，puppeteer + API 对账，console error 全程 0）
1. **迁移**：cameron314/readerwriterqueue 的 space tree 由
   `artifacts/<UUID>/<kind>/<file>` 三层 → `artifacts/<file>` 平铺六件套；
   artifact_meta 快照改写 465 条 runs。
   ⚠️ 首版迁移在 meta 改写步崩溃（jsonb 无 LIKE 操作符，SQLSTATE 42883），
   CAST(artifact_meta AS TEXT) 修复后通过——真实部署暴露、已回归修正。
2. **Space 页（统一壳只读）**：无切换器（锁定 scope）/ 无 New / 无 Save；
   上传文件按钮、Lexicon 面板开关、树行删除可用；lexicon.md 打开为阅读视图
   （大纲齐备）；右上「编辑」按钮存在。
3. **编辑跳转**：点「编辑」→ URL 精确变为
   `/studio?space=<projectId>&path=artifacts%2Flexicon.md`，切换器自动显示
   「cameron314/readerwriterqueue · Project space」，CodeMirror 可编辑挂载。
4. **原地写回**：Studio 中对 space 文件键入 → 800ms 防抖保存 → DB 对账
   content 含新增文本、version_no 递增、change_summary=「Studio 编辑」（OCC
   base_revision_id 生效）；AI 面板正确降级为项目空间说明。
5. **/studio 默认态**：切换器「我的空间 / My space」，个人树行为不变。
