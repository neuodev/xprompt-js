import { describe, expect, expectTypeOf, it } from "vitest";

import {
	checkPlaceholders,
	fillPlaceholders,
	listPlaceholders,
	type PlaceholdersOf,
} from "@/placeholder";
import { render } from "@/render";

describe("PlaceholdersOf", () => {
	it("reads the names a literal text holds, as the regex does", () => {
		expectTypeOf<PlaceholdersOf<"Hi {name}, {count} new">>().toEqualTypeOf<"name" | "count">();
		expectTypeOf<PlaceholdersOf<"{1} {} { a } {{name}} {repo_name}">>().toEqualTypeOf<
			"name" | "repo_name"
		>();
		expectTypeOf<PlaceholdersOf<'{"json": true} {_x1}'>>().toEqualTypeOf<"_x1">();
		expectTypeOf<PlaceholdersOf<"Plain {">>().toEqualTypeOf<never>();
	});

	it("reads any name in a text known only at runtime", () => {
		expectTypeOf<PlaceholdersOf<string>>().toEqualTypeOf<string>();
	});

	it("scans a long text without running out of depth", () => {
		type Long =
			`${"{a} {b} {c} {d} {e} {f} {g} {h} {i} {j} "}${"{k} {l} {m} {n} {o} {p} {q} {r} "}`;
		type Longer = `${Long}${Long}${Long}${Long}${Long}${Long}${Long}${Long}{last}`;

		expectTypeOf<"last">().toExtend<PlaceholdersOf<Longer>>();
	});
});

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
		expect(() => checkPlaceholders("Hi {name}, {name}", { name })).not.toThrow();
		expect(() => checkPlaceholders("plain", {})).not.toThrow();
	});

	it("refuses a placeholder without a renderer, its record's prototype included", () => {
		expect(() => checkPlaceholders("{missing}", {})).toThrow(
			"Prompt placeholder {missing} has no renderer",
		);
		expect(() => checkPlaceholders("{toString}", {})).toThrow(/\{toString\} has no renderer/);
	});

	it("refuses a renderer without a placeholder", () => {
		expect(() => checkPlaceholders("plain", { unused: name })).toThrow(
			"Prompt renderer unused has no placeholder",
		);
	});
});

describe("fillPlaceholders", () => {
	const rendererByName = { name: render.string() };

	it("fills every placeholder with its value, as its renderer renders it", () => {
		expect(fillPlaceholders("{name} / {name}", rendererByName, { name: "Ada" })).toBe("Ada / Ada");
	});

	it("refuses a missing value", () => {
		expect(() => fillPlaceholders("{name}", rendererByName, {})).toThrow(
			"Prompt value name is missing",
		);
	});

	it("refuses a placeholder it has no renderer for, its record's prototype included", () => {
		expect(() => fillPlaceholders("{other}", rendererByName, { other: "x" })).toThrow(
			"Prompt value other is missing",
		);
		expect(() => fillPlaceholders("{toString}", rendererByName, { toString: "x" })).toThrow(
			"Prompt value toString is missing",
		);
	});
});
