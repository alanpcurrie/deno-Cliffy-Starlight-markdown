# Bun Cliffy Starlight markdown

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

The resulting binary will be written to the `dist` directory. Distribute it to machines that have Bun-compatible runtimes.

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

## Contributing

Please read [CONTRIBUTING.md](CONTRIBUTING.md) for details on our code of conduct and the process for submitting pull requests.

## License

This project is licensed under the MIT License - see the [LICENSE.md](LICENSE.md) file for details.
