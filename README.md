# Code Scalpel Frontend

本仓库是 Code Scalpel 前端拆分仓库，来源为原单体仓库 `code-scalpel` 的 `web/app` 目录。拆分后，当前目录已经被提升为前端仓库根目录。

## 快速开始

```bash
npm ci
npm run dev
```

默认开发服务使用 Next.js：

```bash
npm run build
npm run start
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
```

具体环境变量以当前代码和部署配置为准。前后端完全解耦后的部署脚本、CI 与运行时变量整理会在后续任务中单独处理。
