import { createPicker } from "./picker";

describe("createPicker", () => {
  it("picks in proportion to the weights", () => {
    const items = [50, 30, 15, 5].map((weight) => ({ weight }));
    const pick = createPicker(items);
    const counts = new Map<number, number>();
    const samples = 100_000;
    for (let i = 0; i < samples; i++) {
      const { weight } = pick()!;
      counts.set(weight, (counts.get(weight) ?? 0) + 1);
    }
    for (const { weight } of items) {
      expect(Math.abs(counts.get(weight)! / samples - weight / 100)).toBeLessThan(0.02);
    }
  });

  it("returns nothing when there are no items", () => {
    expect(createPicker([])()).toBeUndefined();
  });
});
