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
});
