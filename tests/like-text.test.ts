import { describe, expect, it } from "vitest";
import { likeText } from "@/lib/utils";

describe("likeText", () => {
  it("escapa los comodines para que «%» no traiga todo", () => {
    expect(likeText("%")).toBe("\\%");
    expect(likeText("a_b")).toBe("a\\_b");
    expect(likeText("c:\\x")).toBe("c:\\\\x");
    expect(likeText("Gander Web")).toBe("Gander Web");
  });
});
