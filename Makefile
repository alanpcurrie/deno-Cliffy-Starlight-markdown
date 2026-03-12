# Bun helper Makefile

BUN = bun
ENTRY = src/main.ts
DIST = dist

.PHONY: help
help:
	@echo "Bun helper Makefile"
	@echo "===================="
	@echo "make run             : Run the CLI once"
	@echo "make dev             : Run the CLI in watch mode"
	@echo "make test            : Run the test suite"
	@echo "make test-watch      : Run tests in watch mode"
	@echo "make build           : Compile the CLI to a standalone binary (current platform)"
	@echo "make build-all       : Build for all platforms (Linux, macOS, Windows)"
	@echo "make build-linux     : Build for Linux (x64 and ARM64)"
	@echo "make build-macos     : Build for macOS (Intel and Apple Silicon)"
	@echo "make build-windows   : Build for Windows (x64)"
	@echo "make install         : Install dependencies"
	@echo "make clean           : Remove build artefacts"

.PHONY: run
dev:
	$(BUN) run --watch $(ENTRY)

.PHONY: run
run:
	$(BUN) run $(ENTRY)

.PHONY: test
test:
	$(BUN) test

.PHONY: test-watch
test-watch:
	$(BUN) test --watch

.PHONY: build
build:
	$(BUN) build ./$(ENTRY) --compile --outfile $(DIST)/markdown-organiser

.PHONY: build-linux
build-linux:
	@echo "Building for Linux x64..."
	$(BUN) build --compile --target=bun-linux-x64 ./$(ENTRY) --outfile $(DIST)/markdown-organiser-linux-x64
	@echo "Building for Linux ARM64..."
	$(BUN) build --compile --target=bun-linux-arm64 ./$(ENTRY) --outfile $(DIST)/markdown-organiser-linux-arm64

.PHONY: build-macos
build-macos:
	@echo "Building for macOS Intel..."
	$(BUN) build --compile --target=bun-darwin-x64 ./$(ENTRY) --outfile $(DIST)/markdown-organiser-macos-x64
	@echo "Building for macOS Apple Silicon..."
	$(BUN) build --compile --target=bun-darwin-arm64 ./$(ENTRY) --outfile $(DIST)/markdown-organiser-macos-arm64

.PHONY: build-windows
build-windows:
	@echo "Building for Windows x64..."
	$(BUN) build --compile --target=bun-windows-x64 ./$(ENTRY) --outfile $(DIST)/markdown-organiser-windows.exe

.PHONY: build-all
build-all: build-linux build-macos build-windows
	@echo "All platform builds complete!"

.PHONY: install
install:
	$(BUN) install

.PHONY: clean
clean:
	rm -rf $(DIST)
