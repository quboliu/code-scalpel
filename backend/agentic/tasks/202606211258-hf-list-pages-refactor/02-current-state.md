# 02 现状分析

## 文档信息

- Task ID: 202606211258-hf-list-pages-refactor
- 需求标题: 五个列表页改用 HF 设计系统
- 日期: 2026-06-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- Golden 入口: `web/app/src/app/(dashboard)/codesets/page.tsx`
- 目标页面: `diagram-sets/page.tsx`、`market/page.tsx`、`skills/page.tsx`、`doc-collections/page.tsx`、`studio/page.tsx`
- 共享组件: `web/app/src/components/hf/*.tsx`
- 设计契约: `docs/hf-design-system.md`
- HF 参考: `_reference/hugging-face-clone/app/datasets/`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | 图谱集列表 | 是 |
| `web/app/src/app/(dashboard)/market/page.tsx` | 市场列表 | 是 |
| `web/app/src/app/(dashboard)/skills/page.tsx` | Skill 列表 | 是 |
| `web/app/src/app/(dashboard)/doc-collections/page.tsx` | 文档集合列表 | 是 |
| `web/app/src/app/(dashboard)/studio/page.tsx` | Studio 入口列表 | 是 |
| `web/app/src/components/hf/*.tsx` | 共享 HF 组件 | 待确认是否需最小扩展 |

## 2. 当前数据流 / 调用链

```text
用户进入 dashboard 列表页
  -> 页面 client component 读取 useI18n / local state
  -> 调用既有 fetcher 或使用既有静态/派生数据
  -> 本地搜索、筛选、排序、分页
  -> 旧卡片/表单控件渲染列表和操作入口
```

## 3. 当前实现机制

- `/codesets` 已经采用 `PageHeader + FilterRail + AssetGrid + AssetCard` 的两栏列表结构。
- 五个目标页面预计仍存在独立卡片和顶部筛选样式，需要逐页核对真实字段、动作、加载和错误处理。
- 共享组件的具体 prop 能力需以源码为准，避免臆造字段。

## 4. 已知问题

- 目标页面视觉结构和组件复用与 `/codesets` 不一致。
- 部分页面的筛选控件可能放在顶部，需要迁移到左侧 faceted rail。
- 无法在本轮执行构建或浏览器截图验证。

## 5. 与本次需求相关的内容

- 相关模块: 仅 dashboard 列表页展示层和必要的 `hf/` 组件兼容扩展。
- 相关接口: 保持不变。
- 相关配置: 保持不变。
- 相关表结构 / 存储结构: 保持不变。

## 6. 上下游影响

- 上游依赖: 既有 API、翻译函数、Next.js 路由、共享 HF 组件。
- 下游影响: 用户看到的列表页布局、密度和卡片外观变化；数据与操作行为应保持一致。

## 7. 现状结论

- 当前方案是否满足需求: 仅 `/codesets` 满足，其余五页需要改造。
- 主要缺口: 统一页面骨架、左侧筛选栏、资产卡片映射、状态组件复用。
- 后续设计重点: 先做功能盘点，再按真实字段映射，不新增虚假字段。
