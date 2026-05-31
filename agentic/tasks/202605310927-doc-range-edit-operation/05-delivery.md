# 05 交付总结与闭环

- Task ID: 202605310927-doc-range-edit-operation
- 日期: 2026-05-31
- 状态: 已闭环（上线 + 真后端/UI 端到端验证）

## 变更说明

P 级新增 `replace_range` 选区精准编辑：用户选中一段文字 + 指令 → agent 只改该段、文档其余字节不变。根治"选中说扩写却整文替换"。

- 契约（codex 设计讨论）：text-context 锚定（selected_text + prefix/suffix），后端唯一匹配解析 byte range，0/多匹配→conflicted；不收前端 offset（避 UTF-16/byte 坑）。核心不变量：agent 只产替换内容、范围由后端锚定 splice。
- 后端：常量/intent/anchor 解析/splice/越界兜底 + buildPatch/apply 分支 + 专用 doc_range_editor skill；关键根因——engine 对 freeform skill 只透传 input.goal，故把选区嵌进 goal。byte-preserving + 跳过整文后处理（codex 复审）。单测 5 个。
- 前端：选区连前后 48 字 → onAddToChat → quotedContext；send 走 replace_range + plan_json.selection_anchor。原始 selected_text 锚点、超长拒绝。

附带视觉调整：Live/Source 统一 Things 主题、Live 点击标题揭开源码不缩小。

## 验证

- 后端单测 5/5；go build。
- 真后端 API：选中句扩写 → 仅该句变、其余（含尾部换行）字节不变，pending/ready。
- UI 端到端（生产 192.168.67.3:3000）：DOM 选句→Ctrl+L→引用 chip→发送→replace_range 精准编辑。
- 调试纪律：'agent 仍产报告'修两次未果后停手取证，DB 日志锁定根因（引擎只透传 goal），一次修复。
- Things 主题 + heading 本地 + 线上截图验证。

## Follow-up（已登记）

- prompt 通道隔离（系统/指令/选区数据分通道，或 range edit 走 direct completion + schema）——当前 confirm + diff 评审兜底。
- 发送前 flush 保存（autosave 竞态，当前 onDocumentUpdated 清待保存 + base_revision 冲突已挡）。
- overreach 阈值细化；表格/列表/代码块内选区的结构安全；agent 内容质量（指令遵循）。
- 测试数据清理：多轮验证在真 DB 造了若干测试 draft，归档 SQL 见上一任务 05。

## 闭环结论

三项用户诉求（精准选区编辑 / 主题统一 / 点击不缩小）全部实现、上线、验证。代码在 main，server+frontend 已部署。
