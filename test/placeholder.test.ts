import { describe, expect, it } from "vitest";

import { checkPlaceholders, fillPlaceholders, listPlaceholders } from "@/placeholder";
import { render } from "@/render";

describe("listPlaceholders", () => {
	it("lists names in order, repetitions included", () => {
		expect(listPlaceholders("{a} / {b} / {a}")).toEqual(["a", "b", "a"]);
	});

	it("reads only identifiers in braces as placeholders", () => {
		expect(listPlaceholders("{1} {} { a } {repo_name} {_x1}")).toEqual(["repo_name", "_x1"]);
	});
});

describe("checkPlaceholders", () => {
	const name = render.string();

	it("accepts placeholders and renderers that match", () => {
		expect(() => checkPlaceholders("Hi {name}, {name}", new Map([["name", name]]))).not.toThrow();
		expect(() => checkPlaceholders("plain", new Map())).not.toThrow();
	});

	it("refuses a placeholder without a renderer", () => {
		expect(() => checkPlaceholders("{missing}", new Map())).toThrow(
			"Prompt placeholder {missing} has no renderer",
		);
	});

	it("refuses a renderer without a placeholder", () => {
		expect(() => checkPlaceholders("plain", new Map([["unused", name]]))).toThrow(
			"Prompt renderer unused has no placeholder",
		);
	});
});

describe("fillPlaceholders", () => {
	const rendererByName = new Map([["name", render.string()]]);

	it("fills every placeholder with its value, as its renderer renders it", () => {
		expect(fillPlaceholders("{name} / {name}", rendererByName, { name: "Ada" })).toBe("Ada / Ada");
	});

	it("refuses a missing value", () => {
		expect(() => fillPlaceholders("{name}", rendererByName, {})).toThrow(
			"Prompt value name is missing",
		);
	});

	it("refuses a placeholder it has no renderer for", () => {
		expect(() => fillPlaceholders("{other}", rendererByName, { other: "x" })).toThrow(
			"Prompt value other is missing",
		);
	});
});
