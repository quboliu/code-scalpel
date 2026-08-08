SHELL := /bin/bash

.DEFAULT_GOAL := help

.PHONY: help setup hooks check gate test build \
	backend-check frontend-check backend-gate frontend-gate \
	backend-test frontend-test backend-build frontend-build \
	backend-dev frontend-dev backend-stack-up backend-stack-down \
	deployment-path-check deployment-path-test

help:
	@echo "Code Scalpel monorepo"
	@echo "  make setup          Install backend and frontend dependencies"
	@echo "  make check          Run fast checks for both applications"
	@echo "  make gate           Run complete local quality gates"
	@echo "  make test           Run unit tests for both applications"
	@echo "  make build          Build backend binaries and frontend bundle"
	@echo "  make hooks          Install the repository pre-push hook"
	@echo "  make deployment-path-check  Audit all Compose host paths"
	@echo "  make deployment-path-test   Test path guard fail-closed behavior"

setup:
	cd backend && go mod download
	npm --prefix frontend ci

hooks:
	@git config core.hooksPath scripts/hooks
	@chmod +x scripts/hooks/pre-push
	@echo "Installed Git hooks: core.hooksPath=scripts/hooks"

check: backend-check frontend-check

backend-check:
	cd backend && bash scripts/sync-go-version.sh --check
	cd backend && bash scripts/check-workbench-naming.sh
	cd backend && bash scripts/check-openapi-drift.sh
	cd backend && go vet ./...

frontend-check:
	npm --prefix frontend run check

gate: backend-gate frontend-gate

backend-gate:
	$(MAKE) -C backend gate

frontend-gate:
	npm --prefix frontend run gate

test: backend-test frontend-test

backend-test:
	cd backend && go test -count=1 ./...

frontend-test:
	npm --prefix frontend run test

build: backend-build frontend-build

backend-build:
	$(MAKE) -C backend build

frontend-build:
	npm --prefix frontend run build

backend-dev:
	$(MAKE) -C backend run-server

frontend-dev:
	npm --prefix frontend run dev

backend-stack-up:
	./scripts/compose.sh -f backend/deployments/docker-compose.yml up -d

backend-stack-down:
	./scripts/compose.sh -f backend/deployments/docker-compose.yml down

deployment-path-check:
	./scripts/check-deployment-paths.sh

deployment-path-test:
	./scripts/test-deployment-paths.sh
