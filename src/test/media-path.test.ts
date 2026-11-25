import { describe, expect, it } from "vitest";
import { isVideoPath } from "@/lib/site-content";

describe("Project gallery video detection", () => {
  it.each(["clip.mp4", "clip.MOV", "clip.webm", "clip.m4v", "clip.ogv"])(
    "recognizes %s as a video",
    (path) => {
      expect(isVideoPath(path)).toBe(true);
    },
  );

  it("does not classify image files as videos", () => {
    expect(isVideoPath("project-photo.jpg")).toBe(false);
    expect(isVideoPath("certificate.png")).toBe(false);
  });

  it("ignores URL query strings when checking the file extension", () => {
    expect(isVideoPath("clip.mp4?download=1")).toBe(true);
  });
});