# Makefile for installing Go development tools

# List of tools to install
TOOLS = \
    github.com/go-delve/delve/cmd/dlv \
    github.com/segmentio/golines \
    github.com/nbedos/gonb \
    github.com/google/gops \
    honnef.co/go/tools/cmd/staticcheck \
    golang.org/x/tools/cmd/goimports \
    github.com/fatih/gomodifytags \
    golang.org/x/tools/gopls \
    github.com/cweill/gotests/gotests \
    github.com/swaggo/swag/cmd/swag

# Default target to install all tools
install-tools:
	@echo "Installing Go tools..."
	@for tool in $(TOOLS); do \
		echo "Installing $$tool..."; \
		GOPROXY=https://goproxy.cn,direct go install $$tool@latest; \
	done
	@echo "All tools installed."

# Uninstall all tools
uninstall-tools:
	@echo "Uninstalling Go tools..."
	@for tool in $(TOOLS); do \
		echo "Uninstalling $$tool..."; \
		go clean -i $$tool; \
	done
	@echo "All tools uninstalled."

.PHONY: install-tools uninstall-tools