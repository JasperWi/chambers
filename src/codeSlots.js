export function codeSlots(found={}) {
  if (Array.isArray(found.slots)) return [...found.slots];
  return found.top || found.bottom ? ['7',null] : [null,null];
}
export function revealSlot(found,mark) {
  const slots=codeSlots(found);
  if (!slots.includes(mark)) {
    const empty=slots.indexOf(null);
    if (empty>=0) slots[empty]=mark;
  }
  return {...found,slots};
}
