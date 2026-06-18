# 需求分析

## 背景

Cards 视图的 CodeViewer 已经可以从文件/符号打开源码，并支持复制、聚焦符号行、折叠上下文、重试、二进制态、dock/modal 展示。源码级对照 UA 后发现，本地能力在操作上已经不弱于 UA，但缺少 UA 原生 `prism-react-renderer` 的语法高亮呈现。

## 目标

- 在 Cards CodeViewer 中接入 UA 同款 `prism-react-renderer`。
- 保留本地已有能力：
  - 复制可见源码。
  - 聚焦符号行。
  - 折叠非焦点行。
  - 二进制文件提示。
  - 错误重试。
  - dock/modal 两种展示。
- 高亮必须兼容 full 和 focused 两种模式。
- 不改变后端文件内容 API。

## 非目标

- 本轮不改 CodeViewer 打开/关闭状态机。
- 本轮不改源码加载 API。
- 本轮不改 NodeInfo 的源码入口。
- 本轮不新增大型编辑器或 Monaco。

## 用户故事

- 作为使用者，我打开源码后，希望代码具备语法着色，更接近 UA 原生阅读体验。
- 作为使用者，我聚焦符号行时，希望折叠后的可见窗口仍然有语法高亮。
- 作为使用者，我复制源码时，希望复制的是纯文本，不带高亮标记。

## 输入输出

- 输入：源码内容、语言、可见行 segments、折叠状态。
- 输出：带语法 token 样式的代码行 UI。

## 影响范围

- `web/app/package.json`
- `web/app/package-lock.json`
- `CardsCodeViewer.tsx`
- `cards.module.css`
- CodeViewer 相关测试

## 风险

- 新依赖会增加前端 bundle 与 Docker 构建输入。
- Prism 语言标识与后端 extension 可能不完全一致，需要保留 fallback。
- 分行渲染和 Prism token 分行要保持一致，不能破坏折叠/行号。

## 验收标准

- CodeViewer 使用 `prism-react-renderer` 渲染源码 token。
- full/focused 模式都保留行号、折叠、highlighted line。
- 复制可见源码仍返回纯文本。
- 单元测试、TypeScript、生产构建通过。
- 3000 已部署最新构建。
- 真实浏览器打开源码无 console error。
