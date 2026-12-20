/** Weighted random choice using cumulative weights and binary search. */
export function createPicker<T extends { weight: number }>(
  items: readonly T[],
  random: () => number = Math.random,
): () => T | undefined {
  const cumulative: number[] = [];
  let total = 0;
  for (const item of items) cumulative.push((total += item.weight));

  return () => {
    const target = random() * total;
    let low = 0;
    let high = items.length - 1;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (cumulative[middle]! > target) high = middle;
      else low = middle + 1;
    }
    return items[low];
  };
}
