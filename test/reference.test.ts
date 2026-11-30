import { describe, expect, it } from "vitest";

import { resolveReferences, SECTION_ID } from "@/reference";

describe("SECTION_ID", () => {
	it("matches lower kebab-case only", () => {
		expect(["coding", "their-commits", "step-2"].every((id) => SECTION_ID.test(id))).toBe(true);
		expect(
			["Coding", "their_commits", "-coding", "coding-", "2nd"].some((id) => SECTION_ID.test(id)),
		).toBe(false);
	});
});

describe("resolveReferences", () => {
	const headings = new Map([
		["coding", "# Coding"],
		["their-commits", "## Their commits"],
	]);

	it("reads each @id as its section's heading", () => {
		expect(resolveReferences("as @coding says (@their-commits)", headings)).toBe(
			"as # Coding says (## Their commits)",
		);
	});

	it("never reads an address as a reference", () => {
		expect(resolveReferences("write to team@example.com or a.@coding", headings)).toBe(
			"write to team@example.com or a.@coding",
		);
	});

	it("refuses a reference to an id no section has", () => {
		expect(() => resolveReferences("as @review says", headings)).toThrow(
			"Prompt refers to @review, the id of none of its sections",
		);
	});
});
