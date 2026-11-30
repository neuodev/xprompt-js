/**
 * Sections: a body of static text under a Markdown heading, with a renderer for each placeholder,
 * its input type inferred from them. `section.when` renders one only when its values call for it.
 * A declaration fails at once: a placeholder without a renderer, a renderer without a placeholder,
 * an invalid title, level or id.
 *
 *   const rules = section({
 *     title: "Rules",
 *     body: "Ask {count} questions.",
 *     variables: { count: render.number() },
 *   });
 *   rules.render({ count: 3 })   → "# Rules\n\nAsk 3 questions."
 */
import { dedent } from "@/dedent";
import { checkPlaceholders, fillPlaceholders, listPlaceholders } from "@/placeholder";
import { type Headings, resolveReferences, SECTION_ID } from "@/reference";
import type { Renderer } from "@/render";

/** A renderer per placeholder, as a section declares them: { count: render.number() }. */
export type Variables = Record<string, Renderer<unknown, unknown>>;

/**
 * The values a section's renderers take, by placeholder: { count: render.number() } →
 * { count: number }; none for a section that declares no variables.
 */
export type Inputs<V extends Variables | undefined> = V extends Variables
	? { [K in keyof V]: V[K] extends Renderer<infer T, unknown> ? T : never }
	: Record<never, never>;

/** One compiled section, or what stands for one (a variant, a section left in or out). */
export type PromptTemplate<I extends object> = {
	/** The section's heading; null for untitled text, such as the opening identity. */
	readonly title: string | null;
	/** The id other sections refer to it by, as @id; null for a section nothing refers to. */
	readonly id: string | null;
	/** Its heading as rendered, "# Their commits", for a section with an id; null otherwise. */
	readonly heading: string | null;
	/** Its renderers by placeholder, which `prompt` checks across its sections. */
	readonly variables: ReadonlyMap<string, Renderer<unknown, unknown>>;
	/** The section's text, its heading and body filled from the values. */
	render(values: I): string;
	/**
	 * The same section with each @id in its own text read as that section's heading, as `prompt`
	 * composes it: "as @coding says" → "as # Coding says". Values are never read for references.
	 */
	within(headings: Headings): PromptTemplate<I>;
};

/**
 * A section is also a renderer of its values, so a list of them renders as sub-sections:
 * render.array(repository, "(none)", "\n\n") renders one `## Repository {n}` per item.
 */
export type Section<I extends object> = PromptTemplate<I> & Renderer<I>;

/** What `section` is given. */
type SectionDefinition<V extends Variables | undefined> = {
	/**
	 * The id other sections refer to this one by, as @id, so they name it as its heading reads, and
	 * a title changed changes both: lower kebab-case, "their-commits". The title of a section with
	 * an id holds no placeholder, so its heading reads the same every time.
	 */
	id?: string;
	/** The heading, which may hold placeholders: "Repository {n}: {name}". None for untitled text. */
	title?: string;
	/** The heading's level: 1 for `#`, the default; 2 for a sub-section's `##`; up to 6. */
	level?: number;
	/** The text under the heading, dedented, with its placeholders: "Ask {count} questions." */
	body: string;
	/** A renderer per placeholder of the title and body. */
	variables?: V;
};

/** The heading level a section has unless it says otherwise: `#`. */
const TOP_LEVEL = 1;

/** The deepest heading Markdown has: `######`. */
const MAX_LEVEL = 6;

/** A title: one line that neither starts a heading itself nor has outer whitespace. */
const TITLE = /^[^\s#](?:[^\n]*\S)?$/u;

/** What a section left out renders as: nothing, which `prompt` drops. */
export const LEFT_OUT = "";

/**
 * Declares one prompt section, titled or not, at a heading level. Its title fills its placeholders
 * from the same values as its body.
 *
 *   section({ body: "You are a helpful assistant." }).render({})
 *     → "You are a helpful assistant."
 *   section({ level: 2, title: "Repository {n}", body: "Name: {name}", variables })
 *     .render({ n: 1, name: "ledger" })   → "## Repository 1\n\nName: ledger"
 */
export function section<const V extends Variables | undefined = undefined>(
	definition: SectionDefinition<V>,
): Section<Inputs<V>> {
	const title = readTitle(definition.title);
	const level = readLevel(definition.level);
	const id = readId(definition.id);
	const heading = buildHeading({ id, title, level });
	const body = dedent(definition.body);
	const variables = mapVariables(definition.variables);
	checkPlaceholders(title === null ? body : `${title}\n${body}`, variables);

	/** The heading and body with their placeholders filled from the same values. */
	const fill = (values: Inputs<V>): string => {
		const filled = fillPlaceholders(body, variables, values);
		if (title === null) return filled;
		return writeTitled({ title: fillPlaceholders(title, variables, values), level, body: filled });
	};
	const declared: Section<Inputs<V>> = {
		title,
		id,
		heading,
		variables,
		render: fill,
		value: fill,
		within: (headings) => {
			const resolved = resolveReferences(body, headings);
			if (resolved === body) return declared;
			return section({ ...definition, body: resolved });
		},
	};
	return declared;
}

/** The title, or null for untitled text; one that is not a single clean line throws. */
function readTitle(title: string | undefined): string | null {
	if (title === undefined) return null;
	if (!TITLE.test(title)) throw new Error(`Prompt title ${title} is invalid`);
	return title;
}

/** The heading's level, 1 unless given; one Markdown has not (0, 7, 1.5) throws. */
function readLevel(level: number | undefined): number {
	if (level === undefined) return TOP_LEVEL;
	if (!Number.isInteger(level) || level < TOP_LEVEL || level > MAX_LEVEL)
		throw new Error(`Prompt heading level ${level} is not ${TOP_LEVEL} to ${MAX_LEVEL}`);
	return level;
}

/** The section's id, or null for one nothing refers to; one not in kebab-case throws. */
function readId(id: string | undefined): string | null {
	if (id === undefined) return null;
	if (!SECTION_ID.test(id)) throw new Error(`Prompt section id ${id} is not kebab-case`);
	return id;
}

/**
 * The heading of a section with an id, as others refer to it: "# Their commits"; null for one with
 * none. An id needs a title without placeholders, so the heading reads the same every time.
 *
 *   { id: "commits", title: "Their commits", level: 2 } → "## Their commits"
 *   { id: null, … }                                     → null
 */
function buildHeading({
	id,
	title,
	level,
}: {
	/** The section's id, read by readId. */
	id: string | null;
	/** The section's title, read by readTitle. */
	title: string | null;
	/** The heading's level, read by readLevel. */
	level: number;
}): string | null {
	if (id === null) return null;
	if (title === null) throw new Error(`Prompt section ${id} has an id but no title`);
	if (listPlaceholders(title).length > 0)
		throw new Error(`Prompt section ${id} has an id, so its title takes no placeholder`);
	return writeHeading({ title, level });
}

/** A Markdown heading: { title: "Rules", level: 2 } → "## Rules". */
function writeHeading({ title, level }: { title: string; level: number }): string {
	return `${"#".repeat(level)} ${title}`;
}

/** The body under its heading, a blank line between: "# Rules\n\nAsk 3 questions." */
function writeTitled({
	title,
	level,
	body,
}: {
	title: string;
	level: number;
	body: string;
}): string {
	return `${writeHeading({ title, level })}\n\n${body}`;
}

/** The renderers by placeholder; a section that declares none has an empty map. */
function mapVariables(variables: Variables | undefined): Map<string, Renderer<unknown, unknown>> {
	if (variables === undefined) return new Map();
	return new Map(Object.entries(variables));
}

/**
 * Renders the section only when `included` holds for the values; left out, `prompt` leaves no gap
 * for it. It keeps what the section declares, so the prompt's checks still see it.
 *
 *   prompt(identity, section.when(({ live }) => live, delegation)).render({ live: false })
 *     → identity's text alone
 */
function whenIncluded<P extends object, I extends object>(
	included: (values: P) => boolean,
	template: PromptTemplate<I>,
): PromptTemplate<P & I> {
	return {
		...template,
		within: (headings) => whenIncluded(included, template.within(headings)),
		render: (values) => {
			const called = included(values);
			if (!called) return LEFT_OUT;
			return template.render(values);
		},
	};
}

section.when = whenIncluded;
