import { lookup } from "node:dns/promises";
import { request } from "node:https";
import type { IncomingMessage } from "node:http";
import { isIPv4 } from "node:net";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

export function isPublicImageAddress(value: string): boolean {
  if (!isIPv4(value)) return false;
  const [a, b, c] = value.split(".").map(Number);
  return a! > 0 && a! < 224 && a !== 10 && a !== 127
    && !(a === 100 && b! >= 64 && b! < 128)
    && !(a === 169 && b === 254)
    && !(a === 172 && b! >= 16 && b! < 32)
    && !(a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99)))
    && !(a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100)))
    && !(a === 203 && b === 0 && c === 113);
}

export async function downloadPublicImage(raw: string): Promise<Buffer> {
  let url = new URL(raw);
  const signal = AbortSignal.timeout(15_000);
  for (let hop = 0; hop < 4; hop += 1) {
    if (url.protocol !== "https:" || url.port || url.username || url.password) {
      throw new Error("Choose a public HTTPS photograph.");
    }
    const records = await lookup(url.hostname, { family: 4, all: true });
    const address = records[0]?.address;
    if (!address || records.some(({ address: ip }) => !isPublicImageAddress(ip))) {
      throw new Error("The photograph address is not public.");
    }

    signal.throwIfAborted();
    const response = await new Promise<IncomingMessage>((resolve, reject) => {
      const req = request({
        hostname: address,
        servername: url.hostname,
        path: url.pathname + url.search,
        method: "GET",
        agent: false,
        signal,
        headers: { Host: url.hostname, Accept: "image/jpeg, image/png, image/webp, image/avif" },
      }, resolve);
      req.on("error", reject);
      req.end();
    });
    const status = response.statusCode ?? 0;
    if (status >= 300 && status < 400 && response.headers.location) {
      response.destroy();
      url = new URL(response.headers.location, url);
      continue;
    }
    const type = response.headers["content-type"]?.split(";", 1)[0]?.trim().toLowerCase();
    if (status !== 200 || !type || !IMAGE_TYPES.has(type)) {
      response.destroy();
      throw new Error("The source did not provide a publicly accessible supported image.");
    }
    if (Number(response.headers["content-length"]) > MAX_IMAGE_BYTES) {
      response.destroy();
      throw new Error("The source photograph is larger than 12 MB.");
    }
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const part of response) {
      const buffer = Buffer.isBuffer(part) ? part : Buffer.from(part);
      size += buffer.length;
      if (size > MAX_IMAGE_BYTES) {
        response.destroy();
        throw new Error("The source photograph is larger than 12 MB.");
      }
      chunks.push(buffer);
    }
    return Buffer.concat(chunks);
  }
  throw new Error("The photograph had too many redirects.");
}
