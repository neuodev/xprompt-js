import { describe, expect, it } from "vitest";

import * as entry from "@/index";

describe("the package's entry", () => {
	it("exports prompt, section, render, dedent and SECTION_ID as its values: the rest are types", () => {
		expect(Object.keys(entry).sort()).toEqual([
			"SECTION_ID",
			"dedent",
			"prompt",
			"render",
			"section",
		]);
	});

	it("composes a prompt from what it exports", () => {
		const rules = entry
			.section("Rules")
			.body("Ask {count} questions, as @coding says.", { count: entry.render.number() });
		const coding = entry.section("Coding").id("coding").body("Brief each question.");

		expect(entry.prompt().add(rules).add(coding).render({ count: 3 })).toBe(
			"# Rules\n\nAsk 3 questions, as # Coding says.\n\n# Coding\n\nBrief each question.",
		);
	});
});
