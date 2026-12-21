// Every item with the one after it: the legs of a line, in order.
export function consecutivePairs<Item extends object>(items: readonly Item[]): [Item, Item][] {
  const pairs: [Item, Item][] = [];
  let previous: Item | undefined;
  for (const item of items) {
    if (previous) {
      pairs.push([previous, item]);
    }
    previous = item;
  }

  return pairs;
}
