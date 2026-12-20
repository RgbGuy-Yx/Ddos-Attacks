import type { Layer, Range } from "@ddos/shared";
import { create } from "zustand";

type UiState = {
  layer: Layer;
  range: Range;
  /** ISO alpha-2 code that the live arcs are filtered to. */
  selectedCountry: string | null;
  setLayer: (layer: Layer) => void;
  setRange: (range: Range) => void;
  /** Selecting the current country again clears the filter. */
  toggleCountry: (code: string) => void;
  clearCountry: () => void;
};

export const useUiStore = create<UiState>()((set) => ({
  layer: "l3",
  range: "1d",
  selectedCountry: null,
  setLayer: (layer) => set({ layer }),
  setRange: (range) => set({ range }),
  toggleCountry: (code) =>
    set((state) => ({ selectedCountry: state.selectedCountry === code ? null : code })),
  clearCountry: () => set({ selectedCountry: null }),
}));
