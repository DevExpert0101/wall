import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MonumentIndex } from "@/components/monument-index";
import { ARCHIVAL_REMOVAL_TEXT } from "@/lib/constants";
import { monumentCanvasFromEnv } from "@/lib/monument/canvas";
import { sampleMonumentEntry } from "@/lib/monument/sample";

const canvas = monumentCanvasFromEnv();

function wide(container: HTMLElement) {
  return container.querySelector("svg.is-wide")!;
}

describe("The Monument: an engraved wall of Victors", () => {
  it("waits for its first stone until a Wall is sealed", () => {
    const { container } = render(
      <MonumentIndex catalog={{ entries: [], sealedCount: 0, capacity: null, canvas }} />,
    );
    expect(screen.getByRole("heading", { level: 1, name: /the monument/i })).toBeInTheDocument();
    expect(screen.getByText(/the first stone is waiting/i)).toBeInTheDocument();
    expect(wide(container).querySelectorAll(".engraved-cell")).toHaveLength(0);
    expect(wide(container).querySelectorAll(".engraved-block.is-blank").length).toBeGreaterThan(0);
    expect(screen.queryByText(/available|future winner|placeholder|you cannot buy/i)).not.toBeInTheDocument();
  });

  it("engraves the winning sentence, signature, Wall and final votes on each Victor stone", () => {
    const second = sampleMonumentEntry({
      id: "m2",
      monumentNumber: 2,
      editionNumber: 2,
      originalPublicNumber: 8,
      finalReactionCount: 31,
      text: "Call your mother.",
      authorName: "River",
    });
    const first = sampleMonumentEntry({
      id: "m1",
      monumentNumber: 1,
      editionNumber: 1,
      originalPublicNumber: 12,
      finalReactionCount: 44,
      text: "Maybe kindness was the entire point.",
    });
    const { container } = render(
      <MonumentIndex catalog={{ entries: [second, first], sealedCount: 2, capacity: null, canvas }} />,
    );
    const stones = wide(container).querySelectorAll(".engraved-block.is-openable");
    expect(stones).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Maybe kindness was the entire point/ })).toHaveTextContent(/Wall №001 · 44 🔥.*Anonymous/);
    expect(screen.getByRole("button", { name: /Call your mother.*by River/ })).toHaveTextContent(/Wall №002 · 31 🔥.*River/);
  });

  it("features the newest Victor at the center", () => {
    const { container } = render(
      <MonumentIndex
        catalog={{
          entries: [
            sampleMonumentEntry({ id: "m1", monumentNumber: 1, text: "Older." }),
            sampleMonumentEntry({ id: "m2", monumentNumber: 2, text: "Newest." }),
          ],
          sealedCount: 2,
          capacity: null,
          canvas,
        }}
      />,
    );
    const gilded = wide(container).querySelectorAll(".engraved-cell.is-gilded");
    expect(gilded).toHaveLength(1);
    expect(gilded[0]).toHaveTextContent("Newest.");
    expect(gilded[0]).toHaveClass("is-crowned");
  });

  it("shows winners from different events on the same continuous wall", () => {
    const entries = [
      sampleMonumentEntry({ id: "m1", monumentNumber: 1, editionNumber: 1, themeSlug: "christmas", text: "Leave a light on." }),
      sampleMonumentEntry({ id: "m2", monumentNumber: 2, editionNumber: 2, themeSlug: "new-year", text: "Begin again." }),
      sampleMonumentEntry({ id: "m3", monumentNumber: 3, editionNumber: 3, themeSlug: "christmas", text: "Give a little more." }),
    ];
    const { container } = render(<MonumentIndex catalog={{ entries, sealedCount: 3, capacity: null, canvas }} />);

    expect(container.querySelectorAll("svg.is-wide")).toHaveLength(1);
    expect(screen.getByRole("button", { name: /Leave a light on/ })).toHaveTextContent("Christmas · Wall №001");
    expect(screen.getByRole("button", { name: /Give a little more/ })).toHaveTextContent("Christmas · Wall №003");
    expect(screen.getByRole("button", { name: /Begin again/ })).toHaveTextContent("New Year's Day · Wall №002");
  });

  it("keeps a removed Victor's stone, with the archival sentence and no gold", () => {
    const { container } = render(
      <MonumentIndex
        catalog={{
          entries: [
            sampleMonumentEntry({ isRemoved: true, authorName: "Removed signature", text: ARCHIVAL_REMOVAL_TEXT, sentenceSnapshot: ARCHIVAL_REMOVAL_TEXT }),
          ],
          sealedCount: 1,
          capacity: null,
          canvas,
        }}
      />,
    );
    expect(wide(container)).toHaveTextContent(ARCHIVAL_REMOVAL_TEXT);
    expect(wide(container)).not.toHaveTextContent("Removed signature");
    expect(wide(container).querySelectorAll(".engraved-cell.is-gilded")).toHaveLength(0);
  });

  it("grows past one screen without refusing Victor 26 (ISSUE-002)", () => {
    const entries = Array.from({ length: 26 }, (_, i) =>
      sampleMonumentEntry({ id: `m${i + 1}`, monumentNumber: i + 1, text: `Victor number ${i + 1}.` }),
    );
    const { container } = render(
      <MonumentIndex catalog={{ entries, sealedCount: 26, capacity: null, canvas }} />,
    );
    expect(wide(container).querySelectorAll(".engraved-cell")).toHaveLength(26);
    expect(wide(container)).toHaveTextContent("Victor number 26.");
  });
});
