/**
 * Placeholders: the `{name}`s in a section's title and body, each filled by the renderer the
 * section declares under that name. A section's placeholders and renderers must match exactly,
 * checked when it is declared.
 */
import type { Renderer } from "@/render";

/** A placeholder: a name as an identifier reads it, in braces: "{n}", "{repo_name}"; not "{1}". */
const PLACEHOLDER = /\{([A-Za-z_]\w*)\}/gu;

/** A renderer per name, as a section holds them. */
export type RendererByName = ReadonlyMap<string, Renderer<unknown, unknown>>;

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
export function checkPlaceholders(text: string, renderers: ReadonlyMap<string, unknown>): void {
	const placeholders = new Set(listPlaceholders(text));
	const unrendered = [...placeholders].find((name) => !renderers.has(name));
	if (unrendered !== undefined)
		throw new Error(`Prompt placeholder {${unrendered}} has no renderer`);
	const unplaced = [...renderers.keys()].find((name) => !placeholders.has(name));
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
		const renderer = rendererByName.get(name);
		if (renderer === undefined || !Object.hasOwn(values, name))
			throw new Error(`Prompt value ${name} is missing`);
		return renderer.render(Reflect.get(values, name));
	});
}
