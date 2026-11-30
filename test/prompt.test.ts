import { describe, expect, it } from "vitest";

import { prompt } from "@/prompt";
import { render } from "@/render";
import { section } from "@/section";

describe("prompt", () => {
	it("composes sections in order, a blank line between, requiring all their values", () => {
		const shared = render.string();
		const instructions = prompt()
			.add(section().body("{shared}", { shared }))
			.add(section("Second").body("{other} {shared}", { other: render.string(), shared }));

		expect(instructions.render({ shared: "A", other: "B" })).toBe("A\n\n# Second\n\nB A");
	});

	it("renders a prompt that needs no values without any", () => {
		expect(prompt().add(section().body("Begin.")).render()).toBe("Begin.");
		expect(prompt().render()).toBe("");
	});

	it("leaves out a section that renders nothing", () => {
		const instructions = prompt()
			.add(section().body("Begin."))
			.add(section().body(""))
			.add(section().body("End."));

		expect(instructions.render()).toBe("Begin.\n\nEnd.");
	});

	it("adds every section of another prompt, in order", () => {
		const rules = prompt()
			.add(section("Rules").body("Ask {count} questions.", { count: render.number() }))
			.add(section("Tone").body("Be kind."));
		const instructions = prompt().add(section().body("You are {name}.", { name: render.string() }));

		expect(instructions.add(rules).render({ name: "Ada", count: 3 })).toBe(
			"You are Ada.\n\n# Rules\n\nAsk 3 questions.\n\n# Tone\n\nBe kind.",
		);
	});

	it("is a new prompt at every step", () => {
		const opening = prompt().add(section().body("Begin."));
		const longer = opening.add(section().body("End."));

		expect(opening.render()).toBe("Begin.");
		expect(longer.render()).toBe("Begin.\n\nEnd.");
	});

	it("types its values as every section's together", () => {
		const greeting = prompt()
			.add(section().body("Hi {name}", { name: render.string() }))
			.add(section().body("{count} new", { count: render.number() }));

		// @ts-expect-error: count is missing
		expect(() => greeting.render({ name: "Ada" })).toThrow("Prompt value count is missing");
		// @ts-expect-error: the prompt needs values
		expect(() => greeting.render()).toThrow("Prompt value name is missing");
		// @ts-expect-error: a number is no name
		expect(() => greeting.render({ name: 1, count: 2 })).toThrow(/requires a string/);
	});

	it("can be handed on as a renderer of each item of a list", () => {
		const turn = prompt().add(section.tag("turn").body("{text}", { text: render.string() }));
		const turns = render.list<{ text: string }>().map(turn.render).join();

		expect(turns.render([{ text: "Hi" }, { text: "Bye" }])).toBe(
			"<turn>\nHi\n</turn>\n<turn>\nBye\n</turn>",
		);
	});

	it("refuses two sections of one id, when added", () => {
		const job = section("Job").id("job").body("");
		const role = section("Role").id("job").body("");

		expect(() => prompt().add(job).add(role)).toThrow("Two prompt sections have the id job");
		expect(() => prompt().add(job).add(prompt().add(role))).toThrow(/the id job/);
	});

	it("refuses one placeholder under two renderers, when added", () => {
		const first = section().body("{value}", { value: render.string() });
		const second = section().body("{value}", {
			value: render.string().map((value) => value.toUpperCase()),
		});

		expect(() => prompt().add(first).add(second)).toThrow(
			"Prompt renderer value conflicts across sections",
		);
	});
});

describe("a prompt's references", () => {
	const coding = section("Coding").id("coding").body("Brief the question.");

	it("reads each @id as its section's heading, wherever that section is", () => {
		const flow = section("Flow").body("Hold it as @coding says (@coding).");

		expect(prompt().add(flow).add(coding).render()).toBe(
			"# Flow\n\nHold it as # Coding says (# Coding).\n\n# Coding\n\nBrief the question.",
		);
	});

	it("reads a reference to a tagged section as its opening, headings and tags mixed", () => {
		const rules = section.tag("rules").id("rules").body("Be brief.");
		const flow = section("Flow").body("Follow @rules, then @coding.");

		expect(prompt().add(flow).add(rules).add(coding).render()).toBe(
			[
				"# Flow\n\nFollow <rules>, then # Coding.",
				"<rules>\nBe brief.\n</rules>",
				"# Coding\n\nBrief the question.",
			].join("\n\n"),
		);
	});

	it("never reads values, nor an address, for references", () => {
		const note = section().body("Write to team@example.com about {code}", {
			code: render.string(),
		});

		expect(prompt().add(note).add(coding).render({ code: "@coding" })).toContain(
			"Write to team@example.com about @coding",
		);
	});

	it("refuses, when rendered, a reference to an id none of its sections has", () => {
		const flow = section().body("As @review says.");
		const instructions = prompt().add(flow).add(coding);

		expect(() => instructions.render()).toThrow(
			"Prompt refers to @review, the id of none of its sections",
		);
	});

	it("reads references into and out of branches and cases", () => {
		const instructions = prompt()
			.add(section().body("See @coding."))
			.when("live", (start) => start.add(section("Live").body("Then @coding.")))
			.match({
				on: "policy",
				by: "mode",
				cases: { brief: (start) => start.add(section("Policy").body("As @coding says.")) },
			})
			.add(coding);

		expect(instructions.render({ live: true, policy: { mode: "brief" } })).toBe(
			[
				"See # Coding.",
				"# Live\n\nThen # Coding.",
				"# Policy\n\nAs # Coding says.",
				"# Coding\n\nBrief the question.",
			].join("\n\n"),
		);
	});
});

describe("a prompt's when", () => {
	const identity = section().body("You are {name}.", { name: render.string() });
	const rules = section("Rules").body("Ask {count} questions.", { count: render.number() });
	const tips = section("Tips").body("Take your time.");

	it("renders its branch when the flag holds, and nothing otherwise", () => {
		const instructions = prompt()
			.add(identity)
			.when("strict", (start) => start.add(rules))
			.add(section().body("Begin."));

		expect(instructions.render({ name: "Ada", strict: true, count: 3 })).toBe(
			"You are Ada.\n\n# Rules\n\nAsk 3 questions.\n\nBegin.",
		);
		expect(instructions.render({ name: "Ada", strict: false, count: 3 })).toBe(
			"You are Ada.\n\nBegin.",
		);
	});

	it("renders its other branch when the flag does not hold", () => {
		const instructions = prompt().when(
			"strict",
			(start) => start.add(rules),
			(start) => start.add(tips),
		);

		expect(instructions.render({ strict: false, count: 3 })).toBe("# Tips\n\nTake your time.");
	});

	it("takes a prompt declared elsewhere as a branch", () => {
		const liveRules = prompt().add(section("Keeping the record").body("Note every answer."));

		expect(prompt().when("live", liveRules).render({ live: true })).toBe(
			"# Keeping the record\n\nNote every answer.",
		);
	});

	it("types its values as the flag and both branches' values", () => {
		const instructions = prompt().when(
			"strict",
			(start) => start.add(rules),
			(start) => start.add(identity),
		);

		// @ts-expect-error: name is required even when strict, so the values don't change with it
		expect(instructions.render({ strict: true, count: 3 })).toContain("Ask 3");
		// @ts-expect-error: strict is required
		expect(() => instructions.render({ count: 3, name: "Ada" })).toThrow(
			"Prompt flag strict requires a boolean",
		);
	});

	it("checks its branches' renderers and ids with the prompt's", () => {
		const other = section().body("{count}", { count: render.number() });
		const coding = section("Coding").id("coding").body("");

		expect(() =>
			prompt()
				.add(rules)
				.when("live", (start) => start.add(other)),
		).toThrow("Prompt renderer count conflicts across sections");
		expect(() =>
			prompt()
				.add(coding)
				.when("live", (start) => start.add(coding)),
		).toThrow("Two prompt sections have the id coding");
	});
});

describe("a prompt's match", () => {
	const generated = section("Subject").body("Generate a concise subject.");
	const fixed = section("Subject").body("Use {subject} exactly.", {
		subject: render.of<string>().toJson(),
	});
	const instructions = prompt()
		.add(section().body("Write an email."))
		.match({
			on: "policy",
			by: "mode",
			cases: {
				generate: (start) => start.add(generated),
				fixed: prompt().add(fixed),
				combine: (start) =>
					start.add(
						section("Subjects").body("Combine:\n{subjects}", {
							subjects: render.list<string>().toJson(),
						}),
					),
			},
		});

	it("renders the case its value names, with that value", () => {
		expect(instructions.render({ policy: { mode: "generate" } })).toBe(
			"Write an email.\n\n# Subject\n\nGenerate a concise subject.",
		);
		expect(instructions.render({ policy: { mode: "fixed", subject: "Action required" } })).toBe(
			'Write an email.\n\n# Subject\n\nUse "Action required" exactly.',
		);
		expect(
			instructions.render({ policy: { mode: "combine", subjects: ["First", "Second"] } }),
		).toContain('[\n  "First",\n  "Second"\n]');
	});

	it("types its value as one of its cases' values, tagged with the case", () => {
		// @ts-expect-error: the fixed case needs a subject
		expect(() => instructions.render({ policy: { mode: "fixed" } })).toThrow(
			"Prompt value subject is missing",
		);
		// @ts-expect-error: no case is called unknown
		expect(() => instructions.render({ policy: { mode: "unknown" } })).toThrow(
			"Prompt match on policy has no case unknown",
		);
	});

	it("refuses a value that is not an object, or names no case", () => {
		const renderAny = (values: unknown) => Reflect.apply(instructions.render, undefined, [values]);

		expect(() => renderAny({ policy: "fixed" })).toThrow(
			"Prompt match on policy requires an object",
		);
		expect(() => renderAny({ policy: null })).toThrow(/requires an object/);
		expect(() => renderAny({ policy: [] })).toThrow(/requires an object/);
		expect(() => renderAny({ policy: {} })).toThrow(
			"Prompt match on policy requires a string mode",
		);
		expect(() => renderAny({ policy: { mode: "toString" } })).toThrow(/no case toString/);
	});

	it("leaves its cases' placeholders out of the prompt's conflict check", () => {
		const subject = section().body("{subject}", { subject: render.string() });

		expect(() =>
			prompt()
				.add(subject)
				.match({ on: "policy", by: "mode", cases: { fixed: (start) => start.add(fixed) } }),
		).not.toThrow();
	});

	it("refuses a match without cases, when declared", () => {
		expect(() => prompt().match({ on: "policy", by: "mode", cases: {} })).toThrow(
			"Prompt match on policy requires a case",
		);
	});
});
