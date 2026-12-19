const official = "https://health.go.ke/clinic-grants-fixture";
const independent = "https://example.org/clinic-grants-report";
const survey = "https://example.org/childhood-vaccine-survey";
const social = "https://x.com/newsroom/status/100";
const photos = "https://example.org/clinic-event.jpg";

const stories = [
  {
    headline: "Nairobi county announces community clinic funding",
    summary: "The county announced funding for community clinics.",
    categorySlug: "health",
    secondaryCategorySlugs: ["nairobi", "latest-news", "health", "nairobi"],
    claims: [
      { text: "The county announced new funding for community clinics.", status: "corroborated", sourceUrls: [official, independent] },
      { text: "The figure reported in a locked social post is unconfirmed.", status: "corroborated", sourceUrls: [social] },
    ],
    sourceUrls: [official, independent, social],
  },
  {
    headline: "Kenyan researchers publish a childhood vaccine survey",
    summary: "The researchers published their survey.",
    categorySlug: "health",
    secondaryCategorySlugs: [],
    claims: [{ text: "The research institution published a childhood vaccine survey.", status: "primary-source-confirmed", sourceUrls: [survey] }],
    sourceUrls: [survey],
  },
];


const xPost = "https://x.com/EstherPassaris/status/2134159103110914327";
const fbPost = "https://www.facebook.com/100044601451890/posts/1745823856914313/";
const fixtureSource = "The representative said she has sought dialogue with Nairobi County about the family of Elias Rono. This is a controlled source-first regression fixture.";
const sourceStory = {
  headline: "Source fixture: Passaris seeks dialogue for the Rono family",
  summary: "The representative said she sought dialogue with Nairobi County.",
  categorySlug: "nairobi",
  secondaryCategorySlugs: [],
  claims: [{ text: "The representative said she has sought dialogue with Nairobi County.", status: "attributed-statement", sourceUrls: [xPost, fbPost] }],
  sourceUrls: [xPost, fbPost],
};

const previousFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  if (url.hostname === "www.facebook.com" && url.pathname.startsWith("/share/")) {
    return new Response(null, { status: 302, headers: { Location: fbPost } });
  }
  if (url.hostname === "publish.x.com" && url.searchParams.get("url") === xPost) {
    return Response.json({ author_name: "Fixture author", html: '<blockquote><p>' + fixtureSource
      + ' <a href="https://t.co/fixture">pic.twitter.com/fixture</a></p></blockquote>' });
  }
  if (url.hostname === "www.facebook.com" || url.hostname === "publish.x.com" || url.hostname === "graph.facebook.com") {
    return new Response(null, { status: 404 });
  }
  if (url.hostname !== "api.firecrawl.dev" && url.hostname !== "api.groq.com" && url.hostname !== "openrouter.ai") {
    return previousFetch(input, init);
  }

  const headers = new Headers(init?.headers);
  if (!headers.get("authorization")?.includes("studio-e2e-fixture")) throw new Error("Unexpected credentials in provider fixture.");
  const body = JSON.parse(String(init?.body ?? "{}"));
  if (url.hostname === "api.firecrawl.dev") {
    if (url.pathname === "/v2/scrape") {
      if (body.url === "https://platform.twitter.com/embed/Tweet.html?id=2134159103110914327") {
        return Response.json({ data: { imageDetails: [{ url: "https://pbs.twimg.com/media/ronofixture.jpg", alt: "Fixture portrait of Elias Rono" }] } });
      }
      if (body.url === xPost || body.url === fbPost) {
        return Response.json({ data: { markdown: fixtureSource, metadata: { sourceURL: body.url, title: "Controlled public post fixture", author: "Fixture author" } } });
      }

      return Response.json({ data: { markdown: "Log in to continue to the social page. The contents of this post are restricted.", metadata: { sourceURL: body.url } } });
    }
    if (body.sources?.includes("images")) {
      return Response.json({ data: { images: [{ imageUrl: photos, url: official, title: "Clinic announcement photography", imageWidth: 1200, imageHeight: 800 }] } });
    }
    return Response.json({ data: {
      web: [
        { url: official, title: "County health funding statement", markdown: "The county health department announced funding for community clinics at a briefing. Further details will be published in an implementation schedule.", metadata: { ogImage: photos } },
        { url: survey, title: "Research institution survey", markdown: "The institution has published its childhood vaccine survey. The release describes the research questions it set out to answer." },
        { url: social, title: "Unavailable social post", description: "An unverified social media snippet." },
      ],
      news: [{ url: independent, title: "Independent clinic funding report", markdown: "The county announced community clinic funding during its latest briefing, according to reporting from the meeting." }],
    } });
  }

  const system = body.messages?.[0]?.content ?? "";
  const user = body.messages?.[1]?.content ?? "";
  const sourceFirst = user.includes(xPost) && user.includes(fbPost);
  const content = system.includes("Extract concise")
    ? { topics: sourceFirst ? ["Elias Rono statement"] : ["Nairobi community clinic funding", "Kenya childhood vaccine survey"] }
    : system.includes("newsroom researcher") && sourceFirst
      ? { stories: [sourceStory] }
      : user.includes(sourceStory.headline)
        ? { headline: sourceStory.headline, standfirst: sourceStory.summary, paragraphs: [fixtureSource, "The statement concerns the family of Elias Rono."], tags: [] }
        : system.includes("Extract distinct")
    ? { topics: ["Nairobi community clinic funding", "Kenya childhood vaccine survey"] }
    : system.includes("newsroom researcher")
      ? { stories }
      : user.includes(stories[1].headline)
        ? { headline: stories[1].headline, standfirst: stories[1].summary, paragraphs: ["The institution published its childhood vaccine survey.", "The release describes the questions the team set out to answer."], tags: [] }
        : { headline: stories[0].headline, standfirst: stories[0].summary, paragraphs: ["Nairobi county announced new funding for community clinics.", "The announcement was made at a county health briefing, according to the official statement and independent reporting."], tags: [] };
  return Response.json({ choices: [{ message: { content: JSON.stringify(content) } }], usage: { total_tokens: 100 } });
};
