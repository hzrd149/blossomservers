import { afterEach, expect, it, vi } from "vitest";
import { checkUploadAccess } from "../src/services/upload-access";

const url = "https://cdn.example.com/";
afterEach(() => vi.unstubAllGlobals());

it("only sends metadata and scopes authorization to the test hash and server", async () => {
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null))
    .mockResolvedValueOnce(new Response(null, { status: 402, headers: { "X-Reason": "Credits required" } }));
  vi.stubGlobal("fetch", request);
  const signEvent = vi.fn().mockImplementation(async (event) => ({ ...event, sig: "test" }));
  const result = await checkUploadAccess(url, { signEvent }, new AbortController().signal, vi.fn());
  expect(result).toMatchObject({ kind: "payment", status: 402, reason: "Credits required" });
  expect(request.mock.calls.map(([target, init]) => [String(target), init.method, init.body])).toEqual([
    [`${url}upload`, "OPTIONS", undefined],
    [`${url}upload`, "HEAD", undefined],
  ]);
  const headers = request.mock.calls[1][1].headers;
  expect(headers["X-SHA-256"]).toMatch(/^[a-f0-9]{64}$/);
  expect(headers["X-Content-Length"]).toBe("32");
  const token = JSON.parse(Buffer.from(headers.Authorization.split(" ")[1], "base64url").toString());
  expect(token.kind).toBe(24242);
  expect(token.tags).toEqual(
    expect.arrayContaining([
      ["t", "upload"],
      ["x", headers["X-SHA-256"]],
      ["server", "cdn.example.com"],
      ["expiration", String(token.created_at + 300)],
    ]),
  );
});

it("does not ask for a signature when HEAD is explicitly unsupported", async () => {
  const request = vi.fn().mockResolvedValue(new Response(null, { headers: { Allow: "PUT" } }));
  vi.stubGlobal("fetch", request);
  const signEvent = vi.fn();
  expect(await checkUploadAccess(url, { signEvent }, new AbortController().signal, vi.fn())).toMatchObject({
    kind: "unknown",
    title: "Upload checks not advertised",
  });
  expect(signEvent).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});
