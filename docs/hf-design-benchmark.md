# Hugging Face 前端设计对标调研

> 目的：Code Scalpel 各页面要向 Hugging Face 的成熟、专业审美靠拢。当前自评偏「幼稚 / 简陋」。
> 本文（1）按价值排序列出可参照的开源项目，（2）基于实地截图分析 HF 的设计语言，
> （3）给出我们页面的差距与对标改造方向，作为后续首页/各页重设计的输入。
> 速记版调研见 `agentic/tasks/202606211125-hf-frontend-clone-research/`，本文为正式版。

> ### ⚠️ 核心原则（务必遵守）
> 只借鉴 HF 的**设计语言**——视觉风格、信息密度、组件样式、排版、配色、交互质感。
> **布局与信息架构必须对齐 Code Scalpel 自身功能**（代码集 / 图谱 / 图表 / 技能 Tack / 工作台 / 分析产物），
> **绝不照搬** HF 的 models / datasets / spaces 结构。
> 一句话：HF 是「长什么样」的参照，不是「摆什么内容」的模板——皮借 HF，骨是我们自己。

---

## 1. 参照项目（按对我们的价值排序）

价值 = 对「把我们的 **Next.js + Tailwind** 页面做成 HF 风」的实用度，而非单纯 star 数。

### P0 · HF 本尊 —— 最终对标审美
- **huggingface.co（live）** —— 直接对标对象，重设计时反复回看。
- **[huggingface/chat-ui](https://github.com/huggingface/chat-ui)** · ★10.7k · SvelteKit/TS —— HF **唯一开源的成品前端**（HuggingChat）。研究 HF 真实组件与设计语言的最佳可读样本。注意：HF 主站 `moon-landing` **闭源**，没有「100% 复刻 HF」的完整源码可抄。

### P1 · 同栈可直接借鉴 —— Next.js + Tailwind，组件可移植
- **[esmadrider/hugging-face-clone](https://github.com/esmadrider/hugging-face-clone)** · ★12 · Next.js + TS + **Tailwind** + Storybook/Playwright/Jest · [demo](https://hugging-face-clone.vercel.app) —— HF Hub 全栈 clone，工程规范、早期但结构清晰。**与我们栈一致，布局/Tailwind 类可直接搬**，借鉴成本最低。

### P2 · 完整 HF-like 平台 —— 看整站布局 / 卡片 / faceted 浏览
- **[OpenCSGs/csghub](https://github.com/OpenCSGs/csghub)** · ★4180 · Vue —— 开源 LLM / 模型 / 数据集管理平台，HF-Hub 对标，**最重量级的独立项目**。看完整 hub 怎么排版。
- **[KohakuBlueleaf/KohakuHub](https://github.com/KohakuBlueleaf/KohakuHub)** · ★204 · Python + Vue 3 · [demo](https://hub.kohaku-lab.org) —— 自托管 HF 替代，文件浏览 / repo 详情页 / 组织 RBAC，活跃维护。看 repo / 文件页模式。

### P3 · 周边（非 UI 参照）
- **[vtuber-plan/olah](https://github.com/vtuber-plan/olah)** · ★244 · Python —— HF 镜像服务（文件级代理），纯后端，无前端。

---

## 2. HF 设计语言分析（基于 huggingface.co home + models 实地截图）

| 维度 | HF 的做法 |
| --- | --- |
| **信息密度** | 密集是 HF「专业感」的核心——一屏塞大量**真实内容**（trending models 紧凑行卡），不是空旷的营销页 |
| **布局** | 搜索优先的顶栏；hub 页 = 左侧 **faceted 过滤侧栏** + 右侧高密度内容列表 |
| **Hero** | 浅底页面上放一块**深色圆角 hero 面板**（大白字 slogan + 双 CTA），右侧紧跟真实内容预览。深色只上「组件 / 面板」，页面基调仍亮 |
| **字体** | 干净无衬线正文；模型 ID 等技术标识符用**等宽**；hero 大字重 |
| **配色** | 白 / 极浅灰底 + 细边框；HF 金 `#FFD21E` **极克制**（仅 logo / 点缀）；主按钮黑（Sign Up）；分类小 tag 多彩（蓝 / 绿 / 紫） |
| **组件** | 紧凑列表行（图标 + 名称 + 内联 downloads / likes / updated）、小药丸 tag、faceted sidebar、显眼全局搜索框 |
| **气质** | 克制、功能优先，几乎无大插画 |

---

## 3. 我们当前页面的差距（为什么「显简陋 / 幼稚」）

- **构图层级**：我们首页是纯「营销落地页」（大 hero + 几个能力胶囊 + 4 个大模块卡 + 宣言 + 吉祥物 + 解剖图）；HF 首页是「营销 hero + 真实内容 feed」的混合。
- **缺产品感 / 数据密度**：HF 一上来就展示真实内容（trending），我们展示**抽象模块**，信息含量低、空旷。
- **装饰偏多**：鹦鹉吉祥物、解剖大图、宣言段落 = 偏「创业 / 俏皮」；HF = 「成熟平台」。
- **缺关键产品元素**：无全局搜索框、无真实内容预览、无 faceted 浏览页。
- 字体 / 留白经上一轮精修后尚可，但整体仍偏简单。

---

## 4. 对标改造方向（后续重设计的输入）

> 原则：**借皮不借骨**（见顶部核心原则——只学 HF 的视觉/密度/组件，布局对齐我们功能）；
> **亮底基调不变**（深色只上面板 / 组件）；**去金已定**（比 HF 更彻底）；**提密度、上真实内容**是重点。
> 下列每条都是「把 HF 的设计手法，套到 Code Scalpel 已有功能上」，不是搬 HF 的页面内容。

1. **顶栏**：强化**全局搜索**（搜 codeset / diagram / skill）；保持黑 Sign Up（已对齐）。
2. **首页**：保留一个**紧凑 hero**（可借 HF 深色面板手法），但右侧 / 下方换成**真实内容 feed**——最近代码集、热门图谱、最近分析产物，替代抽象模块卡。
3. **新增高密度内容区**：紧凑行卡（名称 + 语言 tag + 节点 / 边数 + 更新时间 + 类 likes / downloads 指标），制造「成熟平台」感。
4. **浏览页**（codesets / diagrams）：**faceted 过滤侧栏 + 密集列表**，直接对标 HF models 页。
5. **字体**：Inter（已切）+ 代码标识符等宽（Maple Mono 已有）。
6. **配色**：亮底 + 细边框 + 黑主按钮（已对齐）+ 语言 / 分类**多彩小 tag**。
7. **减装饰**：吉祥物 / 解剖图可保留但**收小、边缘化**，把主舞台让给内容。
8. **密度**：整体提密，卡片与间距收到 HF 量级。

---

## 5. 回溯锚点

重设计前已对当前版本打 tag，便于回退（见仓库 tag）。当前版本 = 字体 / 文案 / 去金 / 导航对称 / Cody 鹦鹉精修后的 commit。
