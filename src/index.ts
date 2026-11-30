/**
 * xprompt-js: declarative, typed prompts. A `section` is text under a Markdown heading or in an
 * XML-like tag (`tag: "rules"` → <rules>…</rules>), with a renderer per placeholder; `prompt` composes sections, requiring all their values; `variant` and `section.when`
 * pick what renders; `render` holds the built-in renderers. Every declaration is checked when made.
 *
 *   const rules = section({
 *     title: "Rules",
 *     body: "Ask {count} questions, as @coding says.",
 *     variables: { count: render.number() },
 *   });
 *   const coding = section({ id: "coding", title: "Coding", body: "Brief each question." });
 *   prompt(rules, coding).render({ count: 3 })
 *     → "# Rules\n\nAsk 3 questions, as # Coding says.\n\n# Coding\n\nBrief each question."
 */
export { dedent } from "@/dedent";
export { type Prompt, prompt, type UnionToIntersection } from "@/prompt";
export { type Headings, SECTION_ID } from "@/reference";
export { type ListRenderer, type Renderer, render } from "@/render";
export { type Inputs, type PromptTemplate, type Section, section, type Variables } from "@/section";
export { variant } from "@/variant";
