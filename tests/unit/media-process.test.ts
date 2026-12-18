import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";

import { processImage } from "@/lib/media/process";

async function createTestJpeg(width = 800, height = 600): Promise<Buffer> {
  return sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 255, g: 107, b: 107 },
    },
  })
    .jpeg()
    .toBuffer();
}

async function createJpegWithExif(): Promise<Buffer> {
  const base = await createTestJpeg(800, 600);
  return sharp(base)
    .withExif({
      IFD0: {
        Make: "Test Camera",
        Model: "Test Model",
        DateTime: "2024:01:01 12:00:00",
        Artist: "Test Photographer",
        Copyright: "Test Copyright",
        Orientation: "6",
      },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "1/1 2/1 3/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "4/1 5/1 6/1",
      },
    })
    .jpeg()
    .toBuffer();
}

describe("media process - metadata stripping", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("processes a valid image and produces all variants", async () => {
    const input = await createTestJpeg();
    const result = await processImage(input);

    expect(result.original).toBeDefined();
    expect(result.original.bytes).toBeGreaterThan(0);
    expect(result.width).toBeGreaterThan(0);
    expect(result.height).toBeGreaterThan(0);

    expect(result.variants.hero).toBeDefined();
    expect(result.variants.hero.mimeType).toBe("image/webp");
    expect(result.variants.medium).toBeDefined();
    expect(result.variants.medium.mimeType).toBe("image/webp");
    expect(result.variants.thumb).toBeDefined();
    expect(result.variants.thumb.mimeType).toBe("image/webp");
    expect(result.variants.og).toBeDefined();
    expect(result.variants.og.mimeType).toBe("image/jpeg");
    expect(result.variants.avif).toBeDefined();
    expect(result.variants.avif.mimeType).toBe("image/avif");
  });

  it("strips EXIF and GPS metadata from public variants", async () => {
    const input = await createJpegWithExif();

    // Verify the fixture demonstrably contains metadata before processing
    const beforeMeta = await sharp(input).metadata();
    expect(beforeMeta.exif).toBeDefined();
    const exif = beforeMeta.exif!;
    const tiff = exif.subarray(exif.subarray(0, 6).equals(Buffer.from("Exif\0\0")) ? 6 : 0);
    const littleEndian = tiff.toString("ascii", 0, 2) === "II";
    const read16 = (offset: number) => littleEndian ? tiff.readUInt16LE(offset) : tiff.readUInt16BE(offset);
    const read32 = (offset: number) => littleEndian ? tiff.readUInt32LE(offset) : tiff.readUInt32BE(offset);
    const ifd0 = read32(4);
    const tags = Array.from({ length: read16(ifd0) }, (_, index) => read16(ifd0 + 2 + index * 12));
    expect(tags).toContain(0x8825);

    const result = await processImage(input);

    // Verify every public variant has no EXIF, ICC, or XMP metadata
    for (const variant of Object.values(result.variants)) {
      const meta = await sharp(variant.buffer).metadata();
      expect(meta.exif).toBeUndefined();
      expect(meta.icc).toBeUndefined();
      expect(meta.xmp).toBeUndefined();
      expect(meta.iptc).toBeUndefined();
    }
  });

  it("preserves original buffer unchanged in private storage", async () => {
    const input = await createJpegWithExif();
    const result = await processImage(input);

    expect(result.original.buffer).toEqual(input);
    expect(result.original.mimeType).toBe("image/jpeg");
  });

  it("applies orientation before resizing", async () => {
    // Asymmetric fixture: 800x600 with EXIF orientation 6 (rotate 90 CW)
    const base = await createTestJpeg(800, 600);
    const withOrientation = await sharp(base)
      .withMetadata({ orientation: 6 })
      .jpeg()
      .toBuffer();

    expect((await sharp(withOrientation).metadata()).orientation).toBe(6);

    const result = await processImage(withOrientation);
    expect(result.variants.hero.width).toBe(600);
    expect(result.variants.hero.height).toBe(800);
  });

  it("produces correct OG dimensions", async () => {
    const input = await createTestJpeg();
    const result = await processImage(input);

    const ogMeta = await sharp(result.variants.og.buffer).metadata();
    expect(ogMeta.width).toBe(1200);
    expect(ogMeta.height).toBe(630);
  });

  it("rejects images smaller than minimum dimensions", async () => {
    const small = await sharp({
      create: {
        width: 300,
        height: 200,
        channels: 3,
        background: { r: 255, g: 107, b: 107 },
      },
    })
      .jpeg()
      .toBuffer();

    await expect(processImage(small)).rejects.toThrow("at least 400 pixels wide and 225 pixels tall");
  });

  it("rejects images larger than MAX_UPLOAD_BYTES", async () => {
    const large = Buffer.alloc(26 * 1024 * 1024);

    await expect(processImage(large)).rejects.toThrow("25 MB or smaller");
  });
});