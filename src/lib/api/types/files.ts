// 由 src/lib/api/types.ts 拆分而来（task 202607061200-split-api-types）；领域: files

export interface FileNode {
    name: string;
    path: string;
    type: 'file' | 'dir';
    size?: number;
    children?: FileNode[];
}

export interface FileTreeResponse {
    root: FileNode;
    total_files: number;
    total_dirs: number;
}

export interface FileContentResponse {
    name: string;
    extension: string;
    path: string;
    content: string;
    encoding: 'utf-8' | 'base64';
    size: number;
    line_count: number;
    truncated: boolean;
    is_binary: boolean;
}
