/**
 * Prompts: sections composed in order, a blank line between them, requiring the values of every
 * section. Composing checks what no one section can: two sections sharing a placeholder with
 * different renderers, two sharing an id, and a reference to an id none of them has.
 *
 *   const instructions = prompt(identity, rules, section.when(({ live }) => live, delegation));
 *   instructions.render({ count: 3, live: false })   → identity's text, a blank line, rules'
 */

import type { Headings } from "@/reference";
import type { Renderer } from "@/render";
import { LEFT_OUT, type PromptTemplate } from "@/section";

/** A union's members as one intersection: { a: string } | { b: number } → { a: string } & { b: number }. */
export type UnionToIntersection<U> = (U extends unknown ? (value: U) => void : never) extends (
	value: infer I,
) => void
	? I
	: never;

/** The values a list of sections renders: every section's, together. */
type ComposedInputs<S extends readonly PromptTemplate<object>[]> = UnionToIntersection<
	S[number] extends infer T ? (T extends PromptTemplate<infer I> ? I : never) : never
> &
	object;

/** A composed prompt, requiring the values of every section. */
export type Prompt<I extends object> = {
	/** The sections' texts in order, a blank line between; a prompt that needs no values takes none. */
	render(...args: keyof I extends never ? [] : [values: I]): string;
	/** Its sections' headings by id, which their text refers to as @id. */
	readonly headings: Headings;
};

/** The values a prompt that needs none renders with. */
const NO_VALUES = {};

/**
 * Composes sections in order, separated by one blank line, leaving out what `section.when` left
 * out. Each section's @id references are read as headings once, here, so a wrong id throws when the
 * prompt is composed, not when it renders.
 *
 *   prompt(section({ body: "{shared}", variables: { shared } }),
 *          section({ title: "Second", body: "{other}", variables: { other } }))
 *     .render({ shared: "A", other: "B" })   → "A\n\n# Second\n\nB"
 *   prompt().render()                        → ""
 */
export function prompt<const S extends readonly PromptTemplate<object>[]>(
	...sections: S
): Prompt<ComposedInputs<S>> {
	checkComposition(sections);
	const headingById = collectHeadings(sections);
	const resolved = sections.map((section) => section.within(headingById));
	return {
		render: (...args) => {
			const values = readValues(args);
			return resolved
				.map((section) => section.render(values))
				.filter((text) => text !== LEFT_OUT)
				.join("\n\n");
		},
		headings: headingById,
	};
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
 *   { name: shared }, { name: shared }               → fine
 *   { name: render.string() }, { name: render.string() } → throws: two instances
 */
function checkComposition(sections: readonly PromptTemplate<object>[]): void {
	const declared = sections.flatMap((section) => [...section.variables]);
	const conflict = declared.find(([name, renderer]) =>
		declared.some((entry) => isConflict(entry, { name, renderer })),
	);
	if (conflict === undefined) return;
	const [name] = conflict;
	throw new Error(`Prompt renderer ${name} conflicts across sections`);
}

/** Whether a declared placeholder is the same name under another renderer. */
function isConflict(
	[name, renderer]: [string, Renderer<unknown, unknown>],
	other: { name: string; renderer: Renderer<unknown, unknown> },
): boolean {
	return name === other.name && renderer !== other.renderer;
}

/**
 * The headings of the sections with an id, by id; two sections of one id throw.
 *
 *   { id: "job", heading: "# Job" }, { id: null, … } → { job: "# Job" }
 *   { id: "job", … }, { id: "job", … }               → throws
 */
function collectHeadings(sections: readonly PromptTemplate<object>[]): Headings {
	const entries = sections.flatMap((section) => listHeading(section));
	const ids = entries.map(([id]) => id);
	const repeated = ids.find((id, index) => ids.indexOf(id) !== index);
	if (repeated !== undefined) throw new Error(`Two prompt sections have the id ${repeated}`);
	return new Map(entries);
}

/** A section's id and heading, as one entry, or none for a section without an id. */
function listHeading(section: PromptTemplate<object>): [string, string][] {
	if (section.id === null || section.heading === null) return [];
	return [[section.id, section.heading]];
}
