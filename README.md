# Code Scalpel Frontend

本仓库是 Code Scalpel 前端拆分仓库，来源为原单体仓库 `code-scalpel` 的 `web/app` 目录。拆分后，当前目录已经被提升为前端仓库根目录。

## 快速开始

```bash
npm ci
NEXT_PUBLIC_API_URL=http://localhost:8080 npm run dev
```

默认开发服务使用 Next.js：

```bash
npm run build
npm run start
```

## Docker 部署

```bash
cp .env.example .env
docker compose up -d --build
```

默认端口：

| 服务 | 地址 |
| --- | --- |
| Frontend | `http://localhost:3000` |
| Backend API | `http://localhost:8080` |
| Hocuspocus WS | `ws://localhost:1234` |
| PlantUML | `http://localhost:8180` |

`NEXT_PUBLIC_*` 变量会在 `next build` 时写入浏览器 bundle。修改这些变量后，需要重新构建前端镜像：

```bash
docker compose up -d --build frontend
```

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `npm run dev` | 启动本地开发服务 |
| `npm run build` | 构建生产包 |
| `npm run lint` | 运行 Next.js lint |
| `npm run test` | 运行 Vitest |

## 后端连接

前端默认通过 API 配置连接后端服务。开发时按部署方式设置后端地址，例如：

```bash
NEXT_PUBLIC_API_URL=http://localhost:8080
NEXT_PUBLIC_HOCUSPOCUS_URL=ws://localhost:1234
```

后端由 `code-scalpel` 仓库独立部署；前端容器只依赖浏览器或容器可访问的后端端口，不挂载后端源码目录。
