// The item a test expects to be there; a negative index counts from the end.
export function itemAt<Item>(items: ArrayLike<Item>, index: number): Item {
  const position = index < 0 ? items.length + index : index;
  const item = items[position];
  if (item === undefined) {
    throw new Error(`expected an item at ${index}, found ${items.length} items`);
  }

  return item;
}
