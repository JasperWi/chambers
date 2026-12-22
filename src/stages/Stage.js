export class Stage {
  constructor(id, kind, options = [], items = undefined, answer = undefined) {
    this.id = id;
    this.kind = kind;
    this.options = options;
    this.items = items;
    this.answer = answer;
  }

  accepts(index, memory) {
    return this.kind === 'choice' || index === this.answer;
  }

  // Override in an individual stage to return values to merge into memory.
  writeMemory(memory, index) {
    return {};
  }
}
