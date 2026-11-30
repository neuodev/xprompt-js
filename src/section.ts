/**
 * Sections: static text under a Markdown heading, in an XML-like tag, or bare, with a renderer for
 * each placeholder. A section is declared as a chain: what frames it, then its body. A declaration
 * fails at once: a placeholder without a renderer, a renderer without a placeholder, an invalid
 * title, tag, level or id.
 *
 *   section("Rules").body("Ask {count} questions.", { count: render.number() })
 *     .render({ count: 3 })                            → "# Rules\n\nAsk 3 questions."
 *   section.tag("rules").body("Be brief.").render({})  → "<rules>\nBe brief.\n</rules>"
 *   section().body("You are Ada.").render({})          → "You are Ada."
 */
import { dedent } from "@/dedent";
import {
	checkPlaceholders,
	fillPlaceholders,
	listPlaceholders,
	type PlaceholdersOf,
	type RendererByName,
	type RenderersFor,
} from "@/placeholder";
import { listReferences, type ReferenceById, resolveReferences, SECTION_ID } from "@/reference";
import type { Renderer } from "@/render";
import { checkTag, openTag, wrapInTag } from "@/tag";

/** A renderer per placeholder, as `body` is given them: { count: render.number() }. */
export type Renderers = Record<string, Renderer<unknown>>;

/** The values renderers take, by placeholder: { count: render.number() } → { count: number }. */
export type ValuesOf<Given extends Renderers> = {
	[Name in keyof Given]: Given[Name] extends Renderer<infer Value> ? Value : never;
};

/** A section under a Markdown heading: "## Rules" is { title: "Rules", level: 2 }. */
type HeadingFrame = { kind: "heading"; title: string; level: number };

/** A section wrapped in an XML-like tag: <rules>…</rules> is { tag: "rules" }. */
type TagFrame = { kind: "tag"; tag: string };

/** Untitled text, such as a prompt's opening "You are…". */
type BareFrame = { kind: "bare" };

/** What sets a section's text apart, by its kind. */
type FrameByKind = { heading: HeadingFrame; tag: TagFrame; bare: BareFrame };

/** A kind of frame: "heading", "tag" or "bare". */
type FrameKind = keyof FrameByKind;

/** What frames the text, of any kind. */
type Frame = FrameByKind[FrameKind];

/** What a draft holds until its body is given. */
type DraftState<Kind extends FrameKind> = {
	/** What frames the text. */
	frame: FrameByKind[Kind];
	/** The id others refer to it by, as @id; null for a section nothing refers to. */
	id: string | null;
};

/** What a section is made of, as its draft and body declared it. */
type Declaration = {
	/** What frames the text. */
	frame: Frame;
	/** The id others refer to it by; null for a section nothing refers to. */
	id: string | null;
	/** How a reference to it reads: "# Coding", "<rules>"; null for a section without an id. */
	reference: string | null;
	/** The text, dedented, with its placeholders and references as written. */
	body: string;
	/** A renderer per placeholder of the title and body. */
	rendererByName: RendererByName;
};

/**
 * The renderers `body` takes after its text, one per placeholder and none besides, which the types
 * check; left out for a text without placeholders.
 */
type RenderersArgument<Names extends string, Given> = [Names] extends [never]
	? [renderers?: Given & RenderersFor<Names, Given>]
	: [renderers: Given & RenderersFor<Names, Given>];

/** The heading level a section has unless `level` says otherwise: `#`. */
const TOP_LEVEL = 1;

/** The deepest heading Markdown has: `######`. */
const MAX_LEVEL = 6;

/** A title: one line that neither starts a heading itself nor has outer whitespace. */
const TITLE = /^[^\s#](?:[^\n]*\S)?$/u;

/**
 * A section being declared: what frames it, and its id, until `body` gives its text. `Title` is its
 * title as written, so the types know its placeholders. Drafts come from `section`, never `new`.
 */
export class SectionDraft<Kind extends FrameKind, Title extends string> {
	private constructor(private readonly state: DraftState<Kind>) {}

	/** A draft of a section framed by `frame`, without an id. */
	static from<Kind extends FrameKind, Title extends string>(
		frame: FrameByKind[Kind],
	): SectionDraft<Kind, Title> {
		return new SectionDraft({ frame, id: null });
	}

	/**
	 * The heading's level: 2 for a sub-section's `##`, up to 6; 1, `#`, unless given. One Markdown
	 * has not throws:
	 *   section("Repository").level(2)   → "## Repository"
	 *   section("Repository").level(7)   → throws: not 1 to 6
	 */
	level(this: SectionDraft<"heading", Title>, level: number): SectionDraft<"heading", Title> {
		if (!Number.isInteger(level) || level < TOP_LEVEL || level > MAX_LEVEL)
			throw new Error(`Prompt heading level ${level} is not ${TOP_LEVEL} to ${MAX_LEVEL}`);
		return new SectionDraft({ ...this.state, frame: { ...this.state.frame, level } });
	}

	/**
	 * The id other sections refer to this one by, as @id, reading as its heading or tag, so a title
	 * changed changes every mention: lower kebab-case. A bare section has no heading to refer to.
	 *   section("Their commits").id("commits")   → "@commits" reads "# Their commits"
	 *   section("Coding").id("Coding")           → throws: not kebab-case
	 */
	id<Framed extends "heading" | "tag">(
		this: SectionDraft<Framed, Title>,
		id: string,
	): SectionDraft<Framed, Title> {
		if (!SECTION_ID.test(id)) throw new Error(`Prompt section id ${id} is not kebab-case`);
		return new SectionDraft({ ...this.state, id });
	}

	/**
	 * The section, with its text: dedented, so it can be written indented in code, and a renderer for
	 * each placeholder of its title and text, matched both ways by the types and at once:
	 *   section("Rules").body("Ask {count}.", { count: render.number() })   → Section<{ count: number }>
	 *   section("Rules").body("Ask {count}.")                               → type error, and throws
	 */
	body<const Text extends string, const Given extends Renderers = Record<never, never>>(
		text: Text,
		...renderers: RenderersArgument<PlaceholdersOf<Title | Text>, Given>
	): Section<ValuesOf<Given>> {
		const body = dedent(text);
		const rendererByName = mapRenderers(renderers.at(0));
		checkPlaceholders(joinTitle(this.state.frame, body), rendererByName);
		const reference = buildReference(this.state);
		return Section.from({ ...this.state, reference, body, rendererByName });
	}
}

/**
 * A declared section: its text, filled from typed values. A prompt composes sections; sections come
 * from `section`, never `new`.
 */
export class Section<Values extends object> {
	private constructor(private readonly declaration: Declaration) {}

	/** The section `declaration` declares. */
	static from<Values extends object>(declaration: Declaration): Section<Values> {
		return new Section(declaration);
	}

	/** The id others refer to it by, as @id; null for a section nothing refers to. */
	get id(): string | null {
		return this.declaration.id;
	}

	/** How a reference to it reads: "# Coding", "<rules>"; null for a section without an id. */
	get reference(): string | null {
		return this.declaration.reference;
	}

	/** Its renderers by placeholder, which a prompt checks across its sections. */
	get rendererByName(): RendererByName {
		return this.declaration.rendererByName;
	}

	/** The ids its text refers to: "as @coding says" → ["coding"]. */
	listReferences(): string[] {
		return listReferences(this.declaration.body);
	}

	/**
	 * The section's text for its values. Its references stay as written: a prompt reads them. An
	 * arrow, so it can be handed on: render.list<Repo>().map(repository.render).
	 *   section("Rules").body("Ask {count}.", { count }).render({ count: 3 }) → "# Rules\n\nAsk 3."
	 */
	readonly render = (values: Values): string => this.fill(values, this.declaration.body);

	/**
	 * The section's text within a prompt: each @id read as `referenceById` says.
	 *   "Follow @rules.", { rules: "<rules>" } → "Follow <rules>."
	 */
	renderInPrompt(values: object, referenceById: ReferenceById): string {
		return this.fill(values, resolveReferences(this.declaration.body, referenceById));
	}

	/** The body with its placeholders filled, framed: under its heading, in its tag, or bare. */
	private fill(values: object, body: string): string {
		const text = fillPlaceholders(body, this.declaration.rendererByName, values);
		const frame = this.declaration.frame;
		if (frame.kind === "bare") return text;
		if (frame.kind === "tag") return wrapInTag({ tag: frame.tag, body: text });
		const title = fillPlaceholders(frame.title, this.declaration.rendererByName, values);
		return `${writeHeading({ title, level: frame.level })}\n\n${text}`;
	}
}

/** The text whose placeholders need renderers: a heading's title and the body; the body alone. */
function joinTitle(frame: Frame, body: string): string {
	if (frame.kind !== "heading") return body;
	return `${frame.title}\n${body}`;
}

/**
 * How a reference to a section reads: its heading or its tag's opening; null for a section with no
 * id. An id needs a title without placeholders, so a reference reads the same every time.
 *
 *   { id: "commits", frame: ## Their commits }   → "## Their commits"
 *   { id: "rules", frame: <rules> }              → "<rules>"
 *   { id: null, … }                              → null
 */
function buildReference(state: DraftState<FrameKind>): string | null {
	if (state.id === null) return null;
	const frame = state.frame;
	if (frame.kind === "tag") return openTag(frame.tag);
	if (frame.kind === "bare")
		throw new Error(`Prompt section ${state.id} has an id but no title or tag`);
	if (listPlaceholders(frame.title).length > 0)
		throw new Error(`Prompt section ${state.id} has an id, so its title takes no placeholder`);
	return writeHeading(frame);
}

/** A Markdown heading: { title: "Rules", level: 2 } → "## Rules". */
function writeHeading({ title, level }: { title: string; level: number }): string {
	return `${"#".repeat(level)} ${title}`;
}

/** The renderers by placeholder; a section given none has an empty map. */
function mapRenderers(renderers: Renderers | undefined): RendererByName {
	if (renderers === undefined) return new Map();
	return new Map(Object.entries(renderers));
}

/**
 * Starts declaring a section: under a Markdown heading with this title, which may hold
 * placeholders, or bare without one. `section.tag` starts one in an XML-like tag.
 *
 *   section("Repository {name}")   → "# Repository ledger" for { name: "ledger" }
 *   section()                      → its body alone: the opening "You are…"
 *   section(" Padded")             → throws: a title is one clean line
 */
export function section(): SectionDraft<"bare", "">;
export function section<const Title extends string>(title: Title): SectionDraft<"heading", Title>;
export function section(
	title?: string,
): SectionDraft<"bare", ""> | SectionDraft<"heading", string> {
	if (title === undefined) return SectionDraft.from<"bare", "">({ kind: "bare" });
	if (!TITLE.test(title)) throw new Error(`Prompt title ${title} is invalid`);
	return SectionDraft.from<"heading", string>({ kind: "heading", title, level: TOP_LEVEL });
}

/**
 * Starts declaring a section in an XML-like tag, which takes no level (nest tags by putting sections
 * in another's body) and no placeholders:
 *   section.tag("rules").body("Be brief.")   → "<rules>\nBe brief.\n</rules>"
 *   section.tag("two words")                 → throws: not a tag's name
 */
function startTagged(tag: string): SectionDraft<"tag", ""> {
	checkTag(tag);
	return SectionDraft.from<"tag", "">({ kind: "tag", tag });
}

section.tag = startTagged;
