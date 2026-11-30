/**
 * Placeholders: the `{name}`s in a section's title and body, each filled by the renderer the
 * section declares under that name. A section's placeholders and renderers must match exactly,
 * checked twice: by the types, for a text written as a literal, and when the section is declared.
 */
import type { Renderer } from "@/render";

/** A placeholder: a name as an identifier reads it, in braces: "{n}", "{repo_name}"; not "{1}". */
const PLACEHOLDER = /\{([A-Za-z_]\w*)\}/gu;

/** A renderer per placeholder's name, as `body` is given them: { count: render.number() }. */
export type RendererByName = Record<string, Renderer<unknown>>;

/** A lower-case letter, which Uppercase makes the upper-case ones. */
type Lower =
	| "a"
	| "b"
	| "c"
	| "d"
	| "e"
	| "f"
	| "g"
	| "h"
	| "i"
	| "j"
	| "k"
	| "l"
	| "m"
	| "n"
	| "o"
	| "p"
	| "q"
	| "r"
	| "s"
	| "t"
	| "u"
	| "v"
	| "w"
	| "x"
	| "y"
	| "z";

/** What a placeholder's name starts with, as PLACEHOLDER reads it: a letter or "_". */
type NameStart = Lower | Uppercase<Lower> | "_";

/** What the rest of a placeholder's name is made of: a letter, "_" or a digit. */
type NamePart = NameStart | "0" | "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9";

/** Whether a text is a placeholder's name: "repo_name" yes; "1st", " a " and "" no. */
type IsName<Text extends string> = Text extends `${NameStart}${infer Rest}`
	? AreNameParts<Rest>
	: false;

/** Whether every character of a text may follow a name's first: "epo_name" yes; "a b" no. */
type AreNameParts<Text extends string> = Text extends ""
	? true
	: Text extends `${NamePart}${infer Rest}`
		? AreNameParts<Rest>
		: false;

/**
 * Every placeholder's name in a text, as one union, read as PLACEHOLDER reads them at runtime; a
 * text known only at runtime (a `string`) could hold any:
 *
 *   PlaceholdersOf<"Hi {name}, {count} new">   → "name" | "count"
 *   PlaceholdersOf<"{1} { a } {{name}}">        → "name"
 *   PlaceholdersOf<"Plain">                     → never
 *   PlaceholdersOf<string>                      → string
 */
export type PlaceholdersOf<Text extends string> = string extends Text
	? string
	: ScanPlaceholders<Text, never>;

/**
 * The names found so far, and those in the text from its next "{" on. A "{" that opens no name is
 * passed over, and the scan goes on from the character after it, as the regex does:
 * "{{name}}" → "{" opens "{name", no name → scan "{name}}" → "name".
 */
type ScanPlaceholders<
	Text extends string,
	Found extends string,
> = Text extends `${string}{${infer After}`
	? After extends `${infer Name}}${infer Rest}`
		? IsName<Name> extends true
			? ScanPlaceholders<Rest, Found | Name>
			: ScanPlaceholders<After, Found>
		: Found
	: Found;

/**
 * The renderers a text's placeholders need: one per placeholder, and none besides. A missing one is
 * a missing property, and one besides is `never`, so both are type errors where the section is
 * declared. A text known only at runtime is checked at runtime alone.
 *
 *   RenderersFor<"count", { count: Renderer<number> }>               → fine
 *   RenderersFor<"count", {}>                                        → count is missing
 *   RenderersFor<"count", { count: …; extra: Renderer<string> }>     → extra is never
 */
export type RenderersFor<Names extends string, Given> = string extends Names
	? Given
	: { [Name in Names]: Renderer<unknown> } & { [Name in Exclude<keyof Given, Names>]: never };

/**
 * Every placeholder's name, in the order the text gives them, repetitions included:
 *   "{a} / {b} / {a}" → ["a", "b", "a"]
 */
export function listPlaceholders(text: string): string[] {
	return Array.from(text.matchAll(PLACEHOLDER), ([, name]) => name);
}

/**
 * Throws unless the text's placeholders and the renderers match exactly: each placeholder has a
 * renderer, and each renderer a placeholder.
 *
 *   "Hi {name}", { name }        → fine
 *   "Hi {name}", {}              → throws: {name} has no renderer
 *   "Hi",        { name }        → throws: name has no placeholder
 */
export function checkPlaceholders(text: string, rendererByName: RendererByName): void {
	const placeholders = new Set(listPlaceholders(text));
	const unrendered = [...placeholders].find((name) => !Object.hasOwn(rendererByName, name));
	if (unrendered !== undefined)
		throw new Error(`Prompt placeholder {${unrendered}} has no renderer`);
	const unplaced = Object.keys(rendererByName).find((name) => !placeholders.has(name));
	if (unplaced !== undefined) throw new Error(`Prompt renderer ${unplaced} has no placeholder`);
}

/**
 * The text with each placeholder replaced by its value, as its renderer renders it. The text was
 * checked when declared, so only a value can be missing here: one its type required but the caller
 * left out.
 *
 *   "Hi {name}", { name: render.string() }, { name: "Ada" } → "Hi Ada"
 *   "Hi {name}", { name: render.string() }, {}              → throws: value name is missing
 */
export function fillPlaceholders(
	text: string,
	rendererByName: RendererByName,
	values: object,
): string {
	return text.replace(PLACEHOLDER, (_, name: string) => {
		/** Own keys only, so "{toString}" finds no renderer on the record's prototype. */
		const rendered = Object.hasOwn(rendererByName, name) && Object.hasOwn(values, name);
		if (!rendered) throw new Error(`Prompt value ${name} is missing`);
		return rendererByName[name].render(Reflect.get(values, name));
	});
}
