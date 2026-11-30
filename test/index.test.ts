import { describe, expect, it } from "vitest";

import * as entry from "@/index";

describe("the package's entry", () => {
	it("exports the declarations, render, dedent and SECTION_ID as its values: the rest are types", () => {
		expect(Object.keys(entry).sort()).toEqual([
			"SECTION_ID",
			"dedent",
			"prompt",
			"render",
			"section",
			"variant",
		]);
	});

	it("composes a prompt from what it exports", () => {
		const rules = entry.section({
			title: "Rules",
			body: "Ask {count} questions, as @coding says.",
			variables: { count: entry.render.number() },
		});
		const coding = entry.section({ id: "coding", title: "Coding", body: "Brief each question." });

		expect(entry.prompt(rules, coding).render({ count: 3 })).toBe(
			"# Rules\n\nAsk 3 questions, as # Coding says.\n\n# Coding\n\nBrief each question.",
		);
	});
});
