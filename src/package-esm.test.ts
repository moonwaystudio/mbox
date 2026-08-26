import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const packageSources = [
  "./index.ts",
  "./media-library.tsx",
  "./media-library-dialog.tsx",
  "./media-library-trigger.tsx",
];

describe("mbox ESM package", () => {
  it("uses explicit JavaScript extensions for relative runtime imports", () => {
    const invalidSpecifiers = packageSources.flatMap((sourcePath) => {
      const source = readFileSync(new URL(sourcePath, import.meta.url), "utf8");
      return Array.from(source.matchAll(/\bfrom\s+["'](\.[^"']+)["']/g), (match) => match[1])
        .filter((specifier) => !specifier.endsWith(".js"));
    });

    expect(invalidSpecifiers).toEqual([]);
  });
});
