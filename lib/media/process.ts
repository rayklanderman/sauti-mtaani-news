import sharp from "sharp";

export const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;
export const ALLOWED_MIME = ["image/jpeg", "image/png", "image/webp", "image/avif"] as const;
export type AllowedMime = (typeof ALLOWED_MIME)[number];

export interface ProcessedVariant {
  buffer: Buffer;
  width: number;
  height: number;
  mimeType: string;
  bytes: number;
  filename: string;
}

export interface ProcessedImage {
  original: { buffer: Buffer; filename: string; mimeType: string; bytes: number };
  width: number;
  height: number;
  variants: Record<"hero" | "medium" | "thumb" | "og" | "avif", ProcessedVariant>;
}

export class ImageValidationError extends Error {}

/** Magic-byte sniffing, because Content-Type headers are attacker controlled. */
export function detectImageType(buffer: Buffer): AllowedMime | null {
  if (buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "image/png";
  }
  if (buffer.subarray(0, 4).toString("ascii") === "RIFF" && buffer.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  const brand = buffer.subarray(4, 12).toString("ascii");
  if (brand.includes("ftyp") && (brand.includes("avif") || brand.includes("avis"))) return "image/avif";
  return null;
}

function extensionFor(mime: string): string {
  switch (mime) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/avif":
      return "avif";
    default:
      return "bin";
  }
}

export async function processImage(buffer: Buffer, preserveSharingFrame = false): Promise<ProcessedImage> {
  if (buffer.length === 0) throw new ImageValidationError("The uploaded file is empty.");
  if (buffer.length > MAX_UPLOAD_BYTES) {
    throw new ImageValidationError("Images must be 25 MB or smaller.");
  }

  const detected = detectImageType(buffer);
  if (!detected) {
    throw new ImageValidationError("Only JPEG, PNG, WebP and AVIF photographs are accepted.");
  }

  let pipeline: ReturnType<typeof sharp>;
  try {
    pipeline = sharp(buffer, { failOn: "error", limitInputPixels: 80_000_000, animated: false });
    await pipeline.metadata();
  } catch {
    throw new ImageValidationError("That file could not be read as an image.");
  }

  const metadata = await sharp(buffer).metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < 400 || height < 225) {
    throw new ImageValidationError("Use an image at least 400 pixels wide and 225 pixels tall.");
  }

  const base = () =>
    sharp(buffer, { failOn: "error", limitInputPixels: 80_000_000 })
      .rotate();

  const heroBuffer = await base()
    .resize({ width: 1600, height: 2000, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer();
  const mediumBuffer = await base()
    .resize({ width: 960, withoutEnlargement: true })
    .webp({ quality: 78 })
    .toBuffer();
  const thumbBuffer = await base()
    .resize({ width: 480, withoutEnlargement: true })
    .webp({ quality: 74 })
    .toBuffer();
  const ogBuffer = await base()
    .resize({ width: 1200, height: 630, fit: preserveSharingFrame ? "contain" : "cover",
      position: preserveSharingFrame ? "centre" : "attention", background: "#111827", withoutEnlargement: false })
    .jpeg({ quality: 84, mozjpeg: true })
    .toBuffer();
  const avifBuffer = await base()
    .resize({ width: 1200, withoutEnlargement: true })
    .avif({ quality: 50 })
    .toBuffer();

  const describe = async (buf: Buffer, mimeType: string, filename: string): Promise<ProcessedVariant> => {
    const meta = await sharp(buf).metadata();
    return {
      buffer: buf,
      width: meta.width ?? 0,
      height: meta.height ?? 0,
      mimeType,
      bytes: buf.length,
      filename,
    };
  };

  return {
    original: {
      buffer,
      filename: `original.${extensionFor(detected)}`,
      mimeType: detected,
      bytes: buffer.length,
    },
    width,
    height,
    variants: {
      hero: await describe(heroBuffer, "image/webp", "hero.webp"),
      medium: await describe(mediumBuffer, "image/webp", "medium.webp"),
      thumb: await describe(thumbBuffer, "image/webp", "thumb.webp"),
      og: await describe(ogBuffer, "image/jpeg", "og.jpg"),
      avif: await describe(avifBuffer, "image/avif", "hero.avif"),
    },
  };
}

export async function imageDimensions(buffer: Buffer) {
  const meta = await sharp(buffer).metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0 };
}
