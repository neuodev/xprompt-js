/**
 * Renderers: how a typed value becomes prompt text, as a chain of steps from the value to its text.
 * Every placeholder declares one, so formatting lives next to the placeholder, and nothing is
 * escaped, serialized, trimmed or normalized implicitly. Each method gives a new renderer, one step
 * longer; renderers come from `render`, never `new`.
 *
 *   render.string()                                       "Ada"      → "Ada"
 *   render.number()                                       3          → "3"
 *   render.list<string>().map((tag) => `- ${tag}`).join() ["a", "b"] → "- a\n- b"
 *   render.list<string>().join(", ").or("none")           []         → "none"
 *   render.of<User>().map((user) => ({ id: user.id })).toJson()  ada → '{\n  "id": 7\n}'
 */

/** What joins a list's items unless `join` is given another: one per line. */
const LINE_BREAK = "\n";

/** The spaces JSON is indented by: { "a": 1 } → "{\n  \"a\": 1\n}". */
const JSON_INDENT = 2;

/**
 * A renderer's steps, as one method: a method's parameter is compared both ways, so a
 * `Renderer<number>` is also a `Renderer<unknown>`, as a section holds its renderers by name.
 */
type Steps<Input, Output> = { project(value: Input): Output };

/**
 * A chain of steps from a value of type `Input` to an `Output`. One whose output is a string renders
 * a placeholder: `Renderer<number>` renders a number.
 */
export class Renderer<Input, Output = string> {
	private constructor(private readonly steps: Steps<Input, Output>) {}

	/** A renderer whose one step is `project`. */
	static from<Input, Output>(project: (value: Input) => Output): Renderer<Input, Output> {
		return new Renderer({ project });
	}

	/**
	 * The value's text, once the chain ends in a string:
	 *   render.number().render(3)                                 → "3"
	 *   render.of<User>().map((user) => user.name).render(ada)    → "Ada"
	 */
	render(this: Renderer<Input, string>, value: Input): string {
		return this.steps.project(value);
	}

	/**
	 * The output turned into something else by `fn`, as Rust's `map` turns a value:
	 *   render.of<User>().map((user) => user.name)                    → renders "Ada"
	 *   render.of<boolean>().map((done) => (done ? "final" : "draft")) → renders "final" for true
	 */
	map<Next>(fn: (value: Output) => Next): Renderer<Input, Next> {
		return Renderer.from((value) => fn(this.steps.project(value)));
	}

	/** The output as JSON, indented by two spaces: { label: "visit" } → '{\n  "label": "visit"\n}'. */
	toJson(): Renderer<Input, string> {
		return Renderer.from((value) => serializeJson(this.steps.project(value)));
	}

	/**
	 * `fallback` for a value that is nothing (null, undefined, "" or []); any other value goes down
	 * the chain. It reads the value the chain was given, so on a list it checks the list, not what
	 * `join` made of it: [""] joins to "" and stays "".
	 *   render.string().or("not started")          null, undefined or "" → "not started"
	 *   render.list<string>().join(", ").or("none")  []                    → "none"
	 */
	or(this: Renderer<Input, string>, fallback: string): Renderer<Input | null | undefined, string> {
		return Renderer.from((value) => {
			if (value === null || value === undefined) return fallback;
			if (isEmpty(value)) return fallback;
			return this.steps.project(value);
		});
	}
}

/**
 * A chain of steps from a value of type `Input` to a list of `Item`s, which `join` or `toJson` ends
 * in a string.
 */
export class ListRenderer<Input, Item> {
	private constructor(private readonly steps: Steps<Input, readonly Item[]>) {}

	/** A list renderer whose one step is `project`. */
	static from<Input, Item>(project: (value: Input) => readonly Item[]): ListRenderer<Input, Item> {
		return new ListRenderer({ project });
	}

	/**
	 * Each item turned into something else by `fn`, given its index, as an array's `map` does:
	 *   .map((tag) => `- ${tag}`)              ["a", "b"] → ["- a", "- b"]
	 *   .map((tag, i) => `${i + 1}. ${tag}`)   ["a", "b"] → ["1. a", "2. b"]
	 *   .map(repository.render)                each item rendered as a section
	 */
	map<Next>(fn: (item: Item, index: number) => Next): ListRenderer<Input, Next> {
		return ListRenderer.from((value) =>
			this.steps.project(value).map((item, index) => fn(item, index)),
		);
	}

	/**
	 * At most the final `count` items. The count is a whole number of items, checked when declared:
	 *   .takeLast(2)   [1, 2, 3] → [2, 3];   [1] → [1];   .takeLast(0)  [1, 2] → []
	 */
	takeLast(count: number): ListRenderer<Input, Item> {
		if (!Number.isInteger(count) || count < 0)
			throw new Error(`Prompt takeLast requires a whole count, not ${count}`);
		return ListRenderer.from((value) => takeLastItems(this.steps.project(value), count));
	}

	/**
	 * The items as one string, `separator` between them, one per line unless given another. Items
	 * are strings by then: `.map(String)` first for numbers.
	 *   .join()       ["a", "b"] → "a\nb"
	 *   .join(", ")   ["a", "b"] → "a, b";   [] → ""
	 */
	join(this: ListRenderer<Input, string>, separator = LINE_BREAK): Renderer<Input, string> {
		return Renderer.from((value) => this.steps.project(value).join(separator));
	}

	/** The list as JSON, indented by two spaces: ["a"] → '[\n  "a"\n]'. */
	toJson(): Renderer<Input, string> {
		return Renderer.from((value) => serializeJson(this.steps.project(value)));
	}
}

/**
 * The final `count` items of a list: 3 items, count 2 → from index 3 − 2 = 1; 1 item, count 2 →
 * from 0, not −1, which `slice` would read from the end.
 */
function takeLastItems<Item>(items: readonly Item[], count: number): readonly Item[] {
	return items.slice(Math.max(items.length - count, 0));
}

/** JSON indented by two spaces; a value JSON cannot hold (undefined, a function) throws. */
function serializeJson(value: unknown): string {
	const serialized = JSON.stringify(value, null, JSON_INDENT);
	if (serialized === undefined) throw new Error("Prompt JSON renderer cannot serialize this value");
	return serialized;
}

/** Whether a value is an empty string or an empty list: "" and [] yes; " " and [""] no. */
function isEmpty(value: unknown): boolean {
	if (value === "") return true;
	return Array.isArray(value) && value.length === 0;
}

/** Any value, as it is, for `map` and `toJson` to turn into text: render.of<User>(). */
function of<T>(): Renderer<T, T> {
	return Renderer.from((value: T) => value);
}

/** A string exactly as given, whitespace and markup included: " <b>\n " → " <b>\n ". */
function string(): Renderer<string> {
	return Renderer.from((value: string) => {
		if (typeof value !== "string") throw new Error("Prompt string renderer requires a string");
		return value;
	});
}

/** A finite number, as JavaScript writes it: 3 → "3", 0.5 → "0.5"; NaN or Infinity throws. */
function number(): Renderer<number> {
	return Renderer.from((value: number) => {
		if (!Number.isFinite(value)) throw new Error("Prompt number renderer requires a finite number");
		return String(value);
	});
}

/** A list of items, for `map`, `takeLast`, then `join` or `toJson`: render.list<Turn>(). */
function list<T>(): ListRenderer<readonly T[], T> {
	return ListRenderer.from((values: readonly T[]) => {
		if (!Array.isArray(values)) throw new Error("Prompt list renderer requires an array");
		return values;
	});
}

/** Where every renderer starts: one of these, then its chain. */
export const render = { list, number, of, string };
