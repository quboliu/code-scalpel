# 现状分析

## 文档信息

- Task ID: 202605211347-nav-weight-right-align
- 日期: 2026-05-21

## 参考截图

最新用户截图:

- `/home/quboliu/WorkSpace/DataVolume/tmp-to-test/PixPin_2026-05-22_01-46-41.png`

截图特征:

- Hugging Face 品牌字明显加粗。
- 顶栏中间有大块搜索输入区域，菜单从搜索区域右侧开始，因此视觉上明显靠右。
- 顶级菜单文字比当前项目的 400 更有分量。

## Hugging Face live 读取

使用 Chromium 读取 `https://huggingface.co/spaces` 顶栏:

- 品牌文本 `Hugging Face` 的内部 `span`: 18px / 28px / 700。
- 顶栏菜单链接: 16px / 24px / 400。
- 顶栏整体高度: 64px。
- 顶栏容器为居中 container，品牌与菜单之间存在大块弹性区域。

说明:

用户当前明确认为 400 不够粗，因此本任务以截图观感和用户反馈优先，将菜单字重提升到 600。

## 当前项目实现

Dashboard 顶栏:

- 文件: `web/app/src/components/layout/top-navbar.tsx`
- 品牌: 16px / 24px / 400。
- 菜单: 16px / 24px / 400。
- 菜单组: `ml-5`，约 20px 右移。
- 1440px 下浏览器实测菜单组 x 坐标约为 237.55px。

首页顶栏:

- 文件: `web/app/src/app/page.tsx`
- 品牌: 16px / 24px / 400。
- 菜单: 16px / 24px / 400。

## 已知问题

- 字重太轻，不符合用户最新截图观感。
- dashboard 菜单只右移 20px，不足以形成 Hugging Face 截图中“菜单靠右”的结构感。

## 受影响上下游

- 受影响: 首页公开顶栏、所有使用 `TopNavbar` 的 dashboard 页面。
- 不受影响: API、认证、数据流、数据库、Worker。

