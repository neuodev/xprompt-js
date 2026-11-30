import { describe, expect, it } from "vitest";

import { render } from "@/render";

describe("render.string", () => {
	it("keeps a string exactly as given", () => {
		expect(render.string().render(" <unsafe>\n ")).toBe(" <unsafe>\n ");
	});

	it("refuses anything else", () => {
		expect(() => Reflect.apply(render.string().render, undefined, [42])).toThrow(
			"Prompt string renderer requires a string",
		);
	});
});

describe("render.array", () => {
	it("renders a list as it is, one item per line", () => {
		const numbers = render.array<number>();

		expect(numbers.render([1, 2])).toBe("1\n2");
		expect(numbers.render([])).toBe("(none)");
		expect(numbers.value([1, 2])).toEqual([1, 2]);
	});

	it("projects each item with a function, given its index", () => {
		const bullets = render.array((value: string) => `- ${value}`, "(nothing)");
		const numbered = render.array((value: string, index) => `${index + 1}. ${value}`);

		expect(bullets.render([])).toBe("(nothing)");
		expect(bullets.render(["one", "two"])).toBe("- one\n- two");
		expect(numbered.render(["first", "second"])).toBe("1. first\n2. second");
	});

	it("renders each item with a renderer, and passes on its projections", () => {
		const upper = render.custom((value: string) => ({ upper: value.toUpperCase() }));
		const strings = render.array(render.string());

		expect(strings.render(["one", "two"])).toBe("one\ntwo");
		expect(strings.render([])).toBe("(none)");
		expect(render.array(upper).value(["a"])).toEqual([{ upper: "A" }]);
	});

	it("joins with a separator of its own, after the empty text", () => {
		expect(render.array(String, "empty", ", ").render([1, 2])).toBe("1, 2");
		expect(render.array<number>(undefined, "empty", ", ").render([1, 2])).toBe("1, 2");
	});

	it("refuses a value that is not a list", () => {
		expect(() =>
			Reflect.apply(render.array((value: string) => value).render, undefined, ["no"]),
		).toThrow("Prompt array renderer requires an array");
		expect(() => Reflect.apply(render.array().render, undefined, ["no"])).toThrow(
			"Prompt array renderer requires an array",
		);
	});
});

describe("render.optionalString", () => {
	it("renders a present string, and the fallback for a missing or empty one", () => {
		const summary = render.optionalString("not started");

		expect(summary.render("in progress")).toBe("in progress");
		expect(summary.render(undefined)).toBe("not started");
		expect(summary.render(null)).toBe("not started");
		expect(summary.render("")).toBe("not started");
	});
});

describe("render.number", () => {
	it("renders a finite number as JavaScript writes it", () => {
		expect(render.number().render(3)).toBe("3");
		expect(render.number().render(0.5)).toBe("0.5");
	});

	it("refuses NaN and Infinity", () => {
		expect(() => render.number().render(Number.NaN)).toThrow(
			"Prompt number renderer requires a finite number",
		);
		expect(() => render.number().render(Number.POSITIVE_INFINITY)).toThrow(/finite number/);
	});
});

describe("render.boolean", () => {
	it("renders one of its two texts", () => {
		const finality = render.boolean("final", "not final");

		expect(finality.render(true)).toBe("final");
		expect(finality.render(false)).toBe("not final");
	});

	it("refuses anything but a boolean", () => {
		expect(() => Reflect.apply(render.boolean("yes", "no").render, undefined, ["yes"])).toThrow(
			"Prompt boolean renderer requires a boolean",
		);
	});
});

describe("render.last", () => {
	it("keeps at most the final items", () => {
		expect(render.last<number>(2).value([1, 2, 3])).toEqual([2, 3]);
		expect(render.last<number>(2).value([1])).toEqual([1]);
		expect(render.last<number>(0).value([1, 2])).toEqual([]);
	});

	it("refuses a limit that is not a whole number of items, when declared", () => {
		expect(() => render.last(-1)).toThrow("Prompt last renderer requires a whole limit, not -1");
		expect(() => render.last(1.5)).toThrow(/not 1.5/);
	});

	it("refuses a value that is not a list", () => {
		expect(() => Reflect.apply(render.last(1).value, undefined, ["no"])).toThrow(
			"Prompt last renderer requires an array",
		);
	});
});

describe("render.json", () => {
	it("serializes indented by two spaces", () => {
		expect(render.json().render({ label: "visit" })).toBe('{\n  "label": "visit"\n}');
		expect(render.json<string>().value("quoted")).toBe('"quoted"');
	});

	it("refuses a value JSON cannot hold", () => {
		expect(() => render.json().render(undefined)).toThrow(
			"Prompt JSON renderer cannot serialize this value",
		);
	});
});

describe("render.custom", () => {
	it("renders a projection that gives a string", () => {
		expect(render.custom((value: { name: string }) => value.name).render({ name: "Ada" })).toBe(
			"Ada",
		);
	});

	it("refuses to render a projection that gives anything else", () => {
		expect(() => render.custom(() => ({ value: 1 })).render(undefined)).toThrow(
			"Prompt renderer requires a final string renderer",
		);
	});
});

describe("render.pipe", () => {
	it("renders the first renderer's projection with the second", () => {
		const values = render.pipe(render.last<number>(2), render.array(String, "none", ", "));

		expect(values.render([1, 2, 3])).toBe("2, 3");
	});

	it("serializes a typed custom projection", () => {
		const value = render.pipe(
			render.custom((input: { name: string }) => ({ label: input.name })),
			render.json(),
		);

		expect(value.render({ name: "visit" })).toBe('{\n  "label": "visit"\n}');
		expect(value.value({ name: "visit" })).toBe('{\n  "label": "visit"\n}');
	});

	it("keeps the first renderer's text for an empty list", () => {
		const values = render.pipe(
			render.array((value: number) => ({ value }), "none"),
			render.json(),
		);

		expect(values.empty).toBe("none");
		expect(values.render([])).toBe("none");
		expect(values.render([1])).toBe('[\n  {\n    "value": 1\n  }\n]');
	});

	it("renders an empty list with the second renderer when the first has no text for it", () => {
		const values = render.pipe(
			render.custom((_value: string): string[] => []),
			render.json(),
		);

		expect(values.render("ignored")).toBe("[]");
	});
});
