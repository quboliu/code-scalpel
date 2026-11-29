# Code Scalpel 展示工作区

加载器通过已登录账号的业务 API 创建和发布内容。它会读取两个固定版本的 Go 源码，打开代码图核对符号，保存代码评审材料，运行 Agent、Skill、Cody、生成任务和例程，并读回实际产物。两条例程各执行一次后暂停。当前展示账号已经加载完毕，平时从网页登录即可。

## 在原工作区继续

在专用 VM 的仓库根目录运行。保留同一个状态目录，其中保存从服务取得的对象 ID、原始文章版本和检查结果。目录内含账号私有会话内容，应和业务数据一起保管。访问凭据由实例的受限配置提供。

```bash
q=/home/admin/BUILD/projs/code-scalpel/verification/showcase-20261129
PYTHONDONTWRITEBYTECODE=1 uv run --script scripts/showcase/preload.py --state-dir "$q"
```

在新的演示环境中，先部署服务，配置该账号可用的模型，并导入、分析 Gin v1.12.0。加载器通过 `--access` 读取含 `URL`、`Email` 和 `Password` 的本地访问文件。配置了 `Username` 时优先走短用户名登录。加载器通过 `--uuid-archive` 接受 Go 模块代理提供的 `github.com/google/uuid` v1.6.0 ZIP。可在 VM 中使用 `go mod download -json github.com/google/uuid@v1.6.0` 查找该 ZIP。文库首次导入需要能够访问三个原始出版网站。

`--phase` 支持 `sources`、`library`、`workspace`、`operations`、`gallery`、`readings` 和 `verify`。默认按依赖顺序执行全部阶段。每个已完成步骤都会保存服务回执，状态目录加锁。有主动模型调用的步骤沿用已记录的会话和生成结果。单独运行 `verify` 会重新登录并读取当前数据。

## 内容和验收

- 代码工作区保存两个项目的源码链接、书签、行注释、模块声明、测试和 CI 记录。分析统计直接来自实例。
- 四篇导读和四张项目图说明 HTTP 分发与 UUID 解析。独立图集覆盖 Graphviz、Mermaid、D2、PlantUML、Markmap、Excalidraw 和 draw.io。源文件和发布版本可以从图表详情打开。
- 文库保留三篇原文的作者、出版方许可、代码块和图片。首次导入时保存原始 HTML 哈希和转换后的 Markdown 哈希。四张 asyncio 原图随仓库提供。[Go 并发管道](https://go.dev/blog/pipelines) · [asyncio 网络爬虫](https://aosabook.org/en/500L/a-web-crawler-with-asyncio-coroutines.html) · [机器学习工程规则](https://developers.google.com/machine-learning/guides/rules-of-ml)
- API 回读结果为状态目录下的 `verified.json`。随附的 `check-ui.cjs` 先以桌面和手机视口匿名访问首页、逐张检查五幅首页插画的实际像素和图注所链接的原始产品截图，再通过项目的 Chromium 渲染镜像登录和浏览，检查文章、原图、七个引擎的图形、证据链接和生成产物。它接受只读的 `/run/showcase-access` 凭据和 `/evidence/showcase.json`，将截图和脱敏的成功回执写入 `/evidence`。
