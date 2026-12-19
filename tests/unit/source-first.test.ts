import { describe, expect, it } from "vitest";

import { studioIntent } from "@/lib/ai/intent";
import { explicitSourceAnchor, sourceIdentity, submittedLinks, type SubmittedSource } from "@/lib/ai/source-first";
import { verifyClaim } from "@/lib/ai/newsroom";
import { isPublicImageAddress } from "@/lib/media/public-image";

const x = "https://x.com/EstherPassaris/status/2134159103110914327";
const fb = "https://www.facebook.com/100044601451890/posts/1745823856914313/";
const original = "https://www.facebook.com/share/1CGnt7HLtz/";
const evidence = "The statement discusses attempts to seek an amicable resolution with the Nairobi County government.";
const supplied: SubmittedSource[] = [
  { url: x, originalUrl: x + "?s=19", platform: "x", retrieval: "public-embed", title: "Statement", description: null, markdown: evidence, publishedAt: null },
  { url: fb, originalUrl: original, platform: "facebook", retrieval: "public-metadata", title: "Cross-post", description: null, markdown: evidence, publishedAt: null },
];

describe("source-first evidence and intent", () => {
  it("preserves submitted links and recognises aliases for the same post", () => {
    expect(submittedLinks("Draft this " + x + "?s=19 and " + original)).toEqual([x + "?s=19", original]);
    expect(sourceIdentity(x + "?s=19")).toBe(sourceIdentity(x.replace("x.com", "twitter.com")));
    expect(sourceIdentity(fb + "?rdid=test")).toBe("facebook:1745823856914313");
  });

  it("accepts corresponding reporting with a direct post reference and excludes unrelated search hits", () => {
    const hit = { url: "https://example.org/report", title: "News report", description: null, publishedAt: null };
    expect(explicitSourceAnchor({ ...hit, markdown: evidence + " The statement originally appeared at " + x }, supplied)).toBe(true);
    expect(explicitSourceAnchor({ ...hit, markdown: "An unrelated profile of the same official covers past parliamentary activities and previous public events." }, supplied)).toBe(false);
    expect(explicitSourceAnchor({ ...supplied[0]!, markdown: null }, supplied)).toBe(false);
  });

  it("treats social copies as one attributed statement and refuses metadata-only support", () => {
    const available = new Map([[x, x], [fb.slice(0, -1), fb]]);
    expect(verifyClaim("She made the statement", "corroborated", [x, fb], available).status).toBe("attributed-statement");
    expect(verifyClaim("Unsupported fact", "primary-source-confirmed", [original], available).status).toBe("insufficient-evidence");
  });

  it("distinguishes research, drafting, scheduling and explicit authorization", () => {
    expect(studioIntent("Research this link", "auto")).toBe("research");
    expect(studioIntent("Create a draft from these two posts", "auto")).toBe("draft");
    expect(studioIntent("Find other coverage and publish", "auto")).toBe("publish");
    expect(studioIntent("Do not publish this story", "publish")).toBe("draft");
    expect(studioIntent("Schedule this story", "auto")).toBe("schedule");
  });

  it("allows public-only image connections", () => {
    expect(isPublicImageAddress("8.8.8.8")).toBe(true);
    for (const value of ["::1", "127.0.0.1", "10.2.3.4", "169.254.169.254", "100.64.0.1", "172.16.0.1", "192.168.1.1"]) {
      expect(isPublicImageAddress(value)).toBe(false);
    }
  });
});
