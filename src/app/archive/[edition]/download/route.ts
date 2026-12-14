import { archiveBodyOf, serializeCanonicalArchive } from "@/lib/archive/canonical";
import { redactAfterSeal } from "@/lib/archive/frozen";
import { loadPublicArchive, loadSealedEdition } from "@/lib/data/editions";
import { jsonError } from "@/lib/http";
import { parseEdition } from "@/lib/utils";

export const revalidate = 3600;

type Props = { params: Promise<{ edition: string }> };

export async function GET(_request: Request, { params }: Props) {
  try {
    const editionNumber = parseEdition((await params).edition);
    if (!editionNumber) {
      return new Response("This Wall was not found.", { status: 404 });
    }
    const event = await loadSealedEdition(editionNumber);
    const { sealed, frozenText, redactedAfterSeal } = await loadPublicArchive(event);
    const pad = String(editionNumber).padStart(3, "0");
    const headers: Record<string, string> = {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="the-wall-${pad}.json"`,
      "Cache-Control": "public, max-age=3600",
      "X-Archive-Hash": sealed.archiveHash,
    };
    // ISSUE-012: serve the sealed bytes unless a sentence was removed after the seal.
    // Removed text is never republished, so that copy says what it withholds.
    if (redactedAfterSeal.length > 0) {
      headers["X-Archive-Redacted-After-Seal"] = redactedAfterSeal.join(",");
      const redacted = redactAfterSeal(archiveBodyOf(sealed), redactedAfterSeal);
      return new Response(serializeCanonicalArchive(redacted), { headers });
    }
    const body = frozenText ?? serializeCanonicalArchive(archiveBodyOf(sealed));
    return new Response(body, { headers });
  } catch (error) {
    return jsonError(error);
  }
}
