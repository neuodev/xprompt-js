# xprompt-js

**Declarative, typed prompts for TypeScript: Markdown or XML sections, typed placeholders, checked
at declaration.**

[![npm](https://img.shields.io/npm/v/xprompt-js)](https://www.npmjs.com/package/xprompt-js)
![types](https://img.shields.io/badge/types-included-blue)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

```ts
import { prompt, render, section } from "xprompt-js";

const instructions = prompt()
  .add(section().body("You are {name}.", { name: render.string() }))      // untitled opening
  .add(section("Rules").body("Ask {count} questions, as @coding says.", { // "# Rules"
    count: render.number(),                                              // typed: a number
  }))
  .when("live", (p) => p.add(section.tag("record").body("Note every answer."))) // <record>…</record>
  .add(section("Coding").id("coding").body("Brief each question."));     // @coding → "# Coding"

instructions.render({ name: "Ada", count: 3, live: false });             // every value typed
```

```md
You are Ada.

# Rules

Ask 3 questions, as # Coding says.

# Coding

Brief each question.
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

### Sections

A section starts with what frames it, then takes its body and a renderer per placeholder. The body
is dedented, so it can be written indented in code; values never are.

```ts
section("Rules")                                   // "# Rules"
section("Repository {name}").level(2)              // "## Repository ledger": 1 to 6, 1 by default
section.tag("document")                            // "<document>\n…\n</document>"
section()                                          // bare text: the opening "You are…"

const repository = section("Repository {name}")
  .level(2)
  .body("Stars: {stars}", { name: render.string(), stars: render.number() });

repository.render({ name: "ledger", stars: 12 });  // "## Repository ledger\n\nStars: 12"
```

A tag takes no level (nest tags by putting sections in another's body) and no placeholders. Its body
sits between `<tag>` and `</tag>`, neither indented nor escaped.

### Renderers

A renderer is a chain from a value to its text, started by `render`:

```ts
render.string()                                    // a string exactly as given
render.number()                                    // 3 → "3"; NaN throws
render.of<User>().map((user) => user.name)         // any value, mapped to text
render.of<User>().toJson()                         // JSON, indented by two spaces
render.string().unwrapOr("not started")            // a fallback for null, undefined or ""

render.list<Turn>()                                // a list of turns
  .takeLast(5)                                     // the final five
  .map((turn, i) => `${i + 1}. ${turn.text}`)      // each item, given its index
  .join("\n")                                      // one string; "\n" by default
  .unwrapOr("(no turns yet)");                     // the text for an empty list
```

A chain renders a placeholder only once it ends in a string, which the types check:
`render.list<number>().join()` is a type error until `.map(String)` comes first. A section's
`render` can be handed on, so a list renders as sub-sections:
`render.list<Repo>().map(repository.render).join("\n\n")`.

### Prompts

`prompt()` starts an empty prompt; `add` appends a section, or every section of another prompt, so a
group of sections is reused as one. Sections render in order, a blank line between, and the
prompt's values are every section's together. A placeholder shared by two sections must use the
same renderer instance, so it renders one way:

```ts
const name = render.string();
const signature = prompt().add(section("Signature").body("Sign as {name}.", { name }));

prompt().add(section().body("You are {name}.", { name })).add(signature);
```

### References

A titled or tagged section with an `id` (lower kebab-case) can be mentioned in any section's text as
`@id`, which reads as its heading or its tag's opening. Rendering throws for an id no section has;
an address such as `team@example.com` is no reference, and values are never read for them.

### Branches

`when` picks one branch or the other by a boolean value; with no second branch, nothing when it is
false. `match` picks a case by a value's field and renders it with that value. A branch is a prompt,
reused, or a function that builds one. Every branch's values are required, so a prompt's values
don't change with its flags.

```ts
const liveRules = prompt().add(section("Keeping the record").body("Note every answer."));

prompt()
  .when("live", liveRules)                         // live: true → liveRules
  .when("strict", (p) => p.add(rules), (p) => p.add(tips))
  .match({
    on: "policy",                                  // the value
    by: "mode",                                    // its field naming the case
    cases: {
      generate: (p) => p.add(section("Subject").body("Write a concise subject.")),
      fixed: (p) => p.add(section("Subject").body("Use {subject}.", { subject: render.string() })),
    },
  })
  .render({ live: true, strict: false, policy: { mode: "fixed", subject: "Welcome" } });
```

## API

| Export | Kind | What it is |
| --- | --- | --- |
| `section(title?)`, `section.tag(name)` | function | A section's draft: `.level(n)`, `.id(id)`, then `.body(text, renderers?)` |
| `prompt()` | function | An empty prompt: `.add`, `.when`, `.match`, `.render` |
| `render` | object | Starts a renderer: `of`, `string`, `number`, `list` |
| `dedent(source)` | function | Strips outer blank lines and common indentation |
| `SECTION_ID` | RegExp | What a section's id must match: lower kebab-case |
| `Section<Values>`, `SectionDraft`, `Prompt<Values>` | type | A section, its draft, a prompt |
| `Renderer<Input, Output>`, `ListRenderer<Input, Item>` | type | A renderer's chain, of a value or a list |
| `RendererByName`, `ValuesOf<R>` | type | Renderers by placeholder, and the values they take |
| `ReferenceById` | type | How a reference to each section reads, by its id |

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
