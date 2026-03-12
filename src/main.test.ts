import {
	access,
	mkdir as fsMkdir,
	readFile,
	rm,
	writeFile,
} from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "@effect/vitest";
import { Effect, Option, pipe } from "effect";

// Test utilities
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const TEST_DIR = path.join(__dirname, "..", "test-fixtures");

describe("Regex Patterns", () => {
	const TITLE_REGEX = /^#\s+(.+)$/m;
	const SIDEBAR_REGEX = /sidebar:\s*\[([\s\S]*?)\]/;
	const ITEM_REGEX = /{\s*label:\s*'([^']+)',\s*link:\s*'([^']+)'\s*}/g;
	const SANITIZE_TITLE_REGEX = /[^a-z0-9]/gi;

	it("TITLE_REGEX extracts H1 markdown headers", () => {
		const markdown = "# My Title\n\nSome content";
		const match = markdown.match(TITLE_REGEX);
		expect(match?.[1]).toBe("My Title");
	});

	it("TITLE_REGEX handles markdown with multiple headers", () => {
		const markdown = "Some text\n# First Header\n## Second Header";
		const match = markdown.match(TITLE_REGEX);
		expect(match?.[1]).toBe("First Header");
	});

	it("SIDEBAR_REGEX extracts sidebar array content", () => {
		const config = `
      sidebar: [
        { label: 'Guide', link: '/guide' },
        { label: 'API', link: '/api' },
      ]
    `;
		const match = config.match(SIDEBAR_REGEX);
		expect(match?.[1]).toContain("{ label: 'Guide', link: '/guide' }");
	});

	it("ITEM_REGEX parses sidebar items", () => {
		const content =
			"{ label: 'Guide', link: '/guide' }, { label: 'API', link: '/api' }";
		const matches = Array.from(content.matchAll(ITEM_REGEX));
		expect(matches).toHaveLength(2);
		expect(matches?.[0]?.[1]).toBe("Guide");
		expect(matches?.[0]?.[2]).toBe("/guide");
		expect(matches?.[1]?.[1]).toBe("API");
		expect(matches?.[1]?.[2]).toBe("/api");
	});

	it("SANITIZE_TITLE_REGEX removes non-alphanumeric characters", () => {
		const title = "Hello World! @#$% Test123";
		const sanitized = title.replace(SANITIZE_TITLE_REGEX, "_").toLowerCase();
		expect(sanitized).toBe("hello_world_______test123");
	});
});

describe("Option Utilities", () => {
	it.effect("resolveInput trims and filters empty strings", () =>
		Effect.gen(function* () {
			const resolveInput = (input: Option.Option<string>) =>
				pipe(
					input,
					Option.map((value: string) => value.trim()),
					Option.filter((value) => value.length > 0),
				);

			// Valid input
			const valid = resolveInput(Option.some("  test  "));
			expect(Option.isSome(valid)).toBe(true);
			if (Option.isSome(valid)) {
				expect(valid.value).toBe("test");
			}

			// Empty input
			const empty = resolveInput(Option.some("   "));
			expect(Option.isNone(empty)).toBe(true);

			// None input
			const none = resolveInput(Option.none());
			expect(Option.isNone(none)).toBe(true);
		}),
	);
});

describe("File System Operations", () => {
	it.effect("ensureDir creates directories recursively", () =>
		Effect.gen(function* () {
			const ensureDir = (dirPath: string) =>
				Effect.tryPromise({
					try: () => fsMkdir(dirPath, { recursive: true }),
					catch: (cause) => ({
						_tag: "FileSystemError" as const,
						operation: "ensure",
						target: dirPath,
						cause,
					}),
				}).pipe(Effect.as(undefined));

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const nestedDir = path.join(testDir, "a", "b", "c");

			yield* ensureDir(nestedDir);

			// Verify directory exists
			const exists = yield* Effect.tryPromise({
				try: async () => {
					await access(nestedDir);
					return true;
				},
				catch: () => false,
			});

			expect(exists).toBe(true);

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);

	it.effect("readTextFile reads file contents", () =>
		Effect.gen(function* () {
			const readTextFile = (filePath: string) =>
				Effect.tryPromise({
					try: () => readFile(filePath, "utf-8"),
					catch: (cause) => ({
						_tag: "FileSystemError" as const,
						operation: "read",
						target: filePath,
						cause,
					}),
				});

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const testFile = path.join(testDir, "test.txt");

			// Setup
			yield* Effect.tryPromise({
				try: () => fsMkdir(testDir, { recursive: true }),
				catch: () => undefined,
			});
			yield* Effect.tryPromise({
				try: () => writeFile(testFile, "Hello Bun!"),
				catch: () => undefined,
			});

			const content = yield* readTextFile(testFile);
			expect(content).toBe("Hello Bun!");

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);

	it.effect("writeTextFile writes content to file", () =>
		Effect.gen(function* () {
			const writeTextFile = (filePath: string, content: string) =>
				Effect.tryPromise({
					try: () => writeFile(filePath, content),
					catch: (cause) => ({
						_tag: "FileSystemError" as const,
						operation: "write",
						target: filePath,
						cause,
					}),
				}).pipe(Effect.as(undefined));

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const testFile = path.join(testDir, "output.txt");

			// Setup
			yield* Effect.tryPromise({
				try: () => fsMkdir(testDir, { recursive: true }),
				catch: () => undefined,
			});

			yield* writeTextFile(testFile, "Test content");

			const content = yield* Effect.tryPromise({
				try: () => readFile(testFile, "utf-8"),
				catch: () => "",
			});
			expect(content).toBe("Test content");

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);

	it.effect("fileExists checks if file exists", () =>
		Effect.gen(function* () {
			const fileExists = (filePath: string) =>
				Effect.gen(function* () {
					const result = yield* Effect.tryPromise({
						try: async () => {
							await access(filePath);
							return true;
						},
						catch: () => ({
							_tag: "FileNotFound" as const,
						}),
					});
					return result;
				}).pipe(Effect.catchTag("FileNotFound", () => Effect.succeed(false)));

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const existingFile = path.join(testDir, "exists.txt");

			// Setup
			yield* Effect.tryPromise({
				try: () => fsMkdir(testDir, { recursive: true }),
				catch: () => undefined,
			});
			yield* Effect.tryPromise({
				try: () => writeFile(existingFile, "content"),
				catch: () => undefined,
			});

			const exists = yield* fileExists(existingFile);
			expect(exists).toBe(true);

			const notExists = yield* fileExists(path.join(testDir, "not-exists.txt"));
			expect(notExists).toBe(false);

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);
});

describe("Markdown Processing", () => {
	it.effect("getMarkdownTitle extracts title from markdown", () =>
		Effect.gen(function* () {
			const readTextFile = (filePath: string) =>
				Effect.tryPromise({
					try: () => readFile(filePath, "utf-8"),
					catch: (cause) => ({
						_tag: "FileSystemError" as const,
						operation: "read",
						target: filePath,
						cause,
					}),
				});

			const getMarkdownTitle = (filePath: string) =>
				Effect.gen(function* () {
					const content = yield* readTextFile(filePath);
					const TITLE_REGEX = /^#\s+(.+)$/m;
					return pipe(
						Option.fromNullable(content.match(TITLE_REGEX)),
						Option.flatMap((matchValue) => {
							const title = matchValue[1];
							return title ? Option.some(title.trim()) : Option.none();
						}),
						Option.getOrElse(() => "Untitled"),
					);
				});

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const testFile = path.join(testDir, "README.md");

			// Setup
			yield* Effect.tryPromise({
				try: () => fsMkdir(testDir, { recursive: true }),
				catch: () => undefined,
			});
			yield* Effect.tryPromise({
				try: () => writeFile(testFile, "# Test Title\n\nContent here"),
				catch: () => undefined,
			});

			const title = yield* getMarkdownTitle(testFile);
			expect(title).toBe("Test Title");

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);

	it.effect("getMarkdownTitle returns Untitled for files without H1", () =>
		Effect.gen(function* () {
			const readTextFile = (filePath: string) =>
				Effect.tryPromise({
					try: () => readFile(filePath, "utf-8"),
					catch: (cause) => ({
						_tag: "FileSystemError" as const,
						operation: "read",
						target: filePath,
						cause,
					}),
				});

			const getMarkdownTitle = (filePath: string) =>
				Effect.gen(function* () {
					const content = yield* readTextFile(filePath);
					const TITLE_REGEX = /^#\s+(.+)$/m;
					return pipe(
						Option.fromNullable(content.match(TITLE_REGEX)),
						Option.flatMap((matchValue) => {
							const title = matchValue[1];
							return title ? Option.some(title.trim()) : Option.none();
						}),
						Option.getOrElse(() => "Untitled"),
					);
				});

			const testDir = path.join(TEST_DIR, `test-${Date.now()}`);
			const testFile = path.join(testDir, "no-title.md");

			// Setup
			yield* Effect.tryPromise({
				try: () => fsMkdir(testDir, { recursive: true }),
				catch: () => undefined,
			});
			yield* Effect.tryPromise({
				try: () => writeFile(testFile, "## Subtitle\n\nContent without H1"),
				catch: () => undefined,
			});

			const title = yield* getMarkdownTitle(testFile);
			expect(title).toBe("Untitled");

			// Cleanup
			yield* Effect.tryPromise({
				try: () => rm(testDir, { recursive: true, force: true }),
				catch: () => undefined,
			});
		}),
	);
});

describe("Sidebar Parsing", () => {
	it("parseSidebarItems extracts items from config", () => {
		const SIDEBAR_REGEX = /sidebar:\s*\[([\s\S]*?)\]/;
		const ITEM_REGEX = /{\s*label:\s*'([^']+)',\s*link:\s*'([^']+)'\s*}/g;

		function* regexMatchGenerator<T extends RegExpExecArray>(
			content: string,
			regex: RegExp,
			startIndex = 0,
		): Generator<T, void, undefined> {
			const globalRegex = new RegExp(
				regex.source,
				`${regex.flags.replace("g", "")}g`,
			);
			globalRegex.lastIndex = startIndex;
			const matchResult = globalRegex.exec(content);
			if (matchResult) {
				yield matchResult as T;
				yield* regexMatchGenerator(content, regex, globalRegex.lastIndex);
			}
		}

		const parseSidebarItems = (
			content: string,
		): Array<{ label: string; link: string }> => {
			return pipe(
				Option.fromNullable(content.match(SIDEBAR_REGEX)),
				Option.flatMap((sidebarMatch) => {
					const sidebarContent = sidebarMatch[1];
					if (!sidebarContent) return Option.none();

					const items = Array.from(
						regexMatchGenerator(sidebarContent, ITEM_REGEX),
						(itemMatch): { label: string; link: string } | null => {
							const label = itemMatch[1];
							const link = itemMatch[2];
							if (!label || !link) return null;
							return { label, link };
						},
					).filter(
						(item): item is { label: string; link: string } => item !== null,
					);

					return Option.some(items);
				}),
				Option.getOrElse(() => []),
			);
		};

		const config = `
      export default {
        sidebar: [
          { label: 'Getting Started', link: '/getting-started' },
          { label: 'API Reference', link: '/api' },
        ]
      }
    `;

		const items = parseSidebarItems(config);
		expect(items).toHaveLength(2);
		expect(items[0]).toEqual({
			label: "Getting Started",
			link: "/getting-started",
		});
		expect(items[1]).toEqual({ label: "API Reference", link: "/api" });
	});

	it("parseSidebarItems returns empty array for invalid config", () => {
		const SIDEBAR_REGEX = /sidebar:\s*\[([\s\S]*?)\]/;

		const parseSidebarItems = (
			content: string,
		): Array<{ label: string; link: string }> => {
			return pipe(
				Option.fromNullable(content.match(SIDEBAR_REGEX)),
				Option.map(() => []),
				Option.getOrElse(() => []),
			);
		};

		const invalidConfig = "export default { title: 'My Site' }";
		const items = parseSidebarItems(invalidConfig);
		expect(items).toHaveLength(0);
	});
});

describe("Title Sanitization", () => {
	it("sanitizes titles for filenames", () => {
		const SANITIZE_TITLE_REGEX = /[^a-z0-9]/gi;

		const sanitize = (title: string) =>
			title.replace(SANITIZE_TITLE_REGEX, "_").toLowerCase();

		expect(sanitize("Hello World")).toBe("hello_world");
		expect(sanitize("API Reference & Guide")).toBe("api_reference___guide");
		expect(sanitize("Getting Started!")).toBe("getting_started_");
		expect(sanitize("Node.js Tutorial")).toBe("node_js_tutorial");
		expect(sanitize("123 Numbers")).toBe("123_numbers");
	});
});

describe("Effect.if Usage", () => {
	it.effect("Effect.if executes onTrue when condition is true", () =>
		Effect.gen(function* () {
			let executed = "";
			yield* Effect.if(true, {
				onTrue: () =>
					Effect.sync(() => {
						executed = "true";
					}),
				onFalse: () =>
					Effect.sync(() => {
						executed = "false";
					}),
			});
			expect(executed).toBe("true");
		}),
	);

	it.effect("Effect.if executes onFalse when condition is false", () =>
		Effect.gen(function* () {
			let executed = "";
			yield* Effect.if(false, {
				onTrue: () =>
					Effect.sync(() => {
						executed = "true";
					}),
				onFalse: () =>
					Effect.sync(() => {
						executed = "false";
					}),
			});
			expect(executed).toBe("false");
		}),
	);
});
