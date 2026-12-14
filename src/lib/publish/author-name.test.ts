import { describe, expect, it } from "vitest";
import { AUTHOR_NAME_MAX, normalizeAuthorName, validateAuthorName } from "@/lib/publish/author-name";
import { AppError } from "@/lib/errors";

describe("signing a sentence", () => {
  it("is optional: blank or missing means anonymous", () => {
    expect(validateAuthorName(undefined)).toBeNull();
    expect(validateAuthorName(null)).toBeNull();
    expect(validateAuthorName("   ")).toBeNull();
  });

  it("keeps a real name, tidied", () => {
    expect(validateAuthorName("  Ada   Lovelace ")).toBe("Ada Lovelace");
    expect(validateAuthorName("Zoë Ångström")).toBe("Zoë Ångström");
    expect(validateAuthorName("María-José O'Neil")).toBe("María-José O'Neil");
    expect(normalizeAuthorName("Ada\tLovelace")).toBe("Ada Lovelace");
  });

  it(`refuses a name longer than ${AUTHOR_NAME_MAX} characters`, () => {
    const longest = "Augusta Ada King-Noel, Countess Lovelace";
    expect(Array.from(longest)).toHaveLength(AUTHOR_NAME_MAX);
    expect(validateAuthorName(longest)).toBe(longest);
    expect(() => validateAuthorName(`${longest}s`)).toThrow(AppError);
  });

  it("refuses links, emails, handles and phone numbers: a name is not an advert or a way to reach someone", () => {
    for (const bad of ["visit example.com", "https://x.co", "me@example.com", "@someone", "call 555 123 4567"]) {
      expect(() => validateAuthorName(bad), bad).toThrow(AppError);
    }
  });
});
