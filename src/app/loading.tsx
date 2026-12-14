/** While a page loads: the wall's own empty stones, light sweeping across them. */
export default function Loading() {
  const spans = ["span-6", "span-2", "span-2", "span-2", "span-3", "span-3", "span-4", "span-2"];
  return (
    <main className="stone-page" aria-busy="true" aria-live="polite">
      <p className="sr-only">The wall is being laid…</p>
      <div className="stone-course" aria-hidden="true">
        {spans.map((span, i) => (
          <div key={i} className={`stone-block is-loading ${span}`} style={i === 0 ? { minHeight: "16rem" } : undefined} />
        ))}
      </div>
    </main>
  );
}
