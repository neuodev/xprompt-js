import { describe, expect, it } from "vitest";

import { openTag, readTag, wrapInTag } from "@/tag";

describe("readTag", () => {
	it("takes a name as XML writes one", () => {
		expect(["rules", "their-commits", "doc.v2", "_x", "Rules2"].map(readTag)).toEqual([
			"rules",
			"their-commits",
			"doc.v2",
			"_x",
			"Rules2",
		]);
		expect(readTag(undefined)).toBeNull();
	});

	it("refuses a name XML would not take", () => {
		expect(() => readTag("2nd")).toThrow("Prompt tag 2nd is invalid");
		expect(() => readTag("a b")).toThrow("Prompt tag a b is invalid");
		expect(() => readTag("<rules>")).toThrow("Prompt tag <rules> is invalid");
		expect(() => readTag("")).toThrow("Prompt tag  is invalid");
	});
});

describe("openTag", () => {
	it("writes the tag's opening", () => {
		expect(openTag("rules")).toBe("<rules>");
	});
});

describe("wrapInTag", () => {
	it("puts the body between the opening and closing, each on its own line", () => {
		expect(wrapInTag({ tag: "rules", body: "Be brief.\nBe kind." })).toBe(
			"<rules>\nBe brief.\nBe kind.\n</rules>",
		);
	});

	it("neither indents nor escapes the body", () => {
		expect(wrapInTag({ tag: "note", body: "  a < b </note>" })).toBe(
			"<note>\n  a < b </note>\n</note>",
		);
	});
});
