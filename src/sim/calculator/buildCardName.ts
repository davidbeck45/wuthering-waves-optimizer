// Wuthering Tools+ — a long name fits on the build card (batch 31, audit ryan-08).
//
// The Columns layout prints the name at 56 px on one line in a 478 px box: "Yangyang: Xuanling" is 519 px and lost its
// last letters, on the page and in the downloaded picture (the picture is made from the same element). A name wider
// than its box is set just small enough to fit; every other name keeps Ryan's size.
export const NAME = "[data-test-build-card-name]";

export function fitCardName(root: ParentNode): void {
  for (const name of root.querySelectorAll<HTMLElement>(NAME)) {
    const text = name.textContent ?? "";
    if (!name.clientWidth || name.dataset.plusFit === text) continue; // not showing, or fitted already
    name.style.fontSize = "";
    name.dataset.plusFit = text;
    // on one line the heading is as wide as its text, so the room is what its row leaves from where it starts
    const row = name.parentElement!;
    const room = row.clientWidth - (name.offsetLeft - row.offsetLeft);
    const width = name.scrollWidth;
    if (room <= 0 || width <= room) continue;
    name.style.fontSize = `${Math.floor((parseFloat(getComputedStyle(name).fontSize) * room) / width)}px`;
  }
}
