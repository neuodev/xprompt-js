import { describe, expect, it } from "vitest";

import { dedent } from "@/dedent";

describe("dedent", () => {
	it("removes outer blank lines and the indentation every line shares", () => {
		expect(dedent("\n    alpha\n      beta\n    gamma\n")).toBe("alpha\n  beta\ngamma");
	});

	it("reads CRLF as LF and keeps blank lines inside", () => {
		expect(dedent("\r\n  alpha\r\n\r\n  beta\r\n")).toBe("alpha\n\nbeta");
	});

	it("strips tabs as one column each", () => {
		expect(dedent("\n\t\talpha\n\t\t\tbeta\n\t")).toBe("alpha\n\tbeta");
	});

	it("leaves text without common indentation as it is", () => {
		expect(dedent("alpha\n  beta")).toBe("alpha\n  beta");
	});

	it("gives nothing for a blank source", () => {
		expect(dedent("\n   \n")).toBe("");
		expect(dedent("")).toBe("");
	});
});
