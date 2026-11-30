import { describe, expect, it } from "vitest";

import { render } from "@/render";
import { section } from "@/section";

describe("section", () => {
	it("renders a bare section as its body alone", () => {
		const identity = section().body("You are a helpful assistant.");

		expect(identity.render({})).toBe("You are a helpful assistant.");
		expect(identity.id).toBeNull();
		expect(identity.reference).toBeNull();
		expect(identity.rendererByName.size).toBe(0);
	});

	it("renders a titled section under a Markdown heading", () => {
		const rules = section("Output rules").body("Respond in plain text.");

		expect(rules.render({})).toBe("# Output rules\n\nRespond in plain text.");
	});

	it("dedents its body, never its values", () => {
		const dialog = section("Dialog").body(
			`
				Before
				{dialog}
				After
			`,
			{ dialog: render.string() },
		);

		expect(dialog.render({ dialog: "line one\n  line two" })).toBe(
			"# Dialog\n\nBefore\nline one\n  line two\nAfter",
		);
	});

	it("fills its title's placeholders from the same values as its body", () => {
		const repository = section("Repository {n}: {name}").level(2).body("Stars: {stars}", {
			n: render.number(),
			name: render.string(),
			stars: render.number(),
		});

		expect(repository.render({ n: 1, name: "ledger", stars: 12 })).toBe(
			"## Repository 1: ledger\n\nStars: 12",
		);
	});

	it("renders a list of values as sub-sections, a section rendering each", () => {
		const repository = section("Repository {name}")
			.level(2)
			.body("Stars: {stars}", { name: render.string(), stars: render.number() });
		const repositories = section("Repositories").body("{repositories}", {
			repositories: render
				.list<{ name: string; stars: number }>()
				.map(repository.render)
				.join("\n\n")
				.unwrapOr("(none)"),
		});

		expect(
			repositories.render({
				repositories: [
					{ name: "ledger", stars: 12 },
					{ name: "dotfiles", stars: 0 },
				],
			}),
		).toBe(
			"# Repositories\n\n## Repository ledger\n\nStars: 12\n\n## Repository dotfiles\n\nStars: 0",
		);
		expect(repositories.render({ repositories: [] })).toBe("# Repositories\n\n(none)");
	});

	it("fills a repeated placeholder each time", () => {
		const twice = section().body("{value} / {value}", { value: render.string() });

		expect(twice.render({ value: "same" })).toBe("same / same");
	});

	it("leaves its references as written, for a prompt to read", () => {
		const flow = section("Flow").body("As @coding says.");

		expect(flow.render({})).toBe("# Flow\n\nAs @coding says.");
		expect(flow.listReferences()).toEqual(["coding"]);
		expect(flow.renderInPrompt({}, new Map([["coding", "# Coding"]]))).toBe(
			"# Flow\n\nAs # Coding says.",
		);
	});
});

describe("a section's placeholders", () => {
	it("refuse a placeholder without a renderer, in the types and at once", () => {
		// @ts-expect-error: {missing} has no renderer
		expect(() => section().body("{missing}")).toThrow(
			"Prompt placeholder {missing} has no renderer",
		);
		// @ts-expect-error: {n} has no renderer
		expect(() => section("Repository {n}").body("")).toThrow(
			"Prompt placeholder {n} has no renderer",
		);
	});

	it("refuse a renderer without a placeholder, in the types and at once", () => {
		// @ts-expect-error: unused has no placeholder
		expect(() => section().body("plain", { unused: render.string() })).toThrow(
			"Prompt renderer unused has no placeholder",
		);
	});

	it("are checked at once alone for a text known only at runtime", () => {
		const text: string = "{count}";

		expect(() => section().body(text, {})).toThrow("Prompt placeholder {count} has no renderer");
	});

	it("take only a renderer that ends in a string, in the types", () => {
		const user = render.of<{ id: number }>();

		// @ts-expect-error: the renderer gives an object, not text
		expect(() => section().body("{user}", { user })).not.toThrow();
	});

	it("refuse a missing value", () => {
		const value = section().body("{value}", { value: render.string() });

		expect(() => Reflect.apply(value.render, undefined, [{}])).toThrow(
			"Prompt value value is missing",
		);
	});
});

describe("a section's title and level", () => {
	it("refuse a title that is not one clean line", () => {
		expect(() => section("")).toThrow("Prompt title  is invalid");
		expect(() => section("# Nested")).toThrow("Prompt title # Nested is invalid");
		expect(() => section("Two\nlines")).toThrow("Prompt title Two\nlines is invalid");
		expect(() => section(" Padded")).toThrow("Prompt title  Padded is invalid");
	});

	it("refuse a heading level Markdown has not", () => {
		expect(() => section("Top").level(0)).toThrow("Prompt heading level 0 is not 1 to 6");
		expect(() => section("Deep").level(7)).toThrow(/level 7/);
		expect(() => section("Half").level(1.5)).toThrow(/level 1.5/);
	});
});

describe("a tagged section", () => {
	it("wraps its body in its tag", () => {
		const dialog = section.tag("dialog").body(
			`
				Before
				{dialog}
			`,
			{ dialog: render.string() },
		);

		expect(dialog.render({ dialog: "line one" })).toBe("<dialog>\nBefore\nline one\n</dialog>");
	});

	it("renders a list of values as tags inside another's", () => {
		const repository = section.tag("repository").body("Name: {name}", { name: render.string() });
		const repositories = section.tag("repositories").body("{repositories}", {
			repositories: render.list<{ name: string }>().map(repository.render).join(),
		});

		expect(repositories.render({ repositories: [{ name: "ledger" }, { name: "dotfiles" }] })).toBe(
			[
				"<repositories>",
				"<repository>\nName: ledger\n</repository>",
				"<repository>\nName: dotfiles\n</repository>",
				"</repositories>",
			].join("\n"),
		);
	});

	it("refuses an invalid tag, and takes no level", () => {
		expect(() => section.tag("two words")).toThrow("Prompt tag two words is invalid");
		// @ts-expect-error: a tag takes no level
		expect(() => section.tag("rules").level(2)).not.toThrow();
	});
});

describe("a section's id", () => {
	it("is referred to by its heading, or its tag's opening", () => {
		const commits = section("Their commits").level(2).id("commits").body("");
		const rules = section.tag("rules").id("rules").body("");

		expect(commits.id).toBe("commits");
		expect(commits.reference).toBe("## Their commits");
		expect(rules.reference).toBe("<rules>");
	});

	it("refuses an id that is not kebab-case, or one on a title with placeholders", () => {
		expect(() => section("Job").id("Job")).toThrow("Prompt section id Job is not kebab-case");
		expect(() =>
			section("Repository {name}").id("repository").body("", { name: render.string() }),
		).toThrow("Prompt section repository has an id, so its title takes no placeholder");
	});

	it("refuses an id on a bare section, which has nothing to refer to", () => {
		// @ts-expect-error: a bare section has no heading to refer to
		expect(() => section().id("identity").body("You are…")).toThrow(
			"Prompt section identity has an id but no title or tag",
		);
	});
});
