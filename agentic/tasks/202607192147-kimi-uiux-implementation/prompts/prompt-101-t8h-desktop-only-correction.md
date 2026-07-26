# T8-H 纠正：仅桌面，不做移动端

用户明确撤销全部移动端工作。只可在原 T8-H 写域内继续：删除 `src/app/(dashboard)/market/_components/use-narrow-screen.ts`，并从页面、hook、测试、文案中移除所有移动端/窄屏/累积加载/加载更多专属逻辑与键。保留桌面分页及 `?q/page/sort/type` URL、部分失败重试、Fork/QuickLook、筛选提示、i18n 与测试。

继续使用当前已修改文件，不要丢失合法的桌面工作。禁止改其它页面、Git、npm、测试、构建、服务。完成 T8-H 后停止并报告。
