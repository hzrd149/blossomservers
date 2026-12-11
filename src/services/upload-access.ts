import type { ISigner } from "applesauce-signers";
import { reportServerUrl } from "../helpers/report";

export type AccessStep = "discovery" | "signature" | "check";
export type AccessResult = {
  kind: "allowed" | "payment" | "denied" | "unknown";
  title: string;
  status?: number;
  reason?: string;
};

const outcomes: Record<number, AccessResult> = {
  200: { kind: "allowed", title: "Test upload allowed" },
  400: { kind: "unknown", title: "Check request rejected" },
  401: { kind: "denied", title: "Authorization rejected" },
  402: { kind: "payment", title: "Payment required" },
  403: { kind: "denied", title: "Upload blocked by server policy" },
  404: { kind: "unknown", title: "Upload check unavailable" },
  405: { kind: "unknown", title: "Upload checks unsupported" },
  411: { kind: "unknown", title: "Test file length rejected" },
  413: { kind: "denied", title: "Test file too large" },
  415: { kind: "denied", title: "Test file type blocked" },
  429: { kind: "unknown", title: "Server limit reached" },
  503: { kind: "unknown", title: "Server temporarily unavailable" },
};

export async function checkUploadAccess(
  input: string,
  signer: Pick<ISigner, "signEvent">,
  signal: AbortSignal,
  progress: (step: AccessStep) => void,
): Promise<AccessResult> {
  const server = reportServerUrl(input);
  if (!server) throw new Error("This check requires a public HTTPS server.");
  const endpoint = new URL("/upload", server);
  async function request(method: "OPTIONS" | "HEAD", headers?: HeadersInit) {
    return fetch(endpoint, {
      method,
      headers,
      signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
  }

  progress("discovery");
  // Older servers may implement HEAD without exposing discovery headers to browsers.
  const discovery = await request("OPTIONS").catch(() => undefined);
  signal.throwIfAborted();
  if (discovery?.ok) {
    for (const header of ["Allow", "Access-Control-Allow-Methods"]) {
      const methods = discovery.headers
        .get(header)
        ?.toUpperCase()
        .split(/\s*,\s*/);
      if (methods && !methods.includes("HEAD") && !methods.includes("*"))
        return { kind: "unknown", title: "Upload checks not advertised" };
    }
  }

  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  signal.throwIfAborted();
  progress("signature");
  const now = Math.floor(Date.now() / 1000);
  const signed = await signer.signEvent({
    kind: 24242,
    created_at: now,
    content: `Check upload access on ${endpoint.hostname}`,
    tags: [
      ["t", "upload"],
      ["server", endpoint.hostname],
      ["x", hash],
      ["expiration", String(now + 300)],
    ],
  });
  signal.throwIfAborted();
  progress("check");
  const encoded = btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(signed))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const response = await request("HEAD", {
    Authorization: `Nostr ${encoded}`,
    "X-SHA-256": hash,
    "X-Content-Type": "application/octet-stream",
    "X-Content-Length": String(bytes.length),
  });
  return {
    ...(outcomes[response.status] ?? { kind: "unknown", title: "Access unconfirmed" }),
    status: response.status,
    reason: response.headers.get("X-Reason")?.trim(),
  };
}
