import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isVerifiedProductPhoto,
  signProductPhoto,
} from "../server/upload-proof";

const photo = {
  url: "https://test.ufs.sh/f/photo",
  mediaType: "image/png",
  byteSize: 1024,
};

afterEach(() => vi.unstubAllEnvs());

describe("Marketplace product photo proof", () => {
  it("accepts the callback photo for its uploader and rejects changed details or a different uploader", () => {
    vi.stubEnv("UPLOADTHING_TOKEN", "test-token");
    const signed = { ...photo, proof: signProductPhoto("seller-user", photo) };
    expect(isVerifiedProductPhoto("seller-user", signed)).toBe(true);
    expect(isVerifiedProductPhoto("other-user", signed)).toBe(false);
    expect(
      isVerifiedProductPhoto("seller-user", {
        ...signed,
        url: photo.url + "-other",
      }),
    ).toBe(false);
    expect(
      isVerifiedProductPhoto("seller-user", { ...signed, byteSize: 1 }),
    ).toBe(false);
  });
});
