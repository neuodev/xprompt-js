import { describe, expect, it } from "vitest";

import { listReferences, resolveReferences, SECTION_ID } from "@/reference";

describe("SECTION_ID", () => {
	it("matches lower kebab-case only", () => {
		const valid = ["coding", "their-commits", "step-2"];
		const invalid = ["Coding", "their_commits", "-coding", "coding-", "2nd"];

		expect(valid.every((id) => SECTION_ID.test(id))).toBe(true);
		expect(invalid.some((id) => SECTION_ID.test(id))).toBe(false);
	});
});

describe("listReferences", () => {
	it("lists the ids a text refers to, in order", () => {
		expect(listReferences("as @coding says, then @review and @coding")).toEqual([
			"coding",
			"review",
			"coding",
		]);
	});

	it("never reads an address as a reference", () => {
		expect(listReferences("write to team@example.com or a.@coding")).toEqual([]);
	});
});

describe("resolveReferences", () => {
	const referenceById = new Map([
		["coding", "# Coding"],
		["rules", "<rules>"],
	]);

	it("reads each @id as its section's heading or tag", () => {
		expect(resolveReferences("as @coding says (@rules)", referenceById)).toBe(
			"as # Coding says (<rules>)",
		);
	});

	it("never reads an address as a reference", () => {
		expect(resolveReferences("write to team@example.com or a.@coding", referenceById)).toBe(
			"write to team@example.com or a.@coding",
		);
	});

	it("refuses a reference to an id no section has", () => {
		expect(() => resolveReferences("as @review says", referenceById)).toThrow(
			"Prompt refers to @review, the id of none of its sections",
		);
	});
});
