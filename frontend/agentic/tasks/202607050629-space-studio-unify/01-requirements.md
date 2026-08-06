# 01-需求（A 级）：Codeset Space × Studio 统一

task: 202607050629-space-studio-unify
提出时间：2026-07-05（用户原话 + 三点拍板确认）

## 需求清单

### ① Codeset Space 页 UI 大改：照搬 Studio、查看为主
- `/codesets/[id]/space` 采用 Studio 的 UI（文档树 + 内容区观感）。
- **禁止**：任何创作/修改类操作（编辑正文、保存、重命名等）。
- **保留**：查看任意文件、**上传**、**删除**（这两个不跳 Studio）、**AI 对话模块**。
- 原则：**创作修改相关 → 路由到 Studio；其余功能 Space 内自足。**

### ② Studio 新增 Space 下拉框（空间切换器）
- 可选任意 codeset 的 space；选定后文档树铺开该 space 全部文件。
- 硬性子约束：Studio 自带的默认个人空间（不属于任何 codeset，即现有 Studio 树）
  必须与 codeset space 在 UI 分组/视觉上明确区分（如「我的空间」vs「项目空间」）。

### ③ 查看 → 编辑自动跳转联动
- Space 页查看文件时点「编辑」→ 自动跳 Studio，Space 切换器自动选中该 codeset，
  并定位打开当前文件。
- **编辑原地写回 codeset space 文件本身**（space 自带 revision 兜底），
  不走 promote 复制；现有 promote 机制保留不动。

### ④ 默认产物路径整改（后端）+ 存量迁移
- 现状：`artifacts/<source_job_id UUID>/<kind>/<file>` 三层嵌套 + UUID 乱码目录。
- 目标：平铺、人类可读命名，目录名禁止 UUID。
- 重跑策略：**自动加后缀**共存（不覆盖），默认展示新版本，旧版本用户可手动删。
- **存量数据迁移**：老 UUID 路径产物一次性迁到新命名。

## 验收基线
- 前端 frontend-verify 症状级验证：Space 页只读 + 上传/删除/AI 对话可用；
  编辑跳转 Studio 且自动选中 space + 打开原文件；Studio 下拉两类空间分组清晰。
- 后端：新产物落新路径；迁移后旧产物在新路径可见且内容不变（对账数量）。
- 部署 live 栈后浏览器端复验（console error 0）。
