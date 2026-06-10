package routine

import "encoding/json"

// encodeJSON 把任意值编码成 JSON 字符串存进 text 列；nil / 空返回 ""。
func encodeJSON(v any) string {
	switch t := v.(type) {
	case nil:
		return ""
	case []string:
		if len(t) == 0 {
			return ""
		}
	case map[string]any:
		if len(t) == 0 {
			return ""
		}
	}
	b, err := json.Marshal(v)
	if err != nil {
		return ""
	}
	return string(b)
}

// DecodeStringSlice 把 text 列里的 JSON 数组解回 []string；空串返回 nil。
func DecodeStringSlice(s string) []string {
	if s == "" {
		return nil
	}
	var out []string
	if err := json.Unmarshal([]byte(s), &out); err != nil {
		return nil
	}
	return out
}

// DecodeParams 把 text 列里的 JSON 对象解回 map；空串返回 nil。
func DecodeParams(s string) map[string]any {
	if s == "" {
		return nil
	}
	var out map[string]any
	if err := json.Unmarshal([]byte(s), &out); err != nil {
		return nil
	}
	return out
}
