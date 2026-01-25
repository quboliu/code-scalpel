// Package upload provides file upload handlers.
package upload

// UploadURLResponse represents a presigned upload URL response.
type UploadURLResponse struct {
	UploadURL string `json:"upload_url"`
	ObjectKey string `json:"object_key"`
	ExpiresIn int    `json:"expires_in"` // seconds
}

// UploadCompleteRequest represents a request to confirm upload completion.
type UploadCompleteRequest struct {
	ObjectKey string `json:"object_key" binding:"required"`
}

// UploadCompleteResponse represents the response after confirming upload.
type UploadCompleteResponse struct {
	Success   bool   `json:"success"`
	ObjectKey string `json:"object_key"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
