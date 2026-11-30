/**
 * Sections: a body of static text under a Markdown heading or wrapped in an XML-like tag, with a
 * renderer for each placeholder, its input type inferred from them. `section.when` renders one only
 * when its values call for it. A declaration fails at once: a placeholder without a renderer, a
 * renderer without a placeholder, an invalid title, tag, level or id.
 *
 *   const rules = section({
 *     title: "Rules",
 *     body: "Ask {count} questions.",
 *     variables: { count: render.number() },
 *   });
 *   rules.render({ count: 3 })   → "# Rules\n\nAsk 3 questions."
 *   with `tag: "rules"` in place of its title → "<rules>\nAsk 3 questions.\n</rules>"
 */
import { dedent } from "@/dedent";
import { checkPlaceholders, fillPlaceholders, listPlaceholders } from "@/placeholder";
import { type Headings, resolveReferences, SECTION_ID } from "@/reference";
import type { Renderer } from "@/render";
import { openTag, readTag, wrapInTag } from "@/tag";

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
	/** The section's heading; null for untitled or tagged text, such as the opening identity. */
	readonly title: string | null;
	/** The tag its body is wrapped in, "rules" for <rules>…</rules>; null for an untagged section. */
	readonly tag: string | null;
	/** The id other sections refer to it by, as @id; null for a section nothing refers to. */
	readonly id: string | null;
	/**
	 * How a reference to it reads, for a section with an id: its heading, "# Their commits", or its
	 * tag's opening, "<their-commits>"; null otherwise.
	 */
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

/** What `section` is given: a title, a tag or neither, never both. */
type SectionDefinition<V extends Variables | undefined> = {
	/**
	 * The id other sections refer to this one by, as @id, so they name it as its heading or tag
	 * reads, and a title changed changes both: lower kebab-case, "their-commits". The title of a
	 * section with an id holds no placeholder, so its heading reads the same every time.
	 */
	id?: string;
	/** The text under the heading or inside the tag, dedented: "Ask {count} questions." */
	body: string;
	/** A renderer per placeholder of the title and body. */
	variables?: V;
} & (Headed | Tagged);

/** A section under a Markdown heading, or untitled text. */
type Headed = {
	/** The heading, which may hold placeholders: "Repository {n}: {name}". None for untitled text. */
	title?: string;
	/** The heading's level: 1 for `#`, the default; 2 for a sub-section's `##`; up to 6. */
	level?: number;
	/** No tag: a section has a title or a tag, not both. */
	tag?: undefined;
};

/** A section wrapped in an XML-like tag. */
type Tagged = {
	/** The tag's name: "rules" wraps the body in <rules>…</rules>. */
	tag: string;
	/** No title: a section has a title or a tag, not both. */
	title?: undefined;
	/** No level: a tag has none, a sub-section being a tag inside another's body. */
	level?: undefined;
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
 * Declares one prompt section: titled at a heading level, wrapped in a tag, or neither. Its title
 * fills its placeholders from the same values as its body; a tag takes none.
 *
 *   section({ body: "You are a helpful assistant." }).render({})
 *     → "You are a helpful assistant."
 *   section({ level: 2, title: "Repository {n}", body: "Name: {name}", variables })
 *     .render({ n: 1, name: "ledger" })   → "## Repository 1\n\nName: ledger"
 *   section({ tag: "repository", body: "Name: {name}", variables })
 *     .render({ name: "ledger" })         → "<repository>\nName: ledger\n</repository>"
 */
export function section<const V extends Variables | undefined = undefined>(
	definition: SectionDefinition<V>,
): Section<Inputs<V>> {
	const title = readTitle(definition.title);
	const tag = readTag(definition.tag);
	checkTagged({ tag, title, level: definition.level });
	const level = readLevel(definition.level);
	const id = readId(definition.id);
	const heading = buildHeading({ id, title, tag, level });
	const body = dedent(definition.body);
	const variables = mapVariables(definition.variables);
	checkPlaceholders(title === null ? body : `${title}\n${body}`, variables);

	/** The body with its placeholders filled, wrapped in its tag or under its heading, if any. */
	const fill = (values: Inputs<V>): string => {
		const filled = fillPlaceholders(body, variables, values);
		if (tag !== null) return wrapInTag({ tag, body: filled });
		if (title === null) return filled;
		return writeTitled({ title: fillPlaceholders(title, variables, values), level, body: filled });
	};
	const declared: Section<Inputs<V>> = {
		title,
		tag,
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

/**
 * Throws when a tagged section also has a title or a level, which only a heading has; the types
 * refuse both, so this guards callers that skip them.
 *
 *   { tag: "rules", title: "Rules" } → throws: a title or a tag, not both
 *   { tag: "rules", level: 2 }       → throws: a tag takes no level
 */
function checkTagged({
	tag,
	title,
	level,
}: {
	/** The section's tag, read by readTag. */
	tag: string | null;
	/** The section's title, read by readTitle. */
	title: string | null;
	/** The heading level it was given, if any. */
	level: number | undefined;
}): void {
	if (tag === null) return;
	if (title !== null) throw new Error(`Prompt section ${tag} takes a title or a tag, not both`);
	if (level !== undefined) throw new Error(`Prompt section ${tag} has a tag, so it takes no level`);
}

/** The section's id, or null for one nothing refers to; one not in kebab-case throws. */
function readId(id: string | undefined): string | null {
	if (id === undefined) return null;
	if (!SECTION_ID.test(id)) throw new Error(`Prompt section id ${id} is not kebab-case`);
	return id;
}

/**
 * How a reference to a section with an id reads: its heading, or its tag's opening; null for a
 * section with no id. An id needs a tag, or a title without placeholders, so a reference reads the
 * same every time.
 *
 *   { id: "commits", title: "Their commits", level: 2 } → "## Their commits"
 *   { id: "commits", tag: "commits" }                   → "<commits>"
 *   { id: null, … }                                     → null
 */
function buildHeading({
	id,
	title,
	tag,
	level,
}: {
	/** The section's id, read by readId. */
	id: string | null;
	/** The section's title, read by readTitle. */
	title: string | null;
	/** The section's tag, read by readTag. */
	tag: string | null;
	/** The heading's level, read by readLevel. */
	level: number;
}): string | null {
	if (id === null) return null;
	if (tag !== null) return openTag(tag);
	if (title === null) throw new Error(`Prompt section ${id} has an id but no title or tag`);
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
