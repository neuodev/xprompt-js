/**
 * Renderers: how a typed value becomes prompt text. Every placeholder declares one, so formatting
 * lives next to the placeholder, and nothing is escaped, serialized, trimmed or normalized
 * implicitly. `render` holds the built-in ones; a custom renderer has the same shape.
 *
 *   render.string()                         "Ada"           → "Ada"
 *   render.array((tag) => `- ${tag}`)       ["a", "b"]      → "- a\n- b"
 *   render.pipe(render.last(2), render.json())  [1, 2, 3]   → "[\n  2,\n  3\n]"
 */

/**
 * How a value of type `Input` becomes prompt text. `render` gives the text; `value` gives the
 * projection a following renderer in a `pipe` receives; `empty`, for a list, the text an empty one
 * renders as.
 */
export type Renderer<Input, Output = string> = {
	/** The value as prompt text. */
	render(value: Input): string;
	/** The value as the next renderer of a `pipe` receives it. */
	value(value: Input): Output;
	/** The text an empty list renders as, kept through a `pipe`: "(none)". */
	readonly empty?: string;
};

/** A projection of each item of a list: a renderer, or a function given the item and its index. */
type ItemRenderer<T, Output> = Renderer<T, Output> | ((value: T, index: number) => Output);

/** What an empty list renders as unless the renderer says otherwise. */
const EMPTY_LIST = "(none)";

/** What joins a list's items unless the renderer says otherwise: one per line. */
const LINE_BREAK = "\n";

/** The spaces JSON is indented by: { "a": 1 } → "{\n  \"a\": 1\n}". */
const JSON_INDENT = 2;

/**
 * Wraps an application-specific projection. Its `value` is the projection itself, for a following
 * renderer to take; rendered alone, the projection must give a string.
 *
 *   render.custom((user: User) => user.name).render(ada)        → "Ada"
 *   render.custom((user: User) => ({ id: user.id })).render(ada) → throws: not a string
 */
function custom<Input, Output>(projection: (value: Input) => Output): Renderer<Input, Output> {
	return {
		render: (value) => {
			const rendered = projection(value);
			if (typeof rendered !== "string")
				throw new Error("Prompt renderer requires a final string renderer");
			return rendered;
		},
		value: projection,
	};
}

/** A string exactly as given, whitespace and markup included: " <b>\n " → " <b>\n ". */
function string(): Renderer<string> {
	return custom((value: string) => {
		if (typeof value !== "string") throw new Error("Prompt string renderer requires a string");
		return value;
	});
}

/** The list itself, or a throw for anything that is not one, which its type cannot rule out. */
function readList<T>(values: readonly T[]): readonly T[] {
	if (!Array.isArray(values)) throw new Error("Prompt array renderer requires an array");
	return values;
}

/** A list rendered as its items are, joined: [1, 2] → "1\n2"; [] → "(none)". */
function listItems<T>(empty: string, separator: string): Renderer<readonly T[], readonly T[]> {
	return {
		empty,
		render: (values) => {
			const items = readList(values);
			if (items.length === 0) return empty;
			return items.join(separator);
		},
		value: readList,
	};
}

/**
 * A list with each item projected: a function's results are joined as they are; a renderer's items
 * are joined as it renders them, while its projections are what a `pipe` passes on.
 *
 *   (tag) => `- ${tag}`        ["a", "b"] → "- a\n- b"
 *   (tag, i) => `${i + 1}. ${tag}`  ["a", "b"] → "1. a\n2. b"
 */
function mapItems<T, Output>(
	item: ItemRenderer<T, Output>,
	empty: string,
	separator: string,
): Renderer<readonly T[], readonly Output[]> {
	/** One item's projection: what the function gives, or what the renderer passes on. */
	const project = (value: T, index: number): Output => {
		if (typeof item === "function") return item(value, index);
		return item.value(value);
	};
	const projectAll = (values: readonly T[]): readonly Output[] =>
		readList(values).map((value, index) => project(value, index));
	return {
		empty,
		render: (values) => {
			const projected = projectAll(values);
			if (projected.length === 0) return empty;
			if (typeof item === "function") return projected.join(separator);
			return values.map((value) => item.render(value)).join(separator);
		},
		value: projectAll,
	};
}

function array<T>(
	item?: undefined,
	empty?: string,
	separator?: string,
): Renderer<readonly T[], readonly T[]>;
function array<T, Output>(
	item: ItemRenderer<T, Output>,
	empty?: string,
	separator?: string,
): Renderer<readonly T[], readonly Output[]>;
/**
 * A list of typed values: each item projected (or as it is), joined by `separator`, one per line
 * unless it says otherwise, with an explicit text for the empty list, "(none)" unless it says
 * otherwise. A section is a renderer too, so a list of sections' values renders as sub-sections.
 *
 *   render.array<number>()                       [1, 2] → "1\n2";   [] → "(none)"
 *   render.array(String, "none", ", ")           [1, 2] → "1, 2";   [] → "none"
 *   render.array(repository, "(none)", "\n\n")   one "## Repository …" per item
 */
function array<T, Output>(
	item?: ItemRenderer<T, Output>,
	empty = EMPTY_LIST,
	separator = LINE_BREAK,
): Renderer<readonly T[], readonly T[]> | Renderer<readonly T[], readonly Output[]> {
	if (item === undefined) return listItems<T>(empty, separator);
	return mapItems(item, empty, separator);
}

/**
 * A present, non-empty string, or an explicit fallback for a value that is missing (null, as
 * databases and parsed payloads give it, or undefined) or empty.
 *
 *   render.optionalString("not started")   "in progress" → "in progress"
 *                                         null, undefined or "" → "not started"
 */
function optionalString(fallback: string): Renderer<string | null | undefined> {
	return custom((value: string | null | undefined) => {
		if (value === null || value === undefined || value.length === 0) return fallback;
		return value;
	});
}

/** A finite number, as JavaScript writes it: 3 → "3", 0.5 → "0.5"; NaN or Infinity throws. */
function number(): Renderer<number> {
	return custom((value: number) => {
		if (!Number.isFinite(value)) throw new Error("Prompt number renderer requires a finite number");
		return String(value);
	});
}

/** One of two explicit texts: render.boolean("final", "not final") — true → "final". */
function boolean(whenTrue: string, whenFalse: string): Renderer<boolean> {
	return custom((value: boolean) => {
		if (typeof value !== "boolean") throw new Error("Prompt boolean renderer requires a boolean");
		if (value) return whenTrue;
		return whenFalse;
	});
}

/**
 * At most the final `limit` items of a list, to pipe into another renderer. The limit is a whole
 * number of items, checked when declared.
 *
 *   render.last(2)   [1, 2, 3] → [2, 3];   [1] → [1];   render.last(0)  [1, 2] → []
 */
function last<T>(limit: number): Renderer<readonly T[], readonly T[]> {
	if (!Number.isInteger(limit) || limit < 0)
		throw new Error(`Prompt last renderer requires a whole limit, not ${limit}`);
	return custom((values: readonly T[]) => {
		if (!Array.isArray(values)) throw new Error("Prompt last renderer requires an array");
		/** Where the final items start: 3 items, limit 2 → 1; 1 item, limit 2 → 0, not −1. */
		const start = Math.max(values.length - limit, 0);
		return values.slice(start);
	});
}

/** JSON indented by two spaces: { label: "visit" } → '{\n  "label": "visit"\n}'. */
function json<T>(): Renderer<T> {
	const serialize = (value: T): string => {
		const serialized = JSON.stringify(value, null, JSON_INDENT);
		if (serialized === undefined)
			throw new Error("Prompt JSON renderer cannot serialize this value");
		return serialized;
	};
	return { render: serialize, value: serialize };
}

/**
 * Two renderers composed left to right: the first's projection is what the second renders. An
 * empty list keeps the first one's text for it.
 *
 *   render.pipe(render.last(2), render.array(String, "none", ", "))   [1, 2, 3] → "2, 3"
 *   render.pipe(render.array((n: number) => ({ n }), "none"), render.json())   [] → "none"
 */
function pipe<Input, Intermediate, Output>(
	first: Renderer<Input, Intermediate>,
	second: Renderer<Intermediate, Output>,
): Renderer<Input, Output> {
	return {
		empty: first.empty,
		render: (value) => {
			const intermediate = first.value(value);
			/** An empty list renders as the first renderer says, when it says anything. */
			const emptied = Array.isArray(intermediate) && intermediate.length === 0;
			if (emptied && first.empty !== undefined) return first.empty;
			return second.render(intermediate);
		},
		value: (value) => second.value(first.value(value)),
	};
}

/** The built-in renderers; custom ones use the same shape (`Renderer`). */
export const render = {
	array,
	boolean,
	custom,
	json,
	last,
	number,
	optionalString,
	pipe,
	string,
};
