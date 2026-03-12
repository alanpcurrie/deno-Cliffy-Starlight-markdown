import { mkdir } from "node:fs/promises";
import path from "node:path";
import { Command, Options, Prompt } from "@effect/cli";
import { BunContext, BunRuntime } from "@effect/platform-bun";
import { Data, Effect, Option, flow, pipe } from "effect";

// Regex patterns for markdown and config parsing
const TITLE_REGEX = /^#\s+(.+)$/m;
const SIDEBAR_REGEX = /sidebar:\s*\[([\s\S]*?)\]/;
const ITEM_REGEX = /{\s*label:\s*'([^']+)',\s*link:\s*'([^']+)'\s*}/g;
const SANITIZE_TITLE_REGEX = /[^a-z0-9]/gi;

// Template for matching existing sidebar items by link
const getExistingItemRegex = (link: string) =>
	new RegExp(`(label:\\s*['"])([^'"]+)(['"]\\s*,\\s*link:\\s*['"]${link}['"])`);

class FileSystemError extends Data.TaggedError("FileSystemError")<{
	readonly operation: string;
	readonly target: string;
	readonly cause: unknown;
}> {
	override get message() {
		return `Failed to ${this.operation} ${this.target}`;
	}
}

const readTextFile = (filePath: string) =>
	Effect.tryPromise({
		try: () => Bun.file(filePath).text(),
		catch: (cause) =>
			new FileSystemError({ operation: "read", target: filePath, cause }),
	});

const writeTextFile = (filePath: string, content: string) =>
	Effect.tryPromise({
		try: () => Bun.write(filePath, content),
		catch: (cause) =>
			new FileSystemError({ operation: "write", target: filePath, cause }),
	}).pipe(Effect.as(undefined));

const ensureDir = (dirPath: string) =>
	Effect.tryPromise({
		try: () => mkdir(dirPath, { recursive: true }),
		catch: (cause) =>
			new FileSystemError({ operation: "ensure", target: dirPath, cause }),
	}).pipe(Effect.as(undefined));

const copyFile = (source: string, destination: string) =>
	Effect.gen(function* (_) {
		const data = yield* _(readTextFile(source));
		yield* _(ensureDir(path.dirname(destination)));
		yield* _(writeTextFile(destination, data));
	});

const fileExists = (filePath: string) =>
	Effect.tryPromise({
		try: () => Bun.file(filePath).exists(),
		catch: (cause) =>
			new FileSystemError({ operation: "stat", target: filePath, cause }),
	});

function* regexMatchGenerator<T extends RegExpExecArray>(
	content: string,
	regex: RegExp,
	transform: (match: RegExpExecArray) => T = (match) => match as T,
	startIndex = 0,
): Generator<T, void, undefined> {
	const globalRegex = new RegExp(
		regex.source,
		`${regex.flags.replace("g", "")}g`,
	);
	globalRegex.lastIndex = startIndex;
	const matchResult = globalRegex.exec(content);
	if (matchResult) {
		yield transform(matchResult);
		yield* regexMatchGenerator(
			content,
			globalRegex,
			transform,
			globalRegex.lastIndex,
		);
	}
}

function parseSidebarItems(
	content: string,
): Array<{ label: string; link: string }> {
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
}

const getMarkdownTitle = (filePath: string) =>
	Effect.gen(function* (_) {
		const content = yield* _(readTextFile(filePath));
		return pipe(
			Option.fromNullable(content.match(TITLE_REGEX)),
			Option.flatMap((matchValue) => {
				const title = matchValue[1];
				return title ? Option.some(title.trim()) : Option.none();
			}),
			Option.getOrElse(() => "Untitled"),
		);
	});

const updateAstroConfig = (
	configPath: string,
	newItem: { label: string; link: string },
) =>
	Effect.gen(function* (_) {
		const content = yield* _(readTextFile(configPath));
		const existingItems = parseSidebarItems(content);
		const pattern = getExistingItemRegex(newItem.link);

		const updateExisting = (current: string) =>
			Effect.gen(function* (__) {
				yield* __(
					Effect.logWarning(
						`Item with link '${newItem.link}' already exists. Updating if necessary.`,
					),
				);
				const updatedContent = current.replace(pattern, `$1${newItem.label}$3`);
				if (updatedContent !== current) {
					yield* __(writeTextFile(configPath, updatedContent));
					yield* __(Effect.logInfo(`Updated existing item: ${newItem.label}`));
				} else {
					yield* __(Effect.logInfo(`No changes needed for: ${newItem.label}`));
				}
			});

		const addNew = (current: string) =>
			Effect.gen(function* (__) {
				const updatedContent = current.replace(
					SIDEBAR_REGEX,
					(_, sidebarContent: string) =>
						`sidebar: [${sidebarContent}\n    { label: '${newItem.label}', link: '${newItem.link}' },]`,
				);
				yield* __(writeTextFile(configPath, updatedContent));
				yield* __(
					Effect.logInfo(`Added new item to Astro config: ${newItem.label}`),
				);
			});

		const itemExists = existingItems.some((item) => item.link === newItem.link);
		return yield* _(
			Effect.if(itemExists, {
				onTrue: () => updateExisting(content),
				onFalse: () => addNew(content),
			}),
		);
	});

const processReadmeFile = (params: {
	filePath: string;
	guidesDir: string;
	configPath: string;
}) =>
	Effect.gen(function* (_) {
		const title = yield* _(getMarkdownTitle(params.filePath));
		const sanitisedTitle = title
			.replace(SANITIZE_TITLE_REGEX, "_")
			.toLowerCase();
		const newFileName = `${sanitisedTitle}.md`;
		const newPath = path.join(params.guidesDir, newFileName);

		yield* _(copyFile(params.filePath, newPath));
		yield* _(Effect.logInfo(`Copied ${params.filePath} to ${newPath}`));

		const link = `/guides/${sanitisedTitle}`;
		yield* _(updateAstroConfig(params.configPath, { label: title, link }));
	});

const listReadmeFiles = (inputDir: string, ignoreDirs: Array<string>) =>
	Effect.tryPromise({
		try: async () => {
			const glob = new Bun.Glob("**/README.md");
			const files: Array<string> = [];
			for await (const filePath of glob.scan({
				cwd: inputDir,
				onlyFiles: true,
				absolute: true,
			})) {
				// Filter out ignored directories manually
				if (!ignoreDirs.some((dir) => filePath.includes(`/${dir}/`))) {
					files.push(filePath);
				}
			}
			return files;
		},
		catch: (cause) =>
			new FileSystemError({ operation: "scan", target: inputDir, cause }),
	});

const organiseReadmeFiles = (
	inputDir: string,
	outputDir: string,
	configPath: string,
) =>
	Effect.gen(function* (_) {
		const ignoreDirs = ["node_modules", ".git", "dist", "build", "docs"];
		const guidesDir = path.join(outputDir, "docs", "guides");
		yield* _(ensureDir(guidesDir));
		const files = yield* _(listReadmeFiles(inputDir, ignoreDirs));
		yield* _(
			Effect.forEach(files, (filePath) =>
				processReadmeFile({
					filePath,
					guidesDir,
					configPath,
				}),
			),
		);
		yield* _(Effect.logInfo("Organisation complete!"));
	});

const resolveInput = flow(
	Option.map((value: string) => value.trim()),
	Option.filter((value) => value.length > 0),
);

const markdownOrganiser = Command.make(
	"markdown-organiser",
	{
		input: Options.text("input")
			.pipe(Options.withAlias("i"))
			.pipe(Options.optional),
		config: Options.text("config")
			.pipe(Options.withAlias("c"))
			.pipe(Options.withDefault("./docs/astro.config.mjs")),
	},
	({ input, config }) =>
		Effect.gen(function* (_) {
			const resolvedInput = resolveInput(input);
			const inputDir = yield* _(
				Option.isSome(resolvedInput)
					? Effect.succeed(resolvedInput.value)
					: Prompt.text({
							message: "Enter input directory path",
							default: ".",
						}),
			);

			// config has a default, so it's always a string
			const configPath = config;

			const outputDir = path.join("docs", "src", "content");

			const configExists = yield* _(fileExists(configPath));
			yield* _(
				Effect.if(configExists, {
					onTrue: () => organiseReadmeFiles(inputDir, outputDir, configPath),
					onFalse: () =>
						Effect.fail(
							new FileSystemError({
								operation: "access",
								target: configPath,
								cause: new Error("Astro config file not found"),
							}),
						),
				}),
			);
		}),
);

const cli = Command.run(markdownOrganiser, {
	name: "markdown-organiser",
	version: "0.1.0",
});

cli(process.argv).pipe(Effect.provide(BunContext.layer), BunRuntime.runMain);
