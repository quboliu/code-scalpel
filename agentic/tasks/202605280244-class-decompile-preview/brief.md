# B2: .class 字节码反编译预览（CFR decompiler sidecar）

> 用户报告：spring-core 等 Java 样例的 `.class` 文件在 Code Scalpel 文件浏览器
> 里显示「二进制无法预览」，但 IDE（VSCode/IDEA）能直接反编译预览。要做到同等体验。

---

## 0. Why

Java 样例走预解包 `.class` 字节码树（v1.3.1 决策，SootUp 只吃 bytecode）。
前端 `files/page.tsx` 对 `is_binary=true` 的文件显示 `files.binaryHint` 占位，
`.class` 正是 binary → 永远无法预览。IDE 靠内置反编译器把 `.class` 还原成可读
Java。我们 server 是 distroless Go 镜像（无 JVM），无法进程内反编译，需独立
sidecar。

---

## 1. 目标

文件浏览器打开任意 `.class` 文件时，后端反编译成可读 Java 源码返回，前端用
现有 MonacoViewer 高亮显示（无需改前端渲染逻辑）。

硬验收：spring-core 样例里打开某个 `.class`（如 `org/springframework/core/.../*.class`）
能看到反编译出的 Java 类（含方法签名、字段、方法体），不再是 binary 占位。

---

## 2. 现状（已替你调研，直接用）

- 内容 API：`pkg/api/files/service.go` `GetContent()`（约 line 82-152）。读 zip 内
  文件字节 → `readZipFile()`（约 line 615）→ 返回 `FileContentResponse{Content,
  IsBinary, Extension, ...}`。`.class` 会被 `isBinaryContent()`（约 line 646）判为
  binary。
- 前端 `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` line ~575：
  `contentData.is_binary ? <binary 占位> : <MonacoViewer extension=...>`。
- **关键洞察**：后端只要把 `.class` 反编译成 Java 文本、返回 `IsBinary=false` +
  `Extension=".java"`（让 Monaco 按 Java 高亮），前端**零改动**即可渲染。建议
  DTO 额外加 `Decompiled bool` 字段，前端可选地显示「由字节码反编译」横幅（前端
  改动可选，不强制）。

---

## 3. 实施

### 3.1 decompiler sidecar（新服务）

- 新建 `deployments/docker/decompiler/`：`Dockerfile`（`eclipse-temurin:21-jre`
  基础）+ 一个极简 HTTP 服务，封装 **CFR**（Apache-2.0，单 jar ~2MB，
  https://github.com/leibnitz27/cfr releases 下载 `cfr-0.152.jar` 或最新版）。
- HTTP 接口：`POST /decompile`，body = `.class` 原始字节，返回反编译后的 Java
  文本（`text/plain`）。实现可用一个小 Java HTTP server（`com.sun.net.httpserver`，
  JRE 自带）把字节写临时文件后调 CFR 的 API（`org.benf.cfr.reader.api.CfrDriver`）
  或 spawn `java -jar cfr.jar`。优先用 CfrDriver API（进程内，快）。
- 监听端口如 8090。健康检查 `GET /health` 返 200。
- 镜像要小：jre + cfr.jar，目标 < 300MB。
- **CFR jar 下载**：build 阶段 curl 下载；本机若已缓存可用 `--build-context`，但
  默认 curl 即可。

### 3.2 docker-compose

- `deployments/docker-compose.yml` 加 `decompiler` 服务（`container_name:
  codescalpel-decompiler`，沿用现有命名风格），server 加 env
  `DECOMPILER_URL=http://decompiler:8090`。
- server 依赖 decompiler（`depends_on`）。

### 3.3 server 改动

- `GetContent()`：读出 `.class` 字节后，若 `Extension==".class"` 且配置了
  `DECOMPILER_URL`，POST 字节到 sidecar，拿回 Java 文本，设
  `Content=java, IsBinary=false, Extension=".java", Decompiled=true`。
- 反编译失败（sidecar 不可达 / CFR 报错）要 **graceful fallback**：回退到原 binary
  行为（`IsBinary=true`），不能让整个文件 API 500。
- 反编译结果走现有 contentCache（避免重复反编译）。
- DECOMPILER_URL 为空时（如本地无 sidecar）保持原 binary 行为。

---

## 4. 验证（必须真实，不许模拟）

- **不要**用 `docker compose up/down/--force-recreate` 操作共享 live stack（会
  wipe 主 DB，见下「关键约束」）。只允许 `docker build` 构建 sidecar 镜像。
- sidecar 单测：`docker build` 出 decompiler 镜像，`docker run --rm -p ...`
  临时起一个（**不是** compose），用 `curl --data-binary @some.class` 打
  `/decompile`，确认返回可读 Java。找一个真实 `.class`：从
  `internal/bootstrap/assets/spring-core-6.2.0.zip` 解出任意 `.class`。
- server 改动：写 Go 单测覆盖「`.class` → 调 sidecar（用 httptest mock）→ 返回
  java 文本 + IsBinary=false」+「sidecar 失败 → fallback binary」。
- 端到端（浏览器级）由 Claude 在主仓库做（重建 server + 起 sidecar + puppeteer
  打开 spring-core 的 .class 截图），**你不要碰 live stack**。

---

## 5. 关键约束

- **绝不 `docker compose up/down/recreate` live stack**：deployments/docker-compose.yml
  用固定 container_name + 相对 `.data` bind mount，从 worktree 跑 compose 会把主
  DB 卷重指到 worktree 空目录，**wipe 数据**（2026-05-28 已出过事故）。docker 验证
  只允许 `docker build` + `docker run --rm` 临时容器；compose 级部署由 Claude 在主
  仓库做。
- 前端尽量零改动（靠 extension=".java" 自动高亮）；若加 Decompiled 横幅，改动要小。
- **commit 正文中文**（type(scope): 前缀英文，技术名词不硬翻译）。
- **不要 git commit**（Claude 来 cp 落 main + commit）。
- 走完整 5 文档流程（01-05 + commands.md），落在
  `agentic/tasks/202605280244-class-decompile-preview/`。

---

## 6. 参考

| 资料 | 路径 |
|---|---|
| 内容 API | `pkg/api/files/service.go` |
| 前端文件浏览器 | `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` |
| Java 样例 zip | `internal/bootstrap/assets/spring-core-6.2.0.zip` |
| compose | `deployments/docker-compose.yml` |
| CFR | https://github.com/leibnitz27/cfr |
