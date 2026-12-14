import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { EngravedWall } from "@/components/engraved-wall";

const sentences = [
  { id: "a", text: "Call your mother.", publicNumber: 4, reactionCount: 67, href: "/message/4", gilded: true },
  { id: "b", text: "We were here, and it was enough.", publicNumber: 9, reactionCount: 12, href: "/message/9" },
];

describe("EngravedWall", () => {
  it("engraves each sentence in a stone that links to it, with its number and 🔥", () => {
    const { container } = render(<EngravedWall label="Sentences on today's Wall" sentences={sentences} />);
    const wall = screen.getByRole("region", { name: "Sentences on today's Wall" });
    const wide = wall.querySelector("svg.is-wide")!;
    const links = within(wide as unknown as HTMLElement).getAllByRole("link");
    expect(links.map((a) => a.getAttribute("href"))).toEqual(["/message/4", "/message/9"]);
    expect(wide.textContent).toContain("Call your mother.");
    expect(wide.textContent).toContain("#000004 · 67 🔥");
    expect(container.querySelectorAll("svg.is-wide .engraved-cell.is-gilded")).toHaveLength(1);
  });

  it("draws a wide and a narrow wall, and hides blank stones from assistive tech", () => {
    const { container } = render(<EngravedWall label="Wall" sentences={sentences} minCourses={3} />);
    expect(container.querySelectorAll("svg.engraved-wall-svg")).toHaveLength(2);
    const blanks = container.querySelectorAll(".engraved-block.is-blank");
    expect(blanks.length).toBeGreaterThan(0);
    for (const blank of blanks) expect(blank.getAttribute("aria-hidden")).toBe("true");
  });

  it("gives each drawing its own filter ids, so two walls on a page never collide", () => {
    const { container } = render(
      <>
        <EngravedWall label="One" idPrefix="one" sentences={sentences} />
        <EngravedWall label="Two" idPrefix="two" sentences={sentences} />
      </>,
    );
    const ids = [...container.querySelectorAll("filter, linearGradient")].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("lights the letters of a stone when it is reached (a glow on the text, not on the stone)", () => {
    const { container } = render(<EngravedWall label="Wall" idPrefix="lit" sentences={sentences} />);
    const wideSvg = container.querySelector("svg.is-wide")!;
    const [first] = wideSvg.querySelectorAll("a.engraved-block");
    expect(first).not.toHaveClass("is-lit");
    fireEvent.focus(first!);
    expect(first).toHaveClass("is-lit");
    expect(wideSvg.querySelector(".stone-glow")).toBeNull();
    fireEvent.blur(first!);
    expect(first).not.toHaveClass("is-lit");
  });

  it("cuts every stone from the theme's stone face, by sun and by moon", () => {
    const { container } = render(<EngravedWall label="Wall" sentences={sentences} />);
    const hrefs = [...container.querySelectorAll("svg.is-wide pattern image")].map((i) => i.getAttribute("href"));
    expect(hrefs).toContain("/stone-face-sun.webp");
    expect(hrefs).toContain("/stone-face-moon.webp");
  });
});

describe("thumbs-down weathering", () => {
  it("adds cracks as thumbs-downs grow, but never more than the cap", async () => {
    const { crackPaths, MAX_DOWN_CRACKS } = await import("@/components/engraved-wall");
    const block = (downCount: number) => ({
      key: "stone-x",
      x: 0,
      y: 0,
      width: 400,
      height: 160,
      points: [] as [number, number][],
      text: { x: 20, y: 20, width: 360, height: 120 },
      sentence: { id: "x", text: "A sentence.", publicNumber: 1, reactionCount: 0, downCount },
      tone: 0.5,
      fame: null,
    });
    const strokes = (n: number) => crackPaths(block(n)).filter((c) => c.kind === "gap").length;
    expect(strokes(0)).toBeLessThan(strokes(8));
    expect(strokes(8)).toBeLessThanOrEqual(strokes(1000));
    expect(strokes(1000)).toBe(strokes(100000));
    expect(MAX_DOWN_CRACKS).toBe(4);
  });
});
