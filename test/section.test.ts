import { describe, expect, it } from "vitest";

import { render } from "@/render";
import { section } from "@/section";

describe("section", () => {
	it("renders an untitled section as its body alone", () => {
		const compiled = section({ body: "You are a helpful assistant." });

		expect(compiled.render({})).toBe("You are a helpful assistant.");
		expect(compiled.title).toBeNull();
		expect(compiled.id).toBeNull();
		expect(compiled.heading).toBeNull();
		expect(compiled.variables.size).toBe(0);
	});

	it("renders a titled section under a Markdown heading", () => {
		const compiled = section({ title: "Output rules", body: "Respond in plain text." });

		expect(compiled.render({})).toBe("# Output rules\n\nRespond in plain text.");
	});

	it("dedents its body, never its values", () => {
		const compiled = section({
			title: "Dialog",
			body: `
				Before
				{dialog}
				After
			`,
			variables: { dialog: render.string() },
		});

		expect(compiled.render({ dialog: "line one\n  line two" })).toBe(
			"# Dialog\n\nBefore\nline one\n  line two\nAfter",
		);
	});

	it("renders a sub-section under its level's heading, its title filled from its values", () => {
		const compiled = section({
			level: 2,
			title: "Repository {n}: {name}",
			body: "Stars: {stars}",
			variables: { n: render.number(), name: render.string(), stars: render.number() },
		});

		expect(compiled.render({ n: 1, name: "ledger", stars: 12 })).toBe(
			"## Repository 1: ledger\n\nStars: 12",
		);
	});

	it("renders a list of values as sub-sections, a section rendering each", () => {
		const repository = section({
			level: 2,
			title: "Repository {name}",
			body: "Stars: {stars}",
			variables: { name: render.string(), stars: render.number() },
		});
		const repositories = section({
			title: "Repositories",
			body: "{repositories}",
			variables: {
				repositories: render
					.list<{ name: string; stars: number }>()
					.map(repository.render)
					.join("\n\n")
					.unwrapOr("(none)"),
			},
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
		const compiled = section({ body: "{value} / {value}", variables: { value: render.string() } });

		expect(compiled.render({ value: "same" })).toBe("same / same");
	});

	it("refuses a placeholder without a renderer, in its body or title", () => {
		expect(() => section({ body: "{missing}" })).toThrow(
			"Prompt placeholder {missing} has no renderer",
		);
		expect(() => section({ title: "Repository {n}", body: "" })).toThrow(
			"Prompt placeholder {n} has no renderer",
		);
	});

	it("refuses a renderer without a placeholder", () => {
		expect(() => section({ body: "plain", variables: { unused: render.string() } })).toThrow(
			"Prompt renderer unused has no placeholder",
		);
	});

	it("refuses a heading level Markdown has not", () => {
		expect(() => section({ level: 0, title: "Top", body: "" })).toThrow(
			"Prompt heading level 0 is not 1 to 6",
		);
		expect(() => section({ level: 7, title: "Deep", body: "" })).toThrow(/level 7/);
		expect(() => section({ level: 1.5, title: "Half", body: "" })).toThrow(/level 1.5/);
	});

	it("refuses a title that is not one clean line", () => {
		expect(() => section({ title: "", body: "" })).toThrow("Prompt title  is invalid");
		expect(() => section({ title: "# Nested", body: "" })).toThrow(
			"Prompt title # Nested is invalid",
		);
		expect(() => section({ title: "Two\nlines", body: "" })).toThrow(
			"Prompt title Two\nlines is invalid",
		);
		expect(() => section({ title: " Padded", body: "" })).toThrow(
			"Prompt title  Padded is invalid",
		);
		expect(section({ title: "A", body: "" }).title).toBe("A");
	});

	it("refuses a missing value", () => {
		const compiled = section({ body: "{value}", variables: { value: render.string() } });

		expect(() => Reflect.apply(compiled.render, undefined, [{}])).toThrow(
			"Prompt value value is missing",
		);
	});
});

describe("a tagged section", () => {
	it("wraps its body in its tag", () => {
		const compiled = section({
			tag: "dialog",
			body: `
				Before
				{dialog}
			`,
			variables: { dialog: render.string() },
		});

		expect(compiled.render({ dialog: "line one" })).toBe("<dialog>\nBefore\nline one\n</dialog>");
		expect(compiled.tag).toBe("dialog");
		expect(compiled.title).toBeNull();
		expect(compiled.heading).toBeNull();
	});

	it("renders a list of values as tags inside another's", () => {
		const repository = section({
			tag: "repository",
			body: "Name: {name}",
			variables: { name: render.string() },
		});
		const repositories = section({
			tag: "repositories",
			body: "{repositories}",
			variables: {
				repositories: render.list<{ name: string }>().map(repository.render).join(),
			},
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

	it("is referred to by its tag's opening", () => {
		const commits = section({ id: "their-commits", tag: "commits", body: "" });

		expect(commits.heading).toBe("<commits>");
	});

	it("refuses an invalid tag, and a title or level beside a tag", () => {
		expect(() => section({ tag: "two words", body: "" })).toThrow(
			"Prompt tag two words is invalid",
		);
		// @ts-expect-error: a title or a tag, not both
		expect(() => section({ tag: "rules", title: "Rules", body: "" })).toThrow(
			"Prompt section rules takes a title or a tag, not both",
		);
		// @ts-expect-error: a tag takes no level
		expect(() => section({ tag: "rules", level: 2, body: "" })).toThrow(
			"Prompt section rules has a tag, so it takes no level",
		);
	});
});

describe("a section's id", () => {
	it("gives the section a heading, as others refer to it", () => {
		const commits = section({ id: "their-commits", level: 2, title: "Their commits", body: "" });

		expect(commits.id).toBe("their-commits");
		expect(commits.heading).toBe("## Their commits");
	});

	it("refuses an id that is not kebab-case, without a title, or with a varying title", () => {
		expect(() => section({ id: "Job", title: "Job", body: "" })).toThrow(
			"Prompt section id Job is not kebab-case",
		);
		expect(() => section({ id: "identity", body: "You are…" })).toThrow(
			"Prompt section identity has an id but no title or tag",
		);
		expect(() =>
			section({
				id: "repository",
				title: "Repository {name}",
				body: "",
				variables: { name: render.string() },
			}),
		).toThrow("Prompt section repository has an id, so its title takes no placeholder");
	});
});

describe("section.within", () => {
	const headings = new Map([["coding", "# Coding"]]);

	it("reads each @id in its body as that section's heading", () => {
		const flow = section({ title: "Flow", body: "Hold it as @coding says." });

		expect(flow.within(headings).render({})).toBe("# Flow\n\nHold it as # Coding says.");
	});

	it("is the same section when its body refers to none", () => {
		const plain = section({ body: "Begin." });

		expect(plain.within(headings)).toBe(plain);
	});

	it("never reads values for references", () => {
		const note = section({ body: "About {code}", variables: { code: render.string() } });

		expect(note.within(headings).render({ code: "@coding" })).toBe("About @coding");
	});

	it("refuses a reference to an id it is not given", () => {
		const flow = section({ body: "As @review says." });

		expect(() => flow.within(headings)).toThrow(
			"Prompt refers to @review, the id of none of its sections",
		);
	});
});

describe("section.when", () => {
	const rules = section({
		title: "Rules",
		body: "Ask {count} questions, as @coding says.",
		variables: { count: render.number() },
	});
	const strict = section.when(({ strict }: { strict: boolean }) => strict, rules);
	const headings = new Map([["coding", "# Coding"]]);

	it("renders the section when its values call for it, and nothing otherwise", () => {
		const resolved = strict.within(headings);

		expect(resolved.render({ strict: true, count: 3 })).toBe(
			"# Rules\n\nAsk 3 questions, as # Coding says.",
		);
		expect(resolved.render({ strict: false, count: 3 })).toBe("");
	});

	it("keeps what the section declares, for the prompt's own checks", () => {
		expect(strict.title).toBe("Rules");
		expect(strict.variables).toBe(rules.variables);
	});
});
