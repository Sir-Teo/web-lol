export function positionTooltip(tip: HTMLElement, owner: HTMLElement, gap: number): void {
  const margin = 12;
  const { left, top, bottom } = owner.getBoundingClientRect();
  const above = Math.max(0, top - margin - gap);
  const below = Math.max(0, innerHeight - bottom - margin - gap);
  const height = tip.scrollHeight + tip.offsetHeight - tip.clientHeight;
  const placeAbove = height <= above || (height > below && above >= below);
  tip.style.maxHeight = `${placeAbove ? above : below}px`;
  const box = tip.getBoundingClientRect();
  const x = Math.max(margin, Math.min(left, innerWidth - box.width - margin));
  const y = placeAbove ? Math.max(margin, top - box.height - gap) : bottom + gap;
  tip.style.left = `${x}px`;
  tip.style.top = `${y}px`;
}
