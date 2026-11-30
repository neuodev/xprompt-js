/**
 * References: a section's text names another section of its prompt by that section's id, "as
 * @coding says", and reads as that section's heading or tag, "as # Coding says". So a heading
 * renamed is renamed everywhere it is mentioned, and a mention of a section the prompt lacks throws.
 */

/** How a reference to each section of a prompt reads, by the section's id: "coding" → "# Coding". */
export type ReferenceById = ReadonlyMap<string, string>;

/** A section's id, as its text and others refer to it: lower kebab-case, "their-commits". */
export const SECTION_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/u;

/**
 * An @id in a section's text. Never right after a letter, digit or dot, so an address's
 * "team@example.com" is no reference. The id's pattern is SECTION_ID's without its anchors:
 * "^[a-z]…$" → "[a-z]…".
 */
const REFERENCE = new RegExp(`(?<![\\w.])@(${SECTION_ID.source.slice(1, -1)})`, "gu");

/**
 * The ids a text refers to, in order, repetitions included:
 *   "as @coding says, then @review" → ["coding", "review"]
 *   "write to team@example.com"     → []
 */
export function listReferences(text: string): string[] {
	return Array.from(text.matchAll(REFERENCE), ([, id]) => id);
}

/**
 * The text with each @id read as its section's heading or tag; an id no section has throws.
 *
 *   "as @coding says",           { coding: "# Coding" } → "as # Coding says"
 *   "follow @rules",             { rules: "<rules>" }   → "follow <rules>"
 *   "write to team@example.com", { … }                  → unchanged: no reference
 *   "as @review says",           { coding: "# Coding" } → throws: no section has the id review
 */
export function resolveReferences(text: string, referenceById: ReferenceById): string {
	return text.replace(REFERENCE, (_, id: string) => {
		const reference = referenceById.get(id);
		if (reference === undefined)
			throw new Error(`Prompt refers to @${id}, the id of none of its sections`);
		return reference;
	});
}
