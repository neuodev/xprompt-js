/**
 * Prompts: sections composed in order, a blank line between them, requiring the values of every
 * section. A prompt is declared as a chain, each `add` giving a new prompt; one prompt can be added
 * to another, so a group of sections is reused as one. Each `add` checks what no one section can:
 * one placeholder under two renderers, and two sections of one id. Rendering checks each @id
 * reference, once every section is in.
 *
 *   prompt()
 *     .add(identity)                     → { name: string }
 *     .add(rules)                        → { name: string } & { count: number }
 *     .render({ name: "Ada", count: 3 }) → identity's text, a blank line, rules'
 */
import type { ReferenceById } from "@/reference";
import type { Renderer } from "@/render";
import type { Section } from "@/section";

/** A placeholder's name and its renderer, as a section declares them. */
type RendererEntry = [string, Renderer<unknown>];

/** What a prompt reads of a section to check its ids and references. */
type Referable = Pick<Section<object>, "id" | "reference" | "listReferences">;

/** One part of a prompt, in order: a section, so far. */
type Part = {
	/** Its sections, for the prompt's ids and references. */
	readonly sections: readonly Referable[];
	/** Its renderers by placeholder, for the prompt's conflict check. */
	readonly renderers: readonly RendererEntry[];
	/** Its text for the values, each @id read as `referenceById` says; "" for none. */
	render(values: object, referenceById: ReferenceById): string;
};

/** The arguments `render` takes: the values, or none for a prompt that needs none. */
type RenderArguments<Values extends object> = keyof Values extends never ? [] : [values: Values];

/** What separates two parts' texts: a blank line. */
const PART_GAP = "\n\n";

/** The values a prompt that needs none renders with. */
const NO_VALUES = {};

/**
 * A chain of sections, requiring every section's values. Each method gives a new prompt; prompts
 * come from `prompt`, never `new`.
 */
export class Prompt<Values extends object> {
	private constructor(private readonly parts: readonly Part[]) {}

	/** A prompt of these parts, checked: no placeholder under two renderers, no id twice. */
	static from<Values extends object>(parts: readonly Part[]): Prompt<Values> {
		checkRenderers(parts);
		checkIds(parts);
		return new Prompt(parts);
	}

	/**
	 * This prompt with a section, or every section of another prompt, after its own; its values are
	 * required too:
	 *   prompt().add(identity).add(rules)   → Prompt<{ name: string } & { count: number }>
	 *   prompt().add(identity).add(liveRules)   → liveRules' sections, in order, after identity
	 */
	add<Added extends object>(addition: Section<Added> | Prompt<Added>): Prompt<Values & Added> {
		if (addition instanceof Prompt) return Prompt.from([...this.parts, ...addition.parts]);
		return Prompt.from([...this.parts, wrapSection(addition)]);
	}

	/**
	 * The sections' texts in order, a blank line between, each @id read as its section's heading or
	 * tag; a prompt that needs no values takes none. A reference to no section throws:
	 *   prompt().add(flow).add(coding).render()   → "# Flow\n\nAs # Coding says.\n\n# Coding\n\n…"
	 * An arrow, so it can be handed on, as a section's can.
	 */
	readonly render = (...args: RenderArguments<Values>): string => {
		const referenceById = collectReferences(this.parts);
		return renderParts({ parts: this.parts, values: readValues(args), referenceById });
	};
}

/** A section as a part of a prompt: itself, its renderers, and its text within the prompt. */
function wrapSection<Values extends object>(section: Section<Values>): Part {
	return {
		sections: [section],
		renderers: [...section.rendererByName],
		render: (values, referenceById) => section.renderInPrompt(values, referenceById),
	};
}

/** The parts' texts in order, a blank line between, leaving out the parts that render none. */
function renderParts({
	parts,
	values,
	referenceById,
}: {
	/** The parts, in order. */
	parts: readonly Part[];
	/** The values the prompt renders. */
	values: object;
	/** How each reference reads, by id. */
	referenceById: ReferenceById;
}): string {
	return parts
		.map((part) => part.render(values, referenceById))
		.filter((text) => text !== "")
		.join(PART_GAP);
}

/** The values given, or none for a prompt that needs none: render() → {}. */
function readValues(args: readonly object[]): object {
	const values = args.at(0);
	if (values === undefined) return NO_VALUES;
	return values;
}

/**
 * Throws when two sections declare one placeholder with different renderers: a placeholder shared
 * by several sections must use the same renderer instance in each, so its value renders one way.
 *
 *   { name: shared }, { name: shared }                  → fine
 *   { name: render.string() }, { name: render.string() } → throws: two instances
 */
function checkRenderers(parts: readonly Part[]): void {
	const declared = parts.flatMap((part) => part.renderers);
	const conflict = declared.find(([name, renderer]) =>
		declared.some(([other, existing]) => other === name && existing !== renderer),
	);
	if (conflict === undefined) return;
	const [name] = conflict;
	throw new Error(`Prompt renderer ${name} conflicts across sections`);
}

/** Throws when two sections share an id: "job" twice → throws. */
function checkIds(parts: readonly Part[]): void {
	const ids = parts.flatMap((part) => part.sections).flatMap((section) => listId(section));
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated !== undefined) throw new Error(`Two prompt sections have the id ${repeated}`);
}

/** A section's id, as a list of one, or none: for flatMap. */
function listId(section: Referable): string[] {
	if (section.id === null) return [];
	return [section.id];
}

/**
 * How a reference to each section with an id reads, by id; a reference to an id no section has
 * throws, naming it:
 *   "# Coding" with id coding, "<rules>" with id rules → { coding: "# Coding", rules: "<rules>" }
 */
function collectReferences(parts: readonly Part[]): ReferenceById {
	const sections = parts.flatMap((part) => part.sections);
	const referenceById = new Map(sections.flatMap((section) => listReference(section)));
	const unknown = sections
		.flatMap((section) => section.listReferences())
		.find((id) => !referenceById.has(id));
	if (unknown !== undefined)
		throw new Error(`Prompt refers to @${unknown}, the id of none of its sections`);
	return referenceById;
}

/** A section's id and how a reference to it reads, as a list of one, or none: for flatMap. */
function listReference(section: Referable): [string, string][] {
	if (section.id === null || section.reference === null) return [];
	return [[section.id, section.reference]];
}

/** Starts a prompt with no sections, for `add` to fill: prompt().add(identity).add(rules). */
export function prompt(): Prompt<Record<never, never>> {
	return Prompt.from([]);
}
