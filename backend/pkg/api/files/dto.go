package files

type FileNode struct {
	Name     string     `json:"name"`
	Path     string     `json:"path"`
	Type     string     `json:"type"` // file or dir
	Size     int64      `json:"size,omitempty"`
	Children []FileNode `json:"children,omitempty"`
}

type FileTreeResponse struct {
	Root       FileNode `json:"root"`
	TotalFiles int      `json:"total_files"`
	TotalDirs  int      `json:"total_dirs"`
}

type FileContentResponse struct {
	Name       string `json:"name"`
	Extension  string `json:"extension"`
	Path       string `json:"path"`
	Content    string `json:"content"`
	Encoding   string `json:"encoding"` // utf-8 or base64
	Size       int64  `json:"size"`
	LineCount  int    `json:"line_count"`
	Truncated  bool   `json:"truncated"`
	IsBinary   bool   `json:"is_binary"`
	Decompiled bool   `json:"decompiled"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
