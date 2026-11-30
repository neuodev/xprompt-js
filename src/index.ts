/**
 * xprompt-js: declarative, typed prompts, declared as chains. A `section` is text under a Markdown
 * heading, in an XML-like tag, or bare, with a renderer per placeholder; `prompt` composes sections,
 * requiring all their values; `render` starts each placeholder's renderer. Every declaration is
 * checked when made.
 *
 *   const rules = section("Rules")
 *     .body("Ask {count} questions, as @coding says.", { count: render.number() });
 *   const coding = section("Coding").id("coding").body("Brief each question.");
 *   prompt().add(rules).add(coding).render({ count: 3 })
 *     → "# Rules\n\nAsk 3 questions, as # Coding says.\n\n# Coding\n\nBrief each question."
 */
export { dedent } from "@/dedent";
export type { RendererByName } from "@/placeholder";
export { type Prompt, prompt } from "@/prompt";
export { type ReferenceById, SECTION_ID } from "@/reference";
export { type ListRenderer, type Renderer, render } from "@/render";
export { type Section, type SectionDraft, section, type ValuesOf } from "@/section";
