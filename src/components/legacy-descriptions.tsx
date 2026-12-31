import { npubEncode } from "applesauce-core/helpers";

import type { ServerAnnouncement } from "@/casts/server";

/** Preview attributed kind 36363 text without requesting profiles for every card. */
export function LegacyDescriptions({ announcements }: { announcements: ServerAnnouncement[] }) {
  const descriptions = announcements.filter((item) => item.description.trim());
  if (!descriptions.length) return null;

  const previews = descriptions.slice(0, 2);
  return (
    <div className="space-y-2">
      {previews.map(({ id, event, description }) => {
        const npub = npubEncode(event.pubkey);
        return (
          <figure key={id}>
            <figcaption className="text-xs text-muted-foreground">
              Legacy description by <span title={npub}>{npub.slice(0, 12)}…</span>
            </figcaption>
            <blockquote dir="auto" className="line-clamp-2 wrap-anywhere text-sm">
              {description.trim()}
            </blockquote>
          </figure>
        );
      })}
      {descriptions.length > previews.length && (
        <p className="text-xs text-muted-foreground">+{descriptions.length - previews.length} more in server details</p>
      )}
    </div>
  );
}
