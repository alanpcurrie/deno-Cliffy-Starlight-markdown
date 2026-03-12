# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

A Bun-based CLI tool that organizes README.md files into a Starlight documentation structure. The tool searches for README files, extracts their titles, copies them to a Starlight docs directory, and automatically updates the Astro config with sidebar entries.

Built with:
- **Bun runtime** for filesystem operations and compilation
- **Effect** for functional effect management and data modeling
- **@effect/cli** for CLI option parsing and interactive prompts
- **@effect/platform-bun** for Bun-specific Effect integrations

## Development Commands

### Running the CLI
```bash
bun run dev              # Run with watch mode (auto-restarts on changes)
bun run start            # Run once without watch mode
bun run src/main.ts      # Direct execution
```

### Building
```bash
# Current platform
bun build ./src/main.ts --compile --outfile dist/markdown-organiser

# Cross-platform (examples)
bun build --compile --target=bun-linux-x64 ./src/main.ts --outfile dist/markdown-organiser-linux
bun build --compile --target=bun-windows-x64 ./src/main.ts --outfile dist/markdown-organiser.exe
bun build --compile --target=bun-darwin-arm64 ./src/main.ts --outfile dist/markdown-organiser-macos
```

This creates standalone executables that don't require Bun runtime to be installed.

### Testing Against Sample Docs
```bash
bun run src/main.ts --input . --config ./docs/astro.config.mjs
```

This processes README files from the repository root and updates the sample Starlight config in the `docs/` folder.

## Architecture

### Core Effect-Based Pipeline

The application follows a functional programming approach using Effect:

1. **File Discovery**: `listReadmeFiles` uses Bun.Glob to scan for README.md files while ignoring `node_modules`, `.git`, `dist`, `build`, and `docs` directories.

2. **Markdown Processing**: `getMarkdownTitle` extracts H1 titles using regex pattern with Option-based error handling.

3. **File Operations**: `processReadmeFile` orchestrates copying files to the guides directory with sanitized filenames (replacing non-alphanumeric chars with underscores).

4. **Config Updates**: `updateAstroConfig` parses the existing Astro config sidebar using regex, then either updates existing entries or appends new ones using `Effect.if`.

### Effect Utilities

Custom Effect wrappers around Bun and Node.js APIs:
- `readTextFile`: Wraps `Bun.file().text()`
- `writeTextFile`: Wraps `Bun.write()`
- `ensureDir`: Wraps Node.js `fs/promises.mkdir()` with recursive option (Bun doesn't have native mkdir)
- `fileExists`: Wraps `Bun.file().exists()`
- `copyFile`: Orchestrates read + ensureDir + write operations

All use `Effect.tryPromise` with `Data.TaggedError("FileSystemError")` for consistent, serializable error handling.

### CLI Interface

The CLI uses `@effect/cli` with `Command.run` for declarative command definition:

**Options:**
- `--input` / `-i`: Input directory (prompts if not provided, defaults to ".")
- `--config` / `-c`: Astro config path (defaults to "./docs/astro.config.mjs")
- Built-in options: `--help`, `--version`, `--wizard`, `--log-level`, `--completions`

**Interactive Mode:** If `--input` isn't provided, the CLI uses `Prompt.text()` to ask interactively. The config option has a default value so it won't prompt.

**Runtime:** Uses `BunRuntime.runMain` with `BunContext.layer` for Bun-specific integrations.

### Idiomatic Effect Patterns

The codebase uses several Effect-idiomatic patterns:
- **Data.TaggedError**: Custom errors extend `Data.TaggedError` for automatic serialization
- **Effect.as**: Replacing values in Effect chains (e.g., `Effect.as(undefined)` instead of `Effect.map(() => undefined)`)
- **Effect.if**: Conditional logic using `Effect.if({ onTrue, onFalse })` instead of ternaries
- **flow**: Pure function composition using `flow()` instead of `pipe()` where appropriate
- **Option handling**: Using `Option.flatMap`, `Option.filter`, and `Option.getOrElse` for null-safe operations

### Regex-Based Parsing

Regex patterns defined as constants:
- `TITLE_REGEX`: Extracts H1 markdown headers (`/^#\s+(.+)$/m`)
- `SIDEBAR_REGEX`: Finds sidebar array in Astro config
- `ITEM_REGEX`: Parses individual sidebar items with label and link
- `SANITIZE_TITLE_REGEX`: Removes non-alphanumeric characters for filenames
- `getExistingItemRegex`: Template function for matching sidebar items by link

The `regexMatchGenerator` provides lazy iteration over regex matches using ES6 generators.

## Important Notes

- **Migration**: The project was migrated from Deno to Bun. The GitHub Actions workflow now uses Bun for cross-platform compilation.
- **Build System**: Uses Bun's `--compile` flag to create standalone executables. Supports cross-compilation for Linux (x64, ARM64), macOS (Intel, Apple Silicon), and Windows.
- **Output Structure**: Processed markdown files go to `docs/src/content/docs/guides/`
- **File Naming**: Titles are sanitized to lowercase with special characters replaced by underscores
- **Config Mutation**: The tool mutates the Astro config file in place using regex-based string replacement
- **Dependencies**: Removed ts-pattern in favor of native Effect patterns for better integration
