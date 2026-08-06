# 05-delivery.md

本阶段完成 Workbench Doc 文档级协作者权限闭环。后端新增草稿协作者列表、添加、移除接口，并把草稿读取、列表与编辑路径接入 `document_collaborators` 权限判断；owner 可管理协作者，viewer/commenter 只读，editor 可编辑，非 owner 管理协作者会被拒绝。前端在 Workbench Doc 右侧证据/发布区域加入协作者管理面板，支持用 user id 添加 viewer/commenter/editor/owner 角色并移除协作者。验证已覆盖 Go 单测、前端类型检查、Docker 构建健康检查、基础 API 冒烟、浏览器冒烟、发布到 Space、Doc/Draw、preset 以及协作者权限专项冒烟；最终专项结果为 `pass=11 fail=0 total=11`。本阶段不包含邀请链接、评论线程、实时协同编辑，也暂不改变 Doc Agent proposal apply 的 owner-first 审计边界。
