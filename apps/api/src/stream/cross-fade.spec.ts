import { CrossFade, FADE_MS } from "./cross-fade";
import type { WeightedPair } from "./distribution";

const pair = (to: string, weight: number): WeightedPair => ({
  from: "US",
  to,
  fromLatLng: [0, 0],
  toLatLng: [1, 1],
  intensity: 1,
  share: weight * 100,
  weight,
});

const weights = (fade: CrossFade, now: number) =>
  Object.fromEntries(fade.weights(now).map((p) => [p.to, p.weight]));

describe("CrossFade", () => {
  const before = [pair("DE", 0.8), pair("FR", 0.2)];
  const after = [pair("DE", 0.2), pair("IN", 0.8)];

  it("blends linearly from the old weights to the new ones", () => {
    const fade = new CrossFade();
    fade.update(before, 0);
    fade.update(after, 1000);

    expect(weights(fade, 1000)).toEqual({ DE: 0.8, FR: 0.2 });
    const middle = weights(fade, 1000 + FADE_MS / 2);
    expect(middle.DE).toBeCloseTo(0.5);
    expect(middle.FR).toBeCloseTo(0.1);
    expect(middle.IN).toBeCloseTo(0.4);
    expect(weights(fade, 1000 + FADE_MS)).toEqual({ DE: 0.2, IN: 0.8 });
  });

  it("continues from the current mix when interrupted", () => {
    const fade = new CrossFade();
    fade.update(before, 0);
    fade.update(after, 0);
    const halfway = weights(fade, FADE_MS / 2);
    fade.update(before, FADE_MS / 2);
    expect(weights(fade, FADE_MS / 2)).toEqual(halfway);
  });
});
