import { describe, expect, it } from "vitest";

import { cn } from "@/lib/utils";

describe("cn", () => {
  it("une clases y descarta valores falsos", () => {
    const isHidden = false;
    expect(cn("px-2", isHidden && "hidden", undefined, "py-1")).toBe("px-2 py-1");
  });

  it("resuelve conflictos de Tailwind quedándose con la última clase", () => {
    expect(cn("px-2 text-sm", "px-4")).toBe("text-sm px-4");
  });
});
