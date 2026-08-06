# 01 需求：全站 UI/UX 商业化精修

- **task-id**：202607162219-sitewide-uiux-premium
- **级别**：A
- **用户原话**：
  1. 「对当前项目进行一次 UI 上的精修，当前不少页面的实现还是太粗糙，没有质感。精修仍然是基于当前网站的设计语言，不是改设计语言。」
  2. （追加）「不仅仅是 UI，UX 有点也很粗糙，离商业化很远。」

## 目标

1. **UI 质感**：把仍处「demo 感」的页面拉到与范式六界面（202607160213-paradigm-ui-premium）同档的质感——静息影、发丝线、hover 序列、控件重皮、信息设计（统计/徽章/层级），全部在现有设计语言（Stripe/Vercel 亮基调、`--cs-accent` 蓝系、rounded-2xl 卡面、ring-gray-200/80）内完成。
2. **UX 商业化**：修掉粗糙交互——空态 / 加载态 / 错误态缺失、反馈缺失（操作无 toast/无进度）、导航断头路、危险操作无确认、表单无校验提示、默认原生控件等，以商业 SaaS（Stripe/Vercel/Linear 档）为对标。

## 约束

- **不改设计语言**：现有 token、字体、亮色基调、组件语汇不动；只做升档与补全。
- **零功能损失**：纯呈现层 + 交互补全，不动业务逻辑与 API 契约；行为回归单测必须绿。
- 范式六界面（shelf/detail/soulstrip/space/draft+fuse/drawer）本轮**不重复精修**，只在全站一致性上顺带对齐。
- 涉 studio 代码则 `test:st:smoke` 门禁生效。
- 验证：真实登录走用户路径，live 栈截图前后对比，console error 0。

## 范围（待现状审计后收敛）

全站 dashboard 页面：codesets 列表/详情/files/graph/space、new codeset 向导、doc-collections、diagram-sets、skills、market、studio、tack 全家、tasks 全家、account、登录/注册、landing。审计后按「粗糙度 × 使用频率」排优先级，收敛为本轮实施清单（入 03-design）。
