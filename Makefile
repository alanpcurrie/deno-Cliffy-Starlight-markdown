# Bun helper Makefile

BUN = bun
ENTRY = src/main.ts
DIST = dist

.PHONY: help
help:
	@echo "Bun helper Makefile"
	@echo "===================="
	@echo "make run           : Run the CLI once"
	@echo "make dev           : Run the CLI in watch mode"
	@echo "make build         : Compile the CLI to a standalone binary"
	@echo "make install       : Install dependencies"
	@echo "make clean         : Remove build artefacts"

.PHONY: run
dev:
	$(BUN) run --watch $(ENTRY)

.PHONY: run
run:
	$(BUN) run $(ENTRY)

.PHONY: build
build:
	$(BUN) build ./$(ENTRY) --compile --outfile $(DIST)/markdown-organiser

.PHONY: install
install:
	$(BUN) install

.PHONY: clean
clean:
	rm -rf $(DIST)
