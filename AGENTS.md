# Working agreements

## The package

- `xprompt-js` is a TypeScript package published to npm: declarative, typed prompts, declared as
  chains. `section` declares text under a Markdown heading, in an XML-like tag or bare, with a
  renderer per placeholder; `prompt` composes sections, and branches with `when` and `match`;
  `render` starts each renderer's chain. Its public surface is what `src/index.ts` exports;
  anything else in `src/` is internal and may change.
- Every chain is immutable, as ok-or-error's `Result` is: a class with a private constructor, made
  by a named function (`section`, `prompt`, `render.list`), each method giving a new value. A method
  only one kind of value may call says so with a `this` type (`level` on a titled section only), so
  a misuse is a type error.
- A wrong declaration throws when it is declared, and is a type error where the types can tell: a
  placeholder without a renderer, a renderer without a placeholder, an invalid title. A reference
  to no section throws when the prompt renders, as a section may refer to one added after it. Only
  values a type cannot check (a missing value, a `NaN`) otherwise throw at render.
- Nothing is escaped, trimmed or serialized implicitly: each placeholder's renderer says how its value
  becomes text, and a string renders exactly as given.
- It runs in Node, Workers and browsers, so `src/` assumes no runtime's globals (`tsconfig.json`,
  `types: []`): a global it needs is declared where it is used.
- A change to the public surface is a breaking change unless it only adds (see commits, below).

## Code style

- Write clean, readable, maintainable code. Document it so that someone new to the codebase can
  understand what it does and decide what to change. Include examples for every edge case and
  calculation.
- Document with JSDoc (`/** … */`), so an editor shows it on hover: every function, class, method,
  type, constant and field gets its comment as JSDoc directly above it, and a file's overview is a
  JSDoc block at its top.
- Document inside bodies the same way: each group of lines that computes or decides something gets
  a JSDoc block directly above it, saying what it is, with an example in real values for every
  calculation (`"1.5m" → 1.5 × 60,000 = 90,000`). A body too long to document this way is split into
  small named functions. `//` is only for a one-line aside (a tool directive, a pointer elsewhere).
  `src/section.ts` shows the style.
- Tests mirror `src/` file for file: `src/section.ts` is tested in `test/section.test.ts`. Helpers
  shared by tests sit in `test/`, named for what they make.
- 100% test coverage, whatever it costs: the run fails below 100% (`thresholds: { 100: true }`).
- Test the code as it is: writing tests never changes `src/`, neither a test-only setting nor a type
  reshaped for a test's sake. A branch the rules above leave out of reach is raised with the person
  asking, not worked around in the source.
- Never mock a local module: our own code always runs in tests. Any third-party module may be faked.
- Never write Arabic in code: sources, tests and comments are in English.
- Prefer declarative code to imperative code.
- Logic over arrays and objects is written declaratively with the built-ins (`map`, `filter`,
  `find`, `some`…): never a loop or `reduce`. Repeating until something holds is a recursive
  function.
- No magic numbers. A number that means something (a threshold, a limit, a unit) is a named constant
  whose name or comment gives its unit: `if (gap > MAX_GAP_MONTHS)`, never `if (gap > 6)`. Plain
  arithmetic needs no name (`i + 1`, halving for a median).
- Enum values are lower kebab-case everywhere: TypeScript unions and string values
  (`full-time`, `in-progress`; never `full_time` or `InProgress`).
- File names are a single lower-case word; the folder carries the context. When one word can't say
  what the file is, nest it under folders that do. The only exceptions are names a tool fixes:
  `vitest.config.ts`.
- A function's name starts with a verb and says clearly what it does: `fillPlaceholders`,
  `resolveReferences`, `collectReferences`; never a bare noun (`headings`, `referable`) or a vague
  verb (`handle`, `keep`). Predicates read as questions (`isRecord`). Three exceptions, all public,
  so a declaration reads as the prompt it makes: what starts a chain, named for what it declares
  (`section`, `prompt`, `section.tag`, `render.list`); a draft's steps, named for what they set
  (`level`, `id`, `body`); and a renderer's methods, named as an array's are where it has one
  (`map`, `join`), and `or` for the text that stands in for nothing, so a chain reads as a sentence.
- Fields, parameters and options are named with one word when one says it; the type or object
  carries the context: an edit is `{ old, new, all: true }`, not `{ oldText, newText, replaceAll: true }`.
  When one word can't say it, nest the fields that share a word under it:
  `{ instructions: { md, html } }`, not `{ instructionsMd, instructionsHtml }`.
- A map (a `Record` or `Map`, field, parameter, variable or constant) is named for its value and its
  key, `<value>By<key>`, the value singular, ahead of the one-word rule above: `referenceById`,
  `rendererByName`; never `references` or `idReferences`.

## Tools

- Author files with the Write and Edit tools, never Bash heredocs, `sed -i` or `echo >`. Bash is for
  running things: builds, tests, git, searches. Never `npx`: run a binary with `pnpm exec`.
- Verify a change with `pnpm typecheck`, `pnpm test` and `pnpm lint`; `pnpm build` when it touches
  what is published (`src/`, `tsconfig.json`, `package.json`).
- Run anything that takes a while (tests, typechecking, linting, builds) in the background, and keep
  working on the tasks left, or take the user's next message, while it runs. Never sit waiting on
  it; read its result once it finishes.

## Docs and tickets

- A doc (any Markdown file we write) never exceeds 250 lines, whatever it costs. When an addition
  would push it past, tighten or cut what is there, or split a topic into its own file next to it.
- Keep only what a reader needs to understand and decide: the rules, the reasons behind them, and an
  example for every calculation. No filler, no repetition, and nothing the code or git history
  already says.
- A ticket's description stays under 100 lines, whatever it costs. Keep it very concise and direct:
  the goal, and only what the person asking has decided. Anything they have not decided is a
  question to ask them, not a detail to fill in.
- Draft a ticket first as a Markdown file in a temp directory (`./tmp/tickets/<short-kebab-summary>.md`)
  and show it to the user. Revise that file with them until they approve it. Only then create it.

## TypeScript

- Import local modules through `@/` with no extension: `@/render`, not `./render.js`. Tests import
  their helpers through `@test/`.
- A single-statement `if` goes on one line, without braces:
  `if (heading === undefined) throw new Error(\`Prompt refers to @${id}, …\`);`
- A condition never does the work it tests. A call that changes something or is awaited goes into a
  `const` named for what it answers, and the `if` or ternary reads that name:
  `const applied = state.apply(signal, payload); if (!applied) log.info(…);`, never
  `if (!state.apply(signal, payload))`. A check that only reads a value (`isRecord(value)`,
  `Array.isArray(values)`) may stay inline.
- No placeholder fallbacks (`?? ""`, `|| 0`) to paper over a missing value. Handle the missing case
  explicitly, or return `null` and let the caller decide. A documented default is not one: a named
  constant (`level ?? TOP_LEVEL`).
- No `try`/`catch`: a declaration or value that is wrong throws, with a message that names what
  (`Prompt placeholder {name} has no renderer`), and the caller decides.
- Never cast (`as T`). Narrow unknown data with a type guard that checks it (`isRecord`), and derive
  types from values (`(typeof UNITS)[number]`), not the other way round.
- Never read an array or tuple by position with brackets: no `items[0]`, `items[i]`, or `entry[1]`
  on an `Object.entries` pair, not even when the type says it is there. Use `.at(i)` and handle the
  `undefined` it can return, or destructure (`const [key, value] = entry`). Brackets are for
  records' keys only (`rendererByName[name]`).
- Minimise destructuring. Read an object's field where it is used (`frame.title`), never
  unpack it into locals first. Destructure only a tuple's items (above) and a function's object
  parameter.
- More than three parameters, or two or more with a boolean or number among them, become one object
  parameter: `writeHeading({ title, level })`.
- A ternary is only for a simple expression that fits on one line. Anything longer (nested,
  multi-line, an `await` inside) becomes a small function with early returns.

## Dependencies and commits

- No runtime dependencies: `dependencies` stays empty, so the package installs nothing else. What a
  dependency would do is written in `src/`; tooling (TypeScript, Vitest, Biome) is a dev dependency.
- Pin exact versions (`"vitest": "4.1.11"`, never `^` or `~`), so every upgrade is a deliberate
  manifest change. `savePrefix: ""` (`pnpm-workspace.yaml`) makes `pnpm add` do this; hand edits
  must too.
- Never mention the agent that co-authored a change: no `Co-Authored-By` trailer, no "Generated
  with …" line, in commits, pull requests, issues, comments or code.
- [Conventional Commits](https://www.conventionalcommits.org/): `<type>: <summary>`, e.g.
  `feat: pick a section by a discriminator`. Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`,
  `build`, `ci`, `chore`.
- Summary in the imperative mood, lower case, no trailing period.
- Mark breaking changes with `!` after the type and a `BREAKING CHANGE:` footer.
- Commit in logical commits as the work goes, never one commit for everything: each holds one
  change with its tests, and passes typecheck, tests and lint on its own.
- Never commit to `main`. Before the first commit of a change, create a branch for it off `main`
  (`git switch -c feat/variant-fallback`), named `<type>/<short-kebab-summary>` after the change's commit
  type, and commit there.
- Never push; pushing is the user's call. Changes reach `main` only through a merged pull request.
- Build a larger feature in stages, laid out up front. Finish one stage, verify it (typecheck, tests,
  lint), and stop for the user's review. Commit it alone once they approve, then start the next, so
  a reviewer can follow the change commit by commit. Work from a later stage stays out of the
  current commit.
