package metrics

import "testing"

func TestHTTPSizeMetrics(t *testing.T) {
	tests := []metricExpectation{
		{
			name:      "codescalpel_http_response_size_bytes",
			prefix:    "codescalpel_http_",
			labels:    []string{"method", "path"},
			collector: HTTPResponseSizeBytes,
			touch:     func() { HTTPResponseSizeBytes.WithLabelValues("GET", "/api/v1/projects").Observe(512) },
		},
		{
			name:      "codescalpel_http_request_size_bytes",
			prefix:    "codescalpel_http_",
			labels:    []string{"method", "path"},
			collector: HTTPRequestSizeBytes,
			touch:     func() { HTTPRequestSizeBytes.WithLabelValues("POST", "/api/v1/projects").Observe(1024) },
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			assertMetric(t, tt)
		})
	}
}
