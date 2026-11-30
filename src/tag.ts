/**
 * Tags: a section can wrap its body in an XML-like tag instead of putting it under a Markdown
 * heading, for prompts written as `<rules>…</rules>` rather than `# Rules`. The two mix freely in
 * one prompt: Markdown instructions around a `<document>` that holds data, say.
 *
 *   section.tag("rules").body("Be brief.").render({})   → "<rules>\nBe brief.\n</rules>"
 */

/**
 * A tag's name, as XML writes one: a letter or underscore, then letters, digits, "_", "-" or ".":
 * "rules", "their-commits", "doc.v2"; never "2nd", "a b" or "<rules>". Namespaces (":") are left out.
 */
const TAG = /^[A-Za-z_][\w.-]*$/u;

/** Throws for a tag's name XML would not take: "rules" is fine; "a b" throws. */
export function checkTag(tag: string): void {
	if (!TAG.test(tag)) throw new Error(`Prompt tag ${tag} is invalid`);
}

/** A tag's opening, as a reference to its section reads: "rules" → "<rules>". */
export function openTag(tag: string): string {
	return `<${tag}>`;
}

/**
 * The body between the tag's opening and closing, each on its own line, the body neither indented
 * nor escaped, as every value renders exactly as given:
 *
 *   { tag: "rules", body: "Be brief.\nBe kind." } → "<rules>\nBe brief.\nBe kind.\n</rules>"
 */
export function wrapInTag({ tag, body }: { tag: string; body: string }): string {
	return `${openTag(tag)}\n${body}\n</${tag}>`;
}
