# Usage

How each part of [xprompt-js](./README.md) works, one at a time.

## Sections

A section starts with what frames it, then takes its body and a renderer per placeholder. The body
is dedented, so it can be written indented in code; values never are.

```ts
section("Rules"); // "# Rules"
section("Repository {name}").level(2); // "## Repository ledger": 1 to 6, 1 by default
section.tag("document"); // "<document>\n…\n</document>"
section(); // bare text: the opening "You are…"

const repository = section("Repository {name}")
  .level(2)
  .body("Stars: {stars}", { name: render.string(), stars: render.number() });

repository.render({ name: "ledger", stars: 12 }); // "## Repository ledger\n\nStars: 12"
```

A tag takes no level (nest tags by putting sections in another's body) and no placeholders. Its body
sits between `<tag>` and `</tag>`, neither indented nor escaped.

## Renderers

A renderer is a chain from a value to its text, started by `render`:

```ts
render.string(); // a string exactly as given
render.number(); // 3 → "3"; NaN throws
render.of<User>().map((user) => user.name); // any value, mapped to text
render.of<User>().toJson(); // JSON, indented by two spaces
render.string().unwrapOr("not started"); // a fallback for null, undefined or ""

render
  .list<Turn>() // a list of turns
  .takeLast(5) // the final five
  .map((turn, i) => `${i + 1}. ${turn.text}`) // each item, given its index
  .join("\n") // one string; "\n" by default
  .unwrapOr("(no turns yet)"); // the text for an empty list
```

A chain renders a placeholder only once it ends in a string, which the types check:
`render.list<number>().join()` is a type error until `.map(String)` comes first. A section's
`render` can be handed on, so a list renders as sub-sections:
`render.list<Repo>().map(repository.render).join("\n\n")`.

## Prompts

`prompt()` starts an empty prompt; `add` appends a section, or every section of another prompt, so a
group of sections is reused as one. Sections render in order, a blank line between, and the
prompt's values are every section's together. A placeholder shared by two sections must use the
same renderer instance, so it renders one way:

```ts
const name = render.string();
const signature = prompt().add(
  section("Signature").body("Sign as {name}.", { name }),
);

prompt().add(section().body("You are {name}.", { name })).add(signature);
```

## References

A titled or tagged section with an `id` (lower kebab-case) can be mentioned in any section's text as
`@id`, which reads as its heading or its tag's opening. Rendering throws for an id no section has;
an address such as `team@example.com` is no reference, and values are never read for them.

## Branches

`when` picks one branch or the other by a boolean value; with no second branch, nothing when it is
false. `match` picks a case by a value's field and renders it with that value. A branch is a prompt,
reused, or a function that builds one. Every branch's values are required, so a prompt's values
don't change with its flags.

```ts
const liveRules = prompt().add(
  section("Keeping the record").body("Note every answer."),
);

prompt()
  .when("live", liveRules) // live: true → liveRules
  .when(
    "strict",
    (p) => p.add(rules),
    (p) => p.add(tips),
  )
  .match({
    on: "policy", // the value
    by: "mode", // its field naming the case
    cases: {
      generate: (p) =>
        p.add(section("Subject").body("Write a concise subject.")),
      fixed: (p) =>
        p.add(
          section("Subject").body("Use {subject}.", {
            subject: render.string(),
          }),
        ),
    },
  })
  .render({
    live: true,
    strict: false,
    policy: { mode: "fixed", subject: "Welcome" },
  });
```
