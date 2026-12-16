import { describe, expect, it } from "vitest";
import { createCli } from "./index.js";

describe("@consentdiff/cli", () => {
  it("registers all expected top-level and nested commands", () => {
    const cli = createCli();
    const names = cli.commands.map((c) => c.name());
    expect(names).toContain("init");
    expect(names).toContain("validate");
    expect(names).toContain("capture");
    expect(names).toContain("baseline");
    expect(names).toContain("diff");
    expect(names).toContain("scan");
    expect(names).toContain("report");
    expect(names).toContain("rules");
  });
});
