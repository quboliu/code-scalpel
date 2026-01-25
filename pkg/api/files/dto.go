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
	Path      string `json:"path"`
	Content   string `json:"content"`
	Encoding  string `json:"encoding"` // utf-8 or base64
	Size      int64  `json:"size"`
	Truncated bool   `json:"truncated"`
	IsBinary  bool   `json:"is_binary"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
