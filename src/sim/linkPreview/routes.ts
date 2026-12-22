// Wuthering Tools+ — the pages that get a link preview of their own (preview.ts): every Tools+ page of the menu, and
// every resonator brief the app shows. Released resonators only: a brief's address carries its resonator's name, and
// `kitsInApp` is the same gate the briefs' own list uses.
//
// Loaded at build time through Vite's module runner (vite.config.ts), because the roster comes from the app's
// character data. Ryan's own pages keep the site's preview: their titles live in those components.
import { characterShortName, isRosterCharacter } from "../display/names";
import { kitPath, kitsInApp } from "../kits/kits";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import { PLUS_PAGES } from "../shell/plusPages";
import type { PreviewPage } from "./preview";

export function previewPages(): PreviewPage[] {
  const menu: PreviewPage[] = PLUS_PAGES.map((p) => ({ path: p.path, title: p.title, description: `${p.description}.` }));
  const briefs: PreviewPage[] = kitsInApp(KIT_INDEX_ENTRIES, isRosterCharacter).map((k) => {
    const name = characterShortName(k.appKey);
    return {
      path: kitPath(k.name),
      title: `${name}: resonator brief`,
      description: `How ${name} is played in Wuthering Waves: builds, the sequences that change the rotation, best teams at every investment tier and what each sequence and weapon is worth.`,
    };
  });
  return [...menu, ...briefs];
}
