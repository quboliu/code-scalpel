package profilecard

import "github.com/quboliu/code-scalpel/backend/pkg/api/space"

type RegenerateRequest struct {
	Force bool `json:"force"`
}

type CancelRequest struct {
	ProfileJobID string `json:"profile_job_id" binding:"required,uuid"`
}

type TriggeredSession struct {
	Language     string `json:"language"`
	ProfileJobID string `json:"profile_job_id,omitempty"`
	SessionID    string `json:"session_id,omitempty"`
	Status       string `json:"status"`
	Message      string `json:"message,omitempty"`
}

type TriggerResponse struct {
	Status    space.SpaceProfileStatusResponse `json:"status"`
	Triggered bool                             `json:"triggered"`
	Sessions  []TriggeredSession               `json:"sessions"`
	Message   string                           `json:"message"`
}

type ErrorResponse struct {
	Error   string `json:"error"`
	Details string `json:"details,omitempty"`
}
