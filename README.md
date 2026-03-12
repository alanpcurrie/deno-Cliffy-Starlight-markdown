# Bun Effect Starlight markdown

![Logo](logo-min.png)

# Markdown Organiser for Starlight Documentation

This project is a Bun-based tool that organises `README.md` files into a Starlight documentation structure. It automates the process of integrating markdown files into an Astro + Starlight site while preserving the original command-line experience using the Effect runtime and `@effect/cli` prompts.

## Project Overview

The Markdown Organiser performs the following main functions:

1. Searches for `README.md` files in a specified directory and its subdirectories.
2. Extracts titles from the markdown files.
3. Copies the `README.md` files to a designated output directory, renaming them based on their titles.
4. Updates an `astro.config.mjs` configuration file with new sidebar items for each processed markdown file.

This tool is useful for projects that want to automatically generate documentation from scattered README files across a repository.

## Key Features

- **Markdown Processing**: Extracts titles and content from README.md files.
- **File Organisation**: Copies and renames markdown files to a structured documentation directory using Bun's filesystem primitives.
- **Starlight Config Management**: Automatically updates the Starlight configuration with new sidebar items.
- **Effect Runtime**: Uses `@effect/cli` for option parsing and prompting, maintaining a declarative functional workflow.

## Requirements

- [Bun](https://bun.sh/) v1.0 or newer

Install dependencies after cloning the repository:

```bash
bun install
```

## Scripts

The project defines the following Bun scripts:

- `dev`: Run the main script in watch mode.
  ```bash
  bun run --watch src/main.ts
  ```
- `start`: Execute the CLI once.
  ```bash
  bun run src/main.ts
  ```
- `build`: Produce a distributable binary using Bun's compiler.
  ```bash
  bun build ./src/main.ts --compile --outfile dist/markdown-organiser
  ```
- `test`: Run the test suite.
  ```bash
  bun test
  ```
- `test:watch`: Run tests in watch mode.
  ```bash
  bun test --watch
  ```

## Main Functions

1. `getMarkdownTitle`: Extracts the title from a markdown file.
2. `parseSidebarItems`: Parses existing sidebar items from the Starlight config.
3. `updateAstroConfig`: Updates the Astro config file with new sidebar items.
4. `processReadmeFile`: Processes a single README.md file, copying it to the guides directory and updating the Astro config.
5. `organiseReadmeFiles`: Main function that walks through the input directory and processes README files.

## Building From Source

After installing dependencies you can generate a standalone executable with Bun:

```bash
bun build ./src/main.ts --compile --outfile dist/markdown-organiser
```

The resulting binary will be written to the `dist` directory and is completely standalone (no Bun runtime required).

### Cross-Platform Compilation

Bun supports cross-compilation for multiple platforms:

```bash
# Linux x64
bun build --compile --target=bun-linux-x64 ./src/main.ts --outfile dist/markdown-organiser-linux

# Linux ARM64
bun build --compile --target=bun-linux-arm64 ./src/main.ts --outfile dist/markdown-organiser-linux-arm64

# macOS Intel
bun build --compile --target=bun-darwin-x64 ./src/main.ts --outfile dist/markdown-organiser-macos-x64

# macOS Apple Silicon
bun build --compile --target=bun-darwin-arm64 ./src/main.ts --outfile dist/markdown-organiser-macos-arm64

# Windows x64
bun build --compile --target=bun-windows-x64 ./src/main.ts --outfile dist/markdown-organiser-windows.exe
```

## Running the Project

To run the project in development mode:

```bash
bun run --watch src/main.ts
```

To invoke the CLI directly:

```bash
bun run src/main.ts
```

Follow the prompts to specify the input directory and Starlight config file path, or pass the `--input` and `--config` options to skip the interactive questions.

## Validating Against Sample Docs

The repository includes a `docs/` folder that mirrors the structure of a Starlight project. Run the CLI against the sample docs to confirm README copying and sidebar updates:

```bash
bun run src/main.ts --input . --config ./docs/astro.config.mjs
```

This command reads markdown files from the repository root, writes organised guides into `docs/src/content/docs/guides`, and mutates `docs/astro.config.mjs` using Bun's file APIs.

## Using in CI/CD

You can run `markdown-organiser` as part of your CI/CD pipeline to generate Starlight documentation from README files during every build. There are two approaches: using a pre-built release binary, or running directly with Bun.

### Option A: Download the release binary

If you publish releases via the included workflow, you can download the compiled binary in your docs pipeline. This avoids installing Bun or project dependencies.

```yaml
# .github/workflows/docs.yml
name: Build Docs

on:
  push:
    branches: [main]

jobs:
  build-docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Download markdown-organiser
        run: |
          gh release download --pattern 'markdown-organiser-linux-x64' --dir ./bin
          chmod +x ./bin/markdown-organiser-linux-x64
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}

      - name: Generate docs from READMEs
        run: ./bin/markdown-organiser-linux-x64 --input . --config ./docs/astro.config.mjs

      - name: Install docs dependencies
        run: npm install --prefix docs

      - name: Build Starlight site
        run: npm run build --prefix docs
```

### Option B: Run with Bun directly

If you prefer not to use a pre-built binary, install Bun and run the source directly.

```yaml
# .github/workflows/docs.yml
name: Build Docs

on:
  push:
    branches: [main]

jobs:
  build-docs:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Bun
        uses: oven-sh/setup-bun@v2
        with:
          bun-version: latest

      - name: Install dependencies
        run: bun install

      - name: Generate docs from READMEs
        run: bun run src/main.ts --input . --config ./docs/astro.config.mjs

      - name: Install docs dependencies
        run: npm install --prefix docs

      - name: Build Starlight site
        run: npm run build --prefix docs
```

### CLI flags reference

| Flag | Short | Description | Default |
|------|-------|-------------|---------|
| `--input` | `-i` | Root directory to scan for README.md files | Prompts interactively |
| `--config` | `-c` | Path to the Astro config file | `./docs/astro.config.mjs` |

> **Note:** Always pass `--input` in CI to avoid the interactive prompt, which will hang in a non-TTY environment.

### Deploying to GitHub Pages

To publish the built Starlight site, add a deployment step after the build:

```yaml
      - name: Deploy to GitHub Pages
        uses: peaceiris/actions-gh-pages@v4
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./docs/dist
```

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

## License

This project is licensed under the MIT License - see the [LICENSE.md](LICENSE.md) file for details.
