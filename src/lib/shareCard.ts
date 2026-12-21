// Sharing a board's card image from the browser.
//
// Phones only open the share sheet right after a tap. Fetching the card can take a few seconds the
// first time, so cards are preloaded and kept here: when Share is tapped the image is usually ready
// and the share sheet opens with no wait.

const pending = new Map<string, Promise<Blob>>();
const ready = new Map<string, Blob>();
const KEEP = 8; // cards kept in memory (~400 KB each)

/** Start fetching a card image, or reuse the one already fetched. */
export function preloadCard(url: string): Promise<Blob> {
  let p = pending.get(url);
  if (!p) {
    p = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Card failed: ${res.status}`);
      return res.blob();
    });
    p.then(
      (blob) => {
        ready.set(url, blob);
        if (ready.size > KEEP) {
          const oldest = ready.keys().next().value!;
          ready.delete(oldest);
          pending.delete(oldest);
        }
      },
      () => pending.delete(url),
    );
    pending.set(url, p);
  }
  return p;
}

/**
 * - shared: the share sheet opened and something was shared
 * - dismissed: the share sheet was closed
 * - retry: the card wasn't ready, so the browser refused the share sheet; tapping again will work
 * - downloaded: this browser can't share, so the image was saved instead
 */
export type ShareOutcome = "shared" | "linked" | "dismissed" | "retry" | "downloaded";

export async function shareCard(
  url: string,
  { fileName, title, text }: { fileName: string; title: string; text: string },
): Promise<ShareOutcome> {
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  let blob = ready.get(url);
  const waited = !blob;
  // Only wait here when the card wasn't preloaded; otherwise call share() straight from the tap.
  if (!blob) blob = await preloadCard(url);
  const file = new File([blob], fileName, { type: "image/png" });

  try {
    if (nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title });
      return "shared";
    }
    // Can share, but not files (some browsers): share a link to the app with the score.
    if (nav.share) {
      await nav.share({ title, text, url: location.origin });
      return "linked";
    }
  } catch (e) {
    const name = e instanceof DOMException ? e.name : "";
    if (name === "AbortError") return "dismissed";
    // The tap "expired" while the card loaded. It's cached now, so the next tap shares at once.
    if (name === "NotAllowedError" && waited) return "retry";
  }

  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  return "downloaded";
}
