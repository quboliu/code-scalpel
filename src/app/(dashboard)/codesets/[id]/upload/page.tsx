import { redirect } from 'next/navigation'

// task 202605201047-codeset-upload-into-overview:
// 「上传」不再作为独立标签页，上传能力已收进概览页的上传弹窗。
// 旧路由保留并永久重定向到概览页，避免历史书签 404。
export default function CodesetUploadPage({ params }: { params: { id: string } }) {
    redirect(`/codesets/${params.id}?action=upload`)
}
