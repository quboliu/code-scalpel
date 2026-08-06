package doccreation

import "strings"

func extractMarkdownSectionByHeading(markdown, heading string) string {
	lines := splitMarkdownLines(markdown)
	start, end, ok := findMarkdownSectionLines(lines, heading)
	if !ok {
		return ""
	}
	return strings.TrimSpace(strings.Join(lines[start:end], "\n"))
}

func replaceMarkdownSection(markdown, heading, replacement string) (string, bool) {
	lines := splitMarkdownLines(markdown)
	start, end, ok := findMarkdownSectionLines(lines, heading)
	if !ok {
		return "", false
	}
	next := make([]string, 0, len(lines)-(end-start)+len(splitMarkdownLines(replacement)))
	next = append(next, lines[:start]...)
	next = append(next, splitMarkdownLines(strings.TrimSpace(replacement))...)
	next = append(next, lines[end:]...)
	return strings.TrimSpace(strings.Join(next, "\n")), true
}

func findMarkdownSectionLines(lines []string, heading string) (int, int, bool) {
	heading = normalizeMarkdownHeadingText(heading)
	if heading == "" {
		return 0, 0, false
	}
	for i, line := range lines {
		level, title, ok := parseATXHeading(line)
		if !ok || normalizeMarkdownHeadingText(title) != heading {
			continue
		}
		end := len(lines)
		for j := i + 1; j < len(lines); j++ {
			nextLevel, _, nextOK := parseATXHeading(lines[j])
			if nextOK && nextLevel <= level {
				end = j
				break
			}
		}
		return i, end, true
	}
	return 0, 0, false
}

func splitMarkdownLines(markdown string) []string {
	markdown = strings.ReplaceAll(markdown, "\r\n", "\n")
	markdown = strings.ReplaceAll(markdown, "\r", "\n")
	if markdown == "" {
		return []string{}
	}
	return strings.Split(markdown, "\n")
}

func parseATXHeading(line string) (int, string, bool) {
	trimmed := strings.TrimSpace(line)
	if trimmed == "" || trimmed[0] != '#' {
		return 0, "", false
	}
	level := 0
	for level < len(trimmed) && level < 6 && trimmed[level] == '#' {
		level++
	}
	if level == 0 || level >= len(trimmed) || (trimmed[level] != ' ' && trimmed[level] != '\t') {
		return 0, "", false
	}
	title := strings.TrimSpace(trimmed[level:])
	title = strings.TrimSpace(strings.TrimRight(title, "#"))
	return level, title, title != ""
}

func normalizeMarkdownHeadingText(value string) string {
	return strings.Join(strings.Fields(strings.TrimSpace(value)), " ")
}

func markdownHeadingTitle(line string) (string, bool) {
	if !strings.HasPrefix(line, "#") {
		return "", false
	}
	trimmed := strings.TrimLeft(line, "#")
	if len(trimmed) == len(line) || !strings.HasPrefix(trimmed, " ") {
		return "", false
	}
	title := strings.TrimSpace(trimmed)
	return title, title != ""
}
