// Package auth provides authentication handlers and services.
package auth

// RegisterRequest represents a user registration request.
type RegisterRequest struct {
	Email       string `json:"email" binding:"required,email"`
	Password    string `json:"password" binding:"required,min=8"`
	DisplayName string `json:"display_name" binding:"required,min=2,max=100"`
}

// LoginRequest represents a user login request.
type LoginRequest struct {
	Email    string `json:"email,omitempty" binding:"required_without=Username,excluded_with=Username,omitempty,email"`
	Username string `json:"username,omitempty" binding:"required_without=Email,excluded_with=Email,omitempty,max=64"`
	Password string `json:"password" binding:"required"`
}

// AuthResponse represents the response after successful authentication.
type AuthResponse struct {
	Token        string       `json:"token"`
	SessionToken string       `json:"session_token,omitempty"`
	User         UserInfo     `json:"user"`
	Session      *SessionInfo `json:"session,omitempty"`
}

// UserInfo represents public user information.
type UserInfo struct {
	ID          string `json:"id"`
	Email       string `json:"email"`
	DisplayName string `json:"display_name"`
}

type SessionInfo struct {
	ID         string `json:"id"`
	Current    bool   `json:"current"`
	UserAgent  string `json:"user_agent"`
	IPAddress  string `json:"ip_address"`
	CreatedAt  string `json:"created_at"`
	LastSeenAt string `json:"last_seen_at"`
	ExpiresAt  string `json:"expires_at"`
	RevokedAt  string `json:"revoked_at,omitempty"`
}

type SessionsResponse struct {
	Sessions []SessionInfo `json:"sessions"`
}

// ErrorResponse represents an error response.
type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
