// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: code-annotations

export interface CodeAnnotation {
    id: string;
    project_id: string;
    file_path: string;
    start_line: number;
    end_line: number;
    selected_text_hash?: string;
    body_markdown: string;
    status: 'open' | 'resolved' | string;
    created_by: string;
    updated_by: string;
    created_at: string;
    updated_at: string;
}

export interface CodeAnnotationListResponse {
    items: CodeAnnotation[];
    total: number;
}

export interface CodeAnnotationCreateRequest {
    file_path: string;
    start_line: number;
    end_line: number;
    selected_text_hash?: string;
    body_markdown: string;
}

export interface CodeAnnotationUpdateRequest {
    file_path?: string;
    start_line?: number;
    end_line?: number;
    selected_text_hash?: string;
    body_markdown?: string;
    status?: 'open' | 'resolved' | string;
}
