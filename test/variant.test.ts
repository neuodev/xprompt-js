import { describe, expect, it } from "vitest";

import { render } from "@/render";
import { section } from "@/section";
import { variant } from "@/variant";

describe("variant", () => {
	const generated = section({ title: "Subject", body: "Generate a concise subject." });
	const fixed = section({
		title: "Subject",
		body: "Use {subject} exactly.",
		variables: { subject: render.of<string>().toJson() },
	});
	const combined = section({
		title: "Subject",
		body: "Combine these subjects:\n{subjects}",
		variables: { subjects: render.list<string>().toJson() },
	});
	const compiled = variant({
		variable: "policy",
		discriminator: "mode",
		cases: { generate: generated, fixed, combine: combined },
	});

	it("renders the section its value's discriminator names", () => {
		expect(compiled.render({ policy: { mode: "generate" } })).toBe(
			"# Subject\n\nGenerate a concise subject.",
		);
		expect(compiled.render({ policy: { mode: "fixed", subject: "Action required" } })).toBe(
			'# Subject\n\nUse "Action required" exactly.',
		);
		expect(
			compiled.render({ policy: { mode: "combine", subjects: ["First", "Second"] } }),
		).toContain('[\n  "First",\n  "Second"\n]');
	});

	it("shares its cases' title and declares its variable only", () => {
		expect(compiled.title).toBe("Subject");
		expect(compiled.id).toBeNull();
		expect(compiled.heading).toBeNull();
		expect([...compiled.variables.keys()]).toEqual(["policy"]);
	});

	it("reads references in each case, under the same selector", () => {
		const chosen = variant({
			variable: "policy",
			discriminator: "mode",
			cases: {
				brief: section({ title: "Policy", body: "Brief as @coding says." }),
				skip: section({ title: "Policy", body: "Skip it." }),
			},
		});
		const resolved = chosen.within(new Map([["coding", "# Coding"]]));

		expect(resolved.render({ policy: { mode: "brief" } })).toBe(
			"# Policy\n\nBrief as # Coding says.",
		);
		expect(resolved.variables).toEqual(chosen.variables);
		expect(resolved.variables.get("policy")).toBe(chosen.variables.get("policy"));
	});

	it("refuses a value that is not an object", () => {
		expect(() => Reflect.apply(compiled.render, undefined, [{ policy: "fixed" }])).toThrow(
			"Prompt variant policy requires an object",
		);
		expect(() => Reflect.apply(compiled.render, undefined, [{ policy: null }])).toThrow(
			/requires an object/,
		);
		expect(() => Reflect.apply(compiled.render, undefined, [{ policy: [] }])).toThrow(
			/requires an object/,
		);
	});

	it("refuses a missing discriminator, and one no case has", () => {
		expect(() => Reflect.apply(compiled.render, undefined, [{ policy: {} }])).toThrow(
			"Prompt variant policy requires string discriminator mode",
		);
		expect(() =>
			Reflect.apply(compiled.render, undefined, [{ policy: { mode: "unknown" } }]),
		).toThrow("Prompt variant policy has no case unknown");
		expect(() =>
			Reflect.apply(compiled.render, undefined, [{ policy: { mode: "toString" } }]),
		).toThrow("Prompt variant policy has no case toString");
	});

	it("refuses cases with different titles", () => {
		expect(() =>
			variant({
				variable: "policy",
				discriminator: "mode",
				cases: { generate: generated, fixed: section({ title: "Other", body: "Other" }) },
			}),
		).toThrow("Prompt variant cases must use the same title");
	});

	it("picks among tagged cases, which share their tag", () => {
		const tagged = variant({
			variable: "policy",
			discriminator: "mode",
			cases: {
				brief: section({ tag: "policy", body: "Be brief." }),
				full: section({ tag: "policy", body: "Be thorough." }),
			},
		});

		expect(tagged.tag).toBe("policy");
		expect(tagged.title).toBeNull();
		expect(tagged.render({ policy: { mode: "full" } })).toBe("<policy>\nBe thorough.\n</policy>");
	});

	it("refuses cases with different tags", () => {
		expect(() =>
			variant({
				variable: "policy",
				discriminator: "mode",
				cases: {
					brief: section({ tag: "policy", body: "" }),
					full: section({ tag: "rules", body: "" }),
				},
			}),
		).toThrow("Prompt variant cases must use the same tag");
		expect(() =>
			variant({
				variable: "policy",
				discriminator: "mode",
				cases: {
					brief: section({ body: "" }),
					full: section({ tag: "policy", body: "" }),
				},
			}),
		).toThrow("Prompt variant cases must use the same tag");
	});

	it("refuses a variant without cases", () => {
		expect(() => variant({ variable: "policy", discriminator: "mode", cases: {} })).toThrow(
			"Prompt variant requires a case",
		);
	});
});
