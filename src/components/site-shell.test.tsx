import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { SiteShell } from "@/components/site-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/wall",
  useRouter: () => ({ push: () => undefined }),
}));

describe("SiteShell browsing", () => {
  it("does not create an anonymous session while the visitor only reads", () => {
    const fetchMock = vi.fn(() => new Promise(() => undefined));
    vi.stubGlobal("fetch", fetchMock);
    render(
      <SiteShell>
        <p>The wall</p>
      </SiteShell>,
    );
    // the nav clock may read /api/event; nothing may create a session or write
    for (const [url, init] of fetchMock.mock.calls as unknown as [string, RequestInit | undefined][]) {
      expect(String(url)).not.toContain("/api/session");
      expect((init?.method ?? "GET").toUpperCase()).toBe("GET");
    }
  });

  it("points readers to how the monument works", () => {
    const { getByRole } = render(
      <SiteShell>
        <p>The wall</p>
      </SiteShell>,
    );
    expect(getByRole("link", { name: /how it works/i })).toHaveAttribute("href", "/how-it-works");
  });
});
