import { Effect, Option, pipe } from "effect";
import { Cli, Command, Options, Prompt } from "@effect/cli";
import { NodeRuntime } from "@effect/platform-node";
import path from "node:path";
import { P, match } from "ts-pattern";

const TITLE_REGEX = /^#\s+(.+)$/m;
const SIDEBAR_REGEX = /sidebar:\s*\[([\s\S]*?)\]/;
const ITEM_REGEX = /{\s*label:\s*'([^']+)',\s*link:\s*'([^']+)'\s*}/g;

class FileSystemError extends Error {
  readonly _tag = "FileSystemError";

  constructor(
    readonly operation: string,
    readonly target: string,
    readonly cause: unknown,
  ) {
    super(`Failed to ${operation} ${target}`);
  }
}

const readTextFile = (filePath: string) =>
  Effect.tryPromise({
    try: () => Bun.file(filePath).text(),
    catch: (cause) => new FileSystemError("read", filePath, cause),
  });

const writeTextFile = (filePath: string, content: string) =>
  Effect.tryPromise({
    try: () => Bun.write(filePath, content),
    catch: (cause) => new FileSystemError("write", filePath, cause),
  }).pipe(Effect.map(() => undefined));

const ensureDir = (dirPath: string) =>
  Effect.tryPromise({
    try: () => Bun.mkdir(dirPath, { recursive: true }),
    catch: (cause) => new FileSystemError("ensure", dirPath, cause),
  }).pipe(Effect.map(() => undefined));

const copyFile = (source: string, destination: string) =>
  Effect.gen(function* (_) {
    const data = yield* _(readTextFile(source));
    yield* _(ensureDir(path.dirname(destination)));
    yield* _(writeTextFile(destination, data));
  });

const fileExists = (filePath: string) =>
  Effect.tryPromise({
    try: () => Bun.file(filePath).exists(),
    catch: (cause) => new FileSystemError("stat", filePath, cause),
  });

function* regexMatchGenerator<T extends RegExpExecArray>(
  content: string,
  regex: RegExp,
  transform: (match: RegExpExecArray) => T = (match) => match as T,
  startIndex = 0,
): Generator<T, void, undefined> {
  const globalRegex = new RegExp(regex.source, regex.flags.replace("g", "") + "g");
  globalRegex.lastIndex = startIndex;
  const matchResult = globalRegex.exec(content);
  if (matchResult) {
    yield transform(matchResult);
    yield* regexMatchGenerator(content, globalRegex, transform, globalRegex.lastIndex);
  }
}

function parseSidebarItems(content: string): Array<{ label: string; link: string }> {
  return match(content.match(SIDEBAR_REGEX))
    .with(P.not(P.nullish), (sidebarMatch) =>
      Array.from(
        regexMatchGenerator(sidebarMatch[1], ITEM_REGEX),
        (itemMatch) => ({
          label: itemMatch[1],
          link: itemMatch[2],
        }),
      ),
    )
    .otherwise(() => []);
}

const getMarkdownTitle = (filePath: string) =>
  Effect.gen(function* (_) {
    const content = yield* _(readTextFile(filePath));
    return match(content.match(TITLE_REGEX))
      .with(P.not(P.nullish), (matchValue) => matchValue[1].trim())
      .otherwise(() => "Untitled");
  });

const updateAstroConfig = (configPath: string, newItem: { label: string; link: string }) =>
  Effect.gen(function* (_) {
    const content = yield* _(readTextFile(configPath));
    const existingItems = parseSidebarItems(content);
    const getExistingItem = (link: string) =>
      new RegExp(`(label:\\s*['"])([^'"]+)(['"]\\s*,\\s*link:\\s*['"]${link}['"])`);
    const pattern = getExistingItem(newItem.link);

    const updateExisting = (current: string) =>
      Effect.gen(function* (__) {
        yield* __(Effect.logWarning(`Item with link '${newItem.link}' already exists. Updating if necessary.`));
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
        yield* __(Effect.logInfo(`Added new item to Astro config: ${newItem.label}`));
      });

    return yield* _(
      match({ existingItems })
        .with(
          { existingItems: P.array({ link: P.when((link) => link === newItem.link) }) },
          () => updateExisting(content),
        )
        .otherwise(() => addNew(content)),
    );
  });

const processReadmeFile = (params: {
  filePath: string;
  guidesDir: string;
  configPath: string;
}) =>
  Effect.gen(function* (_) {
    const title = yield* _(getMarkdownTitle(params.filePath));
    const sanitisedTitle = title.replace(/[^a-z0-9]/gi, "_").toLowerCase();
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
      const ignore = ignoreDirs.map((dir) => `**/${dir}/**`);
      const glob = new Bun.Glob("**/README.md");
      const files: Array<string> = [];
      for await (const filePath of glob.scan({
        cwd: inputDir,
        onlyFiles: true,
        absolute: true,
        ignore,
      })) {
        files.push(filePath);
      }
      return files;
    },
    catch: (cause) => new FileSystemError("scan", inputDir, cause),
  });

const organiseReadmeFiles = (inputDir: string, outputDir: string, configPath: string) =>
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
        })),
    );
    yield* _(Effect.logInfo("Organisation complete!"));
  });

const resolveInput = (input?: string) =>
  pipe(
    input,
    Option.fromNullable,
    Option.map((value) => value.trim()),
    Option.filter((value) => value.length > 0),
  );

const markdownOrganiser = Command.make(
  "markdown-organiser",
  {
    input: Options.text("input").pipe(Options.withAlias("i")).pipe(Options.optional),
    config: Options.text("config")
      .pipe(Options.withAlias("c"))
      .pipe(Options.optional)
      .pipe(Options.withDefault("./docs/astro.config.mjs")),
  },
  ({ input, config }) =>
    Effect.gen(function* (_) {
      const inputDir = yield* _(
        pipe(
          resolveInput(input),
          Option.match({
            onSome: (value) => Effect.succeed(value),
            onNone: () =>
              Prompt.text({
                message: "Enter input directory path",
                default: ".",
              }),
          }),
        ),
      );

      const configPath = yield* _(
        pipe(
          resolveInput(config),
          Option.match({
            onSome: (value) => Effect.succeed(value),
            onNone: () =>
              Prompt.text({
                message: "Enter path to Astro config file (astro.config.mjs)",
                default: "./docs/astro.config.mjs",
              }),
          }),
        ),
      );

      const outputDir = path.join("docs", "src", "content");

      const configExists = yield* _(fileExists(configPath));
      yield* _(
        match(configExists)
          .with(true, () => organiseReadmeFiles(inputDir, outputDir, configPath))
          .otherwise(() =>
            Effect.fail(
              new FileSystemError("access", configPath, new Error("Astro config file not found")),
            ),
          ),
      );
    }),
);

const cli = Cli.make({
  name: "markdown-organiser",
  version: "0.1.0",
  command: markdownOrganiser,
});

const program = Cli.run(cli, process.argv);

NodeRuntime.runMain(program);
