/**
 * Variants: one section of several, picked by a discriminator in the value it renders. Every case
 * shares one title and one tag, so the prompt reads the same whichever case renders.
 *
 *   const subject = variant({
 *     variable: "policy",
 *     discriminator: "mode",
 *     cases: { generate, fixed },
 *   });
 *   subject.render({ policy: { mode: "fixed", subject: "Hi" } })  → fixed's text, for that value
 */

import type { Headings } from "@/reference";
import { type Renderer, render } from "@/render";
import type { PromptTemplate } from "@/section";

/** The values a section renders. */
type TemplateInput<T> = T extends PromptTemplate<infer I> ? I : never;

/** One case's values, tagged with its key: { mode: "fixed", subject: string }. */
type VariantValue<D extends string, C extends Record<string, PromptTemplate<object>>> = {
	[K in keyof C & string]: TemplateInput<C[K]> & Record<D, K>;
}[keyof C & string];

/** The values a variant renders: its variable, holding any one case's values. */
type VariantInput<
	N extends string,
	D extends string,
	C extends Record<string, PromptTemplate<object>>,
> = { [K in N]: VariantValue<D, C> };

/** What `variant` is given. */
type VariantDefinition<
	N extends string,
	D extends string,
	C extends Record<string, PromptTemplate<object>>,
> = {
	/** The value it renders, by name: "policy". */
	variable: N;
	/** The value's field that names its case: "mode". */
	discriminator: D;
	/** A section per case, by the discriminator's value: { generate, fixed }. */
	cases: C;
};

/** How a variant picks its case. */
type Selection = {
	/** The value it renders, by name. */
	variable: string;
	/** The value's field that names its case. */
	discriminator: string;
	/** The renderer the variant declares for its variable, which `prompt` checks across sections. */
	selector: Renderer<unknown, unknown>;
};

/**
 * Selects one section by a value's string discriminator; the selected case renders the value
 * itself, discriminator included.
 *
 *   { policy: { mode: "fixed", subject: "Hi" } }   → `fixed` renders { mode: "fixed", subject: "Hi" }
 *   { policy: { mode: "unknown" } }                → throws: no case unknown
 */
export function variant<
	const N extends string,
	const D extends string,
	const C extends Record<string, PromptTemplate<object>>,
>(definition: VariantDefinition<N, D, C>): PromptTemplate<VariantInput<N, D, C>> {
	// Declares the variable for the prompt's checks only; the selected case renders the value.
	const selector: Renderer<unknown, unknown> = render.string();
	return selectCase(
		{ variable: definition.variable, discriminator: definition.discriminator, selector },
		definition.cases,
	);
}

/**
 * The variant over `cases`: their title and tag, and each value rendered by the case its
 * discriminator names. Read within a prompt's headings, it is the same variant over each case read
 * within them, under the same selector, so the prompt's checks still match it.
 */
function selectCase<I extends object>(
	selection: Selection,
	cases: Record<string, PromptTemplate<object>>,
): PromptTemplate<I> {
	const first = readFirstCase(cases);
	return {
		title: first.title,
		tag: first.tag,
		id: null,
		heading: null,
		variables: new Map([[selection.variable, selection.selector]]),
		within: (headings) => selectCase(selection, resolveCases(cases, headings)),
		render: (values) => renderCase({ selection, cases, values }),
	};
}

/** Each case read within a prompt's headings, under the same key. */
function resolveCases(
	cases: Record<string, PromptTemplate<object>>,
	headings: Headings,
): Record<string, PromptTemplate<object>> {
	return Object.fromEntries(
		Object.entries(cases).map(([key, template]) => [key, template.within(headings)]),
	);
}

/**
 * The value rendered by the case its discriminator names; a value that is not an object, a
 * discriminator that is not a string, or one no case has, throws.
 *
 *   { policy: { mode: "fixed", … } } → cases.fixed.render({ mode: "fixed", … })
 */
function renderCase({
	selection,
	cases,
	values,
}: {
	/** How the variant picks its case. */
	selection: Selection;
	/** A section per case, by the discriminator's value. */
	cases: Record<string, PromptTemplate<object>>;
	/** The values the prompt renders, the variant's variable among them. */
	values: object;
}): string {
	const value = Reflect.get(values, selection.variable);
	if (!isRecord(value)) throw new Error(`Prompt variant ${selection.variable} requires an object`);
	const discriminator = value[selection.discriminator];
	if (typeof discriminator !== "string")
		throw new Error(
			`Prompt variant ${selection.variable} requires string discriminator ${selection.discriminator}`,
		);
	/** Own keys only, so "toString" is no case. */
	const known = Object.hasOwn(cases, discriminator);
	if (!known) throw new Error(`Prompt variant ${selection.variable} has no case ${discriminator}`);
	return cases[discriminator].render(value);
}

/**
 * The first case, whose title and tag every case shares; no case, or cases of different titles or
 * tags, throw.
 *
 *   { a: <rules>…, b: <rules>… }   → a
 *   { a: # Rules…, b: <rules>… }   → throws: the same title
 */
function readFirstCase(cases: Record<string, PromptTemplate<object>>): PromptTemplate<object> {
	const templates = Object.values(cases);
	const first = templates.at(0);
	if (first === undefined) throw new Error("Prompt variant requires a case");
	if (templates.some((template) => template.title !== first.title))
		throw new Error("Prompt variant cases must use the same title");
	if (templates.some((template) => template.tag !== first.tag))
		throw new Error("Prompt variant cases must use the same tag");
	return first;
}

/** Whether a value is a plain object, its fields readable by name: {} yes; [], null, "x" no. */
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
