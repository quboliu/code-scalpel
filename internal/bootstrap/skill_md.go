package bootstrap

import (
	"bufio"
	"fmt"
	"log/slog"
	"os"
	"path/filepath"
	"strings"

	"gopkg.in/yaml.v3"
)

// skillMarkdownDef is a freeform agent skill authored as a SKILL.md file with
// YAML frontmatter. It is the source format for builtin freeform skills; at
// boot EnsureSystemSkills parses these into rows of the `skills` table.
//
// SKILL.md format:
//
//	---
//	name: architecture_analyst
//	description: 资深架构师，自主评估项目整体架构健康度
//	allowed_tools: [list_packages, detect_circular_deps, ...]
//	category: analysis
//	namespace: code
//	icon: Building2
//	color: blue
//	---
//	# System prompt content (markdown)
type skillMarkdownDef struct {
	Slug         string   // directory name
	Name         string   // from frontmatter
	Description  string   // short description for discovery
	AllowedTools []string // tool whitelist (empty = all)
	Category     string   // analysis, exploration, generation
	Namespace    string   // doc, common, code, draw, system
	Icon         string   // lucide icon name
	Color        string   // tailwind color key
	Prompt       string   // markdown body — the system/role prompt
}

// skillMarkdownFrontmatter is the YAML frontmatter of a SKILL.md.
type skillMarkdownFrontmatter struct {
	Name         string   `yaml:"name"`
	Description  string   `yaml:"description"`
	AllowedTools []string `yaml:"allowed_tools"`
	Category     string   `yaml:"category"`
	Namespace    string   `yaml:"namespace"`
	Icon         string   `yaml:"icon"`
	Color        string   `yaml:"color"`
}

// loadSkillMarkdownDir scans a directory for skill subdirectories, each
// expected to contain a SKILL.md file. A missing directory yields no skills
// and no error, so it is safe to call on environments without a skills/ dir.
func loadSkillMarkdownDir(dir string) ([]*skillMarkdownDef, error) {
	entries, err := os.ReadDir(dir)
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, fmt.Errorf("read skills dir: %w", err)
	}

	var skills []*skillMarkdownDef
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		skillFile := filepath.Join(dir, entry.Name(), "SKILL.md")
		skill, err := parseSkillMarkdownFile(skillFile, entry.Name())
		if err != nil {
			slog.Warn("skip invalid SKILL.md", "dir", entry.Name(), "error", err)
			continue
		}
		skills = append(skills, skill)
	}
	return skills, nil
}

// parseSkillMarkdownFile reads and parses one SKILL.md file.
func parseSkillMarkdownFile(path, slug string) (*skillMarkdownDef, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("read %s: %w", path, err)
	}

	frontmatter, body, err := splitSkillFrontmatter(string(data))
	if err != nil {
		return nil, fmt.Errorf("parse frontmatter in %s: %w", path, err)
	}

	var fm skillMarkdownFrontmatter
	if err := yaml.Unmarshal([]byte(frontmatter), &fm); err != nil {
		return nil, fmt.Errorf("parse YAML in %s: %w", path, err)
	}

	if fm.Name == "" {
		fm.Name = slug
	}
	if fm.Category == "" {
		fm.Category = "analysis"
	}

	return &skillMarkdownDef{
		Slug:         slug,
		Name:         fm.Name,
		Description:  fm.Description,
		AllowedTools: fm.AllowedTools,
		Category:     fm.Category,
		Namespace:    fm.Namespace,
		Icon:         fm.Icon,
		Color:        fm.Color,
		Prompt:       strings.TrimSpace(body),
	}, nil
}

// splitSkillFrontmatter splits a document with `---`-delimited YAML
// frontmatter into the frontmatter string and the remaining body.
func splitSkillFrontmatter(content string) (string, string, error) {
	scanner := bufio.NewScanner(strings.NewReader(content))

	if !scanner.Scan() || strings.TrimSpace(scanner.Text()) != "---" {
		// No frontmatter: the whole content is the body.
		return "", content, nil
	}

	var fmLines []string
	for scanner.Scan() {
		line := scanner.Text()
		if strings.TrimSpace(line) == "---" {
			rest := content[strings.Index(content, line)+len(line)+1:]
			return strings.Join(fmLines, "\n"), rest, nil
		}
		fmLines = append(fmLines, line)
	}

	return "", "", fmt.Errorf("unterminated frontmatter (missing closing ---)")
}
