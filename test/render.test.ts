import { describe, expect, it } from "vitest";

import { render } from "@/render";

describe("render.string", () => {
	it("keeps a string exactly as given", () => {
		expect(render.string().render(" <unsafe>\n ")).toBe(" <unsafe>\n ");
	});

	it("refuses anything else", () => {
		expect(() => Reflect.apply(render.string().render, render.string(), [42])).toThrow(
			"Prompt string renderer requires a string",
		);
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

describe("render.of", () => {
	it("passes any value down its chain", () => {
		const done = render.of<boolean>().map((final) => (final ? "final" : "draft"));

		expect(done.render(true)).toBe("final");
		expect(done.render(false)).toBe("draft");
		expect(render.of<string>().render("as is")).toBe("as is");
	});
});

describe("Renderer.map", () => {
	it("turns the output into something else, step after step", () => {
		const name = render
			.of<{ name: string }>()
			.map((user) => user.name)
			.map((text) => text.toUpperCase());

		expect(name.render({ name: "ada" })).toBe("ADA");
	});

	it("maps what an earlier step rendered", () => {
		expect(
			render
				.number()
				.map((text) => `${text}%`)
				.render(12),
		).toBe("12%");
	});
});

describe("Renderer.toJson", () => {
	it("serializes the output, indented by two spaces", () => {
		const user = render
			.of<{ name: string }>()
			.map((input) => ({ label: input.name }))
			.toJson();

		expect(user.render({ name: "visit" })).toBe('{\n  "label": "visit"\n}');
		expect(render.of<string>().toJson().render("quoted")).toBe('"quoted"');
	});

	it("refuses a value JSON cannot hold", () => {
		expect(() => render.of<undefined>().toJson().render(undefined)).toThrow(
			"Prompt JSON renderer cannot serialize this value",
		);
	});
});

describe("Renderer.unwrapOr", () => {
	it("renders the fallback for nothing, and anything else down the chain", () => {
		const summary = render.string().unwrapOr("not started");

		expect(summary.render("in progress")).toBe("in progress");
		expect(summary.render(" ")).toBe(" ");
		expect(summary.render(undefined)).toBe("not started");
		expect(summary.render(null)).toBe("not started");
		expect(summary.render("")).toBe("not started");
	});

	it("renders the fallback for an empty list, never a list of empty strings", () => {
		const tags = render.list<string>().join(", ").unwrapOr("(none)");

		expect(tags.render([])).toBe("(none)");
		expect(tags.render(null)).toBe("(none)");
		expect(tags.render([""])).toBe("");
		expect(tags.render(["a", "b"])).toBe("a, b");
	});
});

describe("render.list", () => {
	it("joins its items, one per line unless given another separator", () => {
		expect(render.list<string>().join().render(["a", "b"])).toBe("a\nb");
		expect(render.list<string>().join(", ").render(["a", "b"])).toBe("a, b");
		expect(render.list<string>().join().render([])).toBe("");
	});

	it("refuses a value that is not a list", () => {
		const tags = render.list<string>().join();

		expect(() => Reflect.apply(tags.render, tags, ["no"])).toThrow(
			"Prompt list renderer requires an array",
		);
	});
});

describe("ListRenderer.map", () => {
	it("turns each item into something else, given its index", () => {
		const bullets = render
			.list<string>()
			.map((tag) => `- ${tag}`)
			.join();
		const numbered = render
			.list<string>()
			.map((tag, index) => `${index + 1}. ${tag}`)
			.join();

		expect(bullets.render(["one", "two"])).toBe("- one\n- two");
		expect(numbered.render(["first", "second"])).toBe("1. first\n2. second");
	});

	it("turns numbers into strings before joining them", () => {
		expect(render.list<number>().map(String).join(", ").render([1, 2])).toBe("1, 2");
	});
});

describe("ListRenderer.takeLast", () => {
	const lastTwo = render.list<number>().takeLast(2).map(String).join(", ");

	it("keeps at most the final items", () => {
		expect(lastTwo.render([1, 2, 3])).toBe("2, 3");
		expect(lastTwo.render([1])).toBe("1");
		expect(render.list<number>().takeLast(0).toJson().render([1, 2])).toBe("[]");
	});

	it("refuses a count that is not a whole number of items, when declared", () => {
		expect(() => render.list().takeLast(-1)).toThrow(
			"Prompt takeLast requires a whole count, not -1",
		);
		expect(() => render.list().takeLast(1.5)).toThrow(/not 1.5/);
	});
});

describe("a chain's types", () => {
	it("render only a chain that ends in a string", () => {
		const user = render.of<{ id: number }>().map((input) => ({ id: input.id }));
		const ids = render.list<number>();

		// @ts-expect-error: the output is an object, not text
		expect(user.render({ id: 7 })).toEqual({ id: 7 });
		// @ts-expect-error: numbers are joined only once mapped to strings
		expect(ids.join().render([1, 2])).toBe("1\n2");
		// @ts-expect-error: a fallback only for a chain that ends in a string
		expect(user.unwrapOr("none").render(null)).toBe("none");
	});
});

describe("ListRenderer.toJson", () => {
	it("serializes the list, indented by two spaces", () => {
		const values = render
			.list<number>()
			.map((value) => ({ value }))
			.toJson();

		expect(values.render([1])).toBe('[\n  {\n    "value": 1\n  }\n]');
		expect(values.render([])).toBe("[]");
	});
});
