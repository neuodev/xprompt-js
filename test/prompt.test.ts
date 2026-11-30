import { describe, expect, it } from "vitest";

import { prompt } from "@/prompt";
import { render } from "@/render";
import { section } from "@/section";
import { variant } from "@/variant";

describe("prompt", () => {
	it("composes sections in order, a blank line between, requiring all their values", () => {
		const shared = render.string();
		const first = section({ body: "{shared}", variables: { shared } });
		const second = section({
			title: "Second",
			body: "{other} {shared}",
			variables: { other: render.string(), shared },
		});

		expect(prompt(first, second).render({ shared: "A", other: "B" })).toBe("A\n\n# Second\n\nB A");
	});

	it("renders a prompt that needs no values without any", () => {
		expect(prompt(section({ body: "Begin." })).render()).toBe("Begin.");
		expect(prompt().render()).toBe("");
	});

	it("types its values as every section's together", () => {
		const greeting = prompt(
			section({ body: "Hi {name}", variables: { name: render.string() } }),
			section({ body: "{count} new", variables: { count: render.number() } }),
		);

		// @ts-expect-error: count is missing
		expect(() => greeting.render({ name: "Ada" })).toThrow("Prompt value count is missing");
		// @ts-expect-error: the prompt needs values
		expect(() => greeting.render()).toThrow("Prompt value name is missing");
		// @ts-expect-error: a number is no name
		expect(() => greeting.render({ name: 1, count: 2 })).toThrow(/requires a string/);
	});

	it("lists the headings of its sections with an id", () => {
		const job = section({ id: "job", title: "Job", body: "Backend Engineer" });
		const commits = section({ id: "commits", level: 2, title: "Their commits", body: "" });
		const notes = section({ title: "Notes", body: "" });

		expect(prompt(job, commits, notes).headings).toEqual(
			new Map([
				["job", "# Job"],
				["commits", "## Their commits"],
			]),
		);
	});

	it("refuses two sections of one id", () => {
		const first = section({ id: "job", title: "Job", body: "" });
		const second = section({ id: "job", title: "Role", body: "" });

		expect(() => prompt(first, second)).toThrow("Two prompt sections have the id job");
	});

	it("refuses one placeholder under two renderers", () => {
		const first = section({ body: "{value}", variables: { value: render.string() } });
		const second = section({
			body: "{value}",
			variables: { value: render.custom((value: string) => value.toUpperCase()) },
		});

		expect(() => prompt(first, second)).toThrow("Prompt renderer value conflicts across sections");
	});
});

describe("a prompt's references", () => {
	const coding = section({ id: "coding", title: "Coding", body: "Brief the question." });

	it("reads each @id in a section's text as its section's heading", () => {
		const flow = section({ title: "Flow", body: "Hold it as @coding says (@coding)." });

		expect(prompt(flow, coding).render()).toBe(
			"# Flow\n\nHold it as # Coding says (# Coding).\n\n# Coding\n\nBrief the question.",
		);
	});

	it("never reads values, nor an address, for references", () => {
		const note = section({
			body: "Write to team@example.com about {code}",
			variables: { code: render.string() },
		});

		expect(prompt(note, coding).render({ code: "@coding" })).toContain(
			"Write to team@example.com about @coding",
		);
	});

	it("reads a reference to a tagged section as its tag's opening, headings and tags mixed", () => {
		const rules = section({ id: "rules", tag: "rules", body: "Be brief." });
		const flow = section({ title: "Flow", body: "Follow @rules, then @coding." });

		expect(prompt(flow, rules, coding).render()).toBe(
			[
				"# Flow\n\nFollow <rules>, then # Coding.",
				"<rules>\nBe brief.\n</rules>",
				"# Coding\n\nBrief the question.",
			].join("\n\n"),
		);
	});

	it("refuses, when composed, a reference to an id none of its sections has", () => {
		const flow = section({ body: "As @review says." });

		expect(() => prompt(flow, coding)).toThrow(
			"Prompt refers to @review, the id of none of its sections",
		);
	});

	it("reads references in a section left in or out, and in each case of a variant", () => {
		const optional = section.when(
			({ live }: { live: boolean }) => live,
			section({ body: "See @coding." }),
		);
		const chosen = variant({
			variable: "policy",
			discriminator: "mode",
			cases: {
				brief: section({ title: "Policy", body: "Brief as @coding says." }),
				skip: section({ title: "Policy", body: "Skip it." }),
			},
		});
		const compiled = prompt(optional, chosen, coding);

		expect(compiled.render({ live: true, policy: { mode: "brief" } })).toBe(
			"See # Coding.\n\n# Policy\n\nBrief as # Coding says.\n\n# Coding\n\nBrief the question.",
		);
		expect(compiled.render({ live: false, policy: { mode: "skip" } })).toBe(
			"# Policy\n\nSkip it.\n\n# Coding\n\nBrief the question.",
		);
	});
});

describe("a prompt's sections left out", () => {
	const rules = section({
		title: "Rules",
		body: "Ask {count} questions.",
		variables: { count: render.number() },
	});
	const compiled = prompt(
		section({ body: "You are an interviewer." }),
		section.when(({ strict }: { strict: boolean }) => strict, rules),
		section({ body: "Begin." }),
	);

	it("renders the section when its values call for it", () => {
		expect(compiled.render({ strict: true, count: 3 })).toBe(
			"You are an interviewer.\n\n# Rules\n\nAsk 3 questions.\n\nBegin.",
		);
	});

	it("leaves no gap where it left the section out", () => {
		expect(compiled.render({ strict: false, count: 3 })).toBe("You are an interviewer.\n\nBegin.");
	});
});
