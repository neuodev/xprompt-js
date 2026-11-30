# xprompt-js

**Declarative, typed prompts for TypeScript: Markdown sections, typed placeholders, checked at
declaration.**

[![npm](https://img.shields.io/npm/v/xprompt-js)](https://www.npmjs.com/package/xprompt-js)
![types](https://img.shields.io/badge/types-included-blue)
![dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)
![coverage](https://img.shields.io/badge/coverage-100%25-brightgreen)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

```ts
import { prompt, render, section } from "xprompt-js";

const identity = section({                         // untitled: the opening "You are…"
  body: "You are {name}, a technical interviewer.",
  variables: { name: render.string() },             // how each placeholder renders
});
const rules = section({
  title: "Rules",                                   // "# Rules"
  body: `
    Ask {count} questions, as @coding says.
    Never repeat these topics:
    {topics}
  `,                                                // dedented; @coding reads "# Coding"
  variables: {
    count: render.number(),
    topics: render.array((topic: string) => `- ${topic}`, "(none)"),
  },
});
const coding = section({ id: "coding", title: "Coding", body: "Brief each question first." });

const instructions = prompt(identity, rules, coding);   // checked here: placeholders, @ids
instructions.render({ name: "Ada", count: 3, topics: ["recursion"] }); // every value typed
```

```md
You are Ada, a technical interviewer.

# Rules

Ask 3 questions, as # Coding says.
Never repeat these topics:
- recursion

# Coding

Brief each question first.
```

- **Typed placeholders.** Each `{name}` declares a renderer, and the prompt's input type is
  inferred from them: a missing or mistyped value is a compile error.
- **Checked at declaration.** A placeholder without a renderer, a renderer without a placeholder,
  an invalid title, a reference to a section that isn't there: each throws when the prompt is
  declared, at startup, not mid-conversation.
- **Nothing implicit.** No escaping, trimming or serializing you didn't ask for: a string renders
  exactly as given, and how a value becomes text sits next to its placeholder.
- **Markdown or XML-like tags.** Headings at any level, or `<rules>…</rules>`, mixed as you like;
  lists of values render as sub-sections.
- **References that follow renames.** `@coding` reads as `# Coding` (or `<coding>`), so renaming a
  heading renames every mention.
- **Zero dependencies, any runtime.** Node ≥ 20, Cloudflare Workers and browsers. ESM, ES2022.

## Install

```sh
pnpm add xprompt-js    # or: npm i xprompt-js / yarn add xprompt-js / bun add xprompt-js
```

## Why

Prompts built with template strings drift: a field renamed in code renders as `undefined` in the
prompt, an array renders as `a,b,c`, an object as `[object Object]`, and a heading renamed in one
place is still mentioned by its old name in another. None of it fails; the model just reads
something worse. `xprompt-js` makes a prompt a declaration whose mistakes throw before it is ever
sent.

## Usage

### Sections

A `section` is a body of text, optionally under a `title`, with a renderer per placeholder. The body
is dedented, so it can be written indented in code; values never are.

```ts
const repository = section({
  level: 2,                                         // "##"; 1 by default, up to 6
  title: "Repository {name}",                       // a title takes placeholders too
  body: "Stars: {stars}",
  variables: { name: render.string(), stars: render.number() },
});
repository.render({ name: "ledger", stars: 12 });  // "## Repository ledger\n\nStars: 12"
```

A section is a renderer too, so a list of values renders as sub-sections:

```ts
const repositories = section({
  title: "Repositories",
  body: "{repositories}",
  variables: { repositories: render.array(repository, "(none)", "\n\n") },
});
```

### Tags

For prompts written in XML-like tags, give a section a `tag` instead of a `title`: its body goes
between `<tag>` and `</tag>`, each on its own line, neither indented nor escaped. A tag takes no
`level` (nest tags by putting sections in another's body) and no placeholders. Tags and headings
mix in one prompt, and a reference to a tagged section reads as its opening, `<rules>`.

```ts
const document = section({ tag: "document", body: "{text}", variables: { text: render.string() } });
document.render({ text: "Q3 revenue grew 12%." }); // "<document>\nQ3 revenue grew 12%.\n</document>"
```

### Renderers

| Renderer                                  | Renders                                                     |
| ----------------------------------------- | ----------------------------------------------------------- |
| `render.string()`                         | A string exactly as given                                   |
| `render.number()`                         | A finite number: `3` → `"3"`; `NaN` throws                  |
| `render.boolean(whenTrue, whenFalse)`     | One of two texts                                            |
| `render.optionalString(fallback)`         | A non-empty string, or `fallback` for `null`, `undefined`, `""` |
| `render.array(item?, empty?, separator?)` | Each item projected and joined; `empty` for `[]` (`"(none)"`) |
| `render.json()`                           | JSON indented by two spaces                                 |
| `render.last(limit)`                      | The final `limit` items of a list, to pipe on               |
| `render.custom(projection)`               | Your own projection; rendered alone, it must give a string  |
| `render.pipe(first, second)`              | `second` renders what `first` projects                      |

```ts
render.pipe(render.last(5), render.array((turn: Turn) => `${turn.role}: ${turn.text}`));
render.pipe(render.custom((user: User) => ({ id: user.id, plan: user.plan })), render.json());
```

### Composing a prompt

`prompt(...sections)` renders them in order, a blank line between, and requires every section's
values. A placeholder shared by two sections must use the same renderer instance, so it renders one
way:

```ts
const name = render.string();
prompt(
  section({ body: "You are {name}.", variables: { name } }),
  section({ title: "Signature", body: "Sign as {name}.", variables: { name } }),
);
```

### References

A section with an `id` (lower kebab-case) can be mentioned in any other section's text as `@id`, which
reads as its heading, or its tag's opening. An id with no section throws when the prompt is composed; an address such as
`team@example.com` is no reference, and values are never read for them. `prompt(...).headings` maps
each id to its heading.

### Sections left in or out

`section.when(predicate, section)` renders the section only when its values call for it, and leaves
no gap when it doesn't:

```ts
const delegation = section({ title: "Delegation", body: "Hand off to a human when asked." });
const instructions = prompt(identity, section.when(({ live }: { live: boolean }) => live, delegation));
instructions.render({ name: "Ada", live: false }); // "You are Ada, a technical interviewer."
```

### Variants

`variant` picks one section by a discriminator in the value. Every case shares one title (or tag), and the
value's type is the union of the cases':

```ts
const subject = variant({
  variable: "policy",
  discriminator: "mode",
  cases: {
    generate: section({ title: "Subject", body: "Write a concise subject." }),
    fixed: section({ title: "Subject", body: "Use {subject} exactly.", variables: { subject: render.json<string>() } }),
  },
});
prompt(subject).render({ policy: { mode: "fixed", subject: "Welcome" } });
// '# Subject\n\nUse "Welcome" exactly.'
```

## API

| Export                     | Kind     | What it is                                                       |
| -------------------------- | -------- | ---------------------------------------------------------------- |
| `section(definition)`      | function | One section: `{ id?, title?, level?, body, variables? }`, or `tag` in place of `title` and `level` |
| `section.when(predicate, section)` | function | The section, rendered only when `predicate(values)` holds  |
| `variant(definition)`      | function | One of `cases`, by `values[variable][discriminator]`              |
| `prompt(...sections)`      | function | The sections composed, with `render(values)` and `headings`       |
| `render`                   | object   | The built-in renderers (above)                                   |
| `dedent(source)`           | function | Strips outer blank lines and common indentation                  |
| `SECTION_ID`               | RegExp   | What a section's id must match: lower kebab-case                 |
| `Renderer<Input, Output>`  | type     | `{ render, value, empty? }`: the shape of every renderer         |
| `Section`, `PromptTemplate`, `Prompt` | type | A section, anything a prompt composes, a composed prompt |
| `Variables`, `Inputs`      | type     | A renderer per placeholder, and the values they take             |
| `Headings`                 | type     | How a reference reads (`# Coding`, `<coding>`), by section id    |
| `UnionToIntersection`      | type     | A union's members as one intersection                            |

## Design decisions

- **Fail at declaration, not at render.** Prompts are declared once, at module load, so a mistake
  throws at startup or in the first test. Only what a type can't promise (a value left out through
  a cast, a `NaN`) throws at render.
- **A renderer per placeholder, no default.** Even `render.string()` is explicit, so how every value
  becomes text is decided, and reviewed, where the prompt is written.
- **Markdown headings, or tags.** A prompt reads as a document, `# Output rules`, `# Tools`…,
  opening with an untitled "You are…" identity, as LiveKit's prompting guide for voice agents lays
  one out. Tags are chosen per section, not per prompt, so data can sit in a `<document>` inside a
  Markdown prompt. Neither escapes its body: a value holding `</document>` renders as given.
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
