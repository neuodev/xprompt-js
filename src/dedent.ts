/**
 * Prompts written indented inside code: `dedent` strips the indentation the code gave a prompt's
 * source, so it reads as written. `section` applies it to every body.
 */

/** A line's leading whitespace, spaces and tabs: "\t\tName" → "\t\t". */
const INDENT = /^[\t ]*/u;

/** The line break that opens a template literal written on its own lines. */
const OPENING_BREAK = /^\n/u;

/** The last line break and the indentation after it, which close a template literal. */
const CLOSING_BREAK = /\n[\t ]*$/u;

/**
 * Removes the outer blank lines and the indentation common to every non-blank line of a prompt's
 * source, so prompts can be written indented inside code. Deterministic, and applied to the source
 * only, never to interpolated values. Blank lines inside are kept.
 *
 *   "\n    alpha\n      beta\n    gamma\n" → "alpha\n  beta\ngamma"   (4 columns in common)
 *   "\r\n  alpha\r\n\r\n  beta\r\n"        → "alpha\n\nbeta"          (CRLF read as LF)
 *   "\n   \n"                              → ""                       (blank throughout)
 */
export function dedent(source: string): string {
	const lines = splitLines(source);
	const filled = lines.filter((line) => line.trim().length > 0);
	if (filled.length === 0) return "";

	/** The narrowest indentation among the lines with text: indents of 4, 6 and 4 → 4. */
	const common = Math.min(...filled.map((line) => measureIndent(line)));
	return lines.map((line) => line.slice(common)).join("\n");
}

/**
 * The source's lines, CRLF read as LF, without the line break that opens it or the whitespace-only
 * line that closes it: "\n  a\n  b\n  " → ["  a", "  b"].
 */
function splitLines(source: string): string[] {
	return source
		.replaceAll("\r\n", "\n")
		.replace(OPENING_BREAK, "")
		.replace(CLOSING_BREAK, "")
		.split("\n");
}

/** The columns of a line's leading whitespace, a tab counting as one: "\t\tName" → 6 − 4 = 2. */
function measureIndent(line: string): number {
	return line.length - line.replace(INDENT, "").length;
}
