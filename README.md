# xprompt-js

**Declarative, typed LLM prompt builder for TypeScript.**

[![npm](https://img.shields.io/npm/v/xprompt-js)](https://www.npmjs.com/package/xprompt-js)
![types](https://img.shields.io/badge/types-included-blue)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

Below is a prompt for an LLM that plans a screening interview from the candidate's CV and GitHub.
For a follow-up call, it also picks up where the last call ended:

```ts
import { prompt, render, section } from "xprompt-js";

type Job = { title: string; level: string };
type Repo = { name: string; stars: number; languages: string[] };
type Turn = { speaker: string; text: string };

// A sub-section per repository, "## ledger": its title filled from its values
const repository = section("{name}")
  .level(2)
  .body("{stars} stars · {languages}", {
    name: render.string(),
    stars: render.number(),
    languages: render.list<string>().join(", ").or("no code"),
  });

// Untitled: the opening "You…"
const identity = section().body(
  "You plan a {minutes}-minute screening call for {job}.",
  {
    minutes: render.number(),
    job: render.of<Job>().map((job) => `a ${job.level} ${job.title}`),
  },
);

// @cv reads "<cv>" and @github "# GitHub": rename a section, its mentions follow
const rules = section("Rules").body(`
  - Ground every question in @cv or @github, naming their project.
  - Never ask about age, family, religion or health.
`);

const cv = section.tag("cv").id("cv").body("{cv}", {
  cv: render.string().or("(no readable CV)"), // null, undefined or ""
});

const github = section("GitHub")
  .id("github")
  .body("{repos}", {
    repos: render
      .list<Repo>()
      .map(repository.render) // a section renders each item
      .join("\n\n")
      .or("(no GitHub)"),
  });

const lastCall = section("Last call").body(
  "Pick up where it ended:\n{turns}",
  {
    turns: render
      .list<Turn>()
      .takeLast(2)
      .map((turn) => `${turn.speaker}: ${turn.text}`)
      .join(),
  },
);

const plan = prompt()
  .add(identity)
  .add(rules)
  .add(cv)
  .add(github)
  .when("followUp", (p) => p.add(lastCall)); // nothing unless a follow-up

// Every value is typed: leave one out, or misspell one, and it won't compile
plan.render({
  minutes: 20,
  job: { title: "backend engineer", level: "senior" },
  cv: "5 years in Go. Built the payouts service at a fintech.",
  repos: [
    { name: "ledger", stars: 42, languages: ["Go", "SQL"] },
    { name: "dotfiles", stars: 3, languages: [] },
  ],
  followUp: true,
  turns: [
    { speaker: "Interviewer", text: "Tell me about ledger." },
    { speaker: "Candidate", text: "It reconciles payouts nightly." },
    { speaker: "Interviewer", text: "How do you handle retries?" },
  ],
});
```

```md
You plan a 20-minute screening call for a senior backend engineer.

# Rules

- Ground every question in <cv> or # GitHub, naming their project.
- Never ask about age, family, religion or health.

<cv>
5 years in Go. Built the payouts service at a fintech.
</cv>

# GitHub

## ledger

42 stars · Go, SQL

## dotfiles

3 stars · no code

# Last call

Pick up where it ended:
Candidate: It reconciles payouts nightly.
Interviewer: How do you handle retries?
```

- **Chains, as Rust's `Result` reads.** Each step on its own line, each giving a new value: a
  section, a prompt, a renderer. Nothing is mutated, so any step can be reused.
- **Typed placeholders.** Each `{name}` needs a renderer, and the prompt's values are typed from
  them: a missing renderer, a misspelled name or a missing value is a compile error.
- **Checked at declaration.** The same mistakes throw when declared, for texts known only at
  runtime, as do an invalid title or a heading level Markdown lacks.
- **Nothing implicit.** No escaping, trimming or serializing you didn't ask for: a string renders
  exactly as given, and how a value becomes text sits next to its placeholder.
- **Markdown or tags.** `# Rules` or `<rules>…</rules>`, per section, mixed as you like.
- **References that follow renames.** `@coding` reads as `# Coding` (or `<coding>`).
- **Zero dependencies, any runtime.** Node ≥ 20, Cloudflare Workers and browsers. ESM, ES2022.

## Install

```sh
pnpm add xprompt-js    # or: npm i xprompt-js / yarn add xprompt-js / bun add xprompt-js
```

## Why

Prompts built with template strings drift: a field renamed in code renders as `undefined` in the
prompt, an array as `a,b,c`, an object as `[object Object]`, and a heading renamed in one place is
still mentioned by its old name in another. None of it fails; the model just reads something worse.
`xprompt-js` makes a prompt a declaration whose mistakes fail before it is ever sent.

## Usage

Sections, renderers, prompts, references and branches, one at a time: [USAGE.md](./USAGE.md).

## API

| Export                                                 | Kind     | What it is                                                                |
| ------------------------------------------------------ | -------- | ------------------------------------------------------------------------- |
| `section(title?)`, `section.tag(name)`                 | function | A section's draft: `.level(n)`, `.id(id)`, then `.body(text, renderers?)` |
| `prompt()`                                             | function | An empty prompt: `.add`, `.when`, `.match`, `.render`                     |
| `render`                                               | object   | Starts a renderer: `of`, `string`, `number`, `list`                       |
| `dedent(source)`                                       | function | Strips outer blank lines and common indentation                           |
| `SECTION_ID`                                           | RegExp   | What a section's id must match: lower kebab-case                          |
| `Section<Values>`, `SectionDraft`, `Prompt<Values>`    | type     | A section, its draft, a prompt                                            |
| `Renderer<Input, Output>`, `ListRenderer<Input, Item>` | type     | A renderer's chain, of a value or a list                                  |
| `RendererByName`, `ValuesOf<R>`                        | type     | Renderers by placeholder, and the values they take                        |
| `ReferenceById`                                        | type     | How a reference to each section reads, by its id                          |

## Design decisions

- **Chains, as ok-or-error's `Result`.** Classes with private constructors, made by a function, each
  method giving a new value. A step only some values take is typed so: `.level` on a titled
  section, `.join` on a list of strings.
- **Fail at declaration, not at render.** Prompts are declared once, at module load, so a mistake
  throws at startup or in the first test. References are checked when the prompt renders, so a
  section may refer to one added after it.
- **A renderer per placeholder, no default.** Even `render.string()` is explicit, so how every value
  becomes text is decided, and reviewed, where the prompt is written.
- **Headings or tags, per section.** A prompt reads as a document, opening with an untitled "You
  are…", as LiveKit's prompting guide for voice agents lays one out; data can sit in a
  `<document>` inside it. Neither escapes its body: a value holding `</document>` renders as given.
- **Identity, not equality, for shared renderers.** Two sections sharing `{name}` must share the
  renderer instance, so the same value can't render two ways in one prompt.

## Contributing

```sh
pnpm install
pnpm typecheck   # tsc over src/ and test/
pnpm test        # vitest; fails below 100% coverage
pnpm lint        # biome
pnpm build       # dist/
```

The conventions the code follows are in [AGENTS.md](./AGENTS.md).

## License

[MIT](./LICENSE) © Ahmed Ghait
