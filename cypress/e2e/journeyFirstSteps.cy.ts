// Wuthering Tools+ batch 21 (lane journeys, J2): an empty browser meets one set of first steps on every page that has
// nothing to show: the same three ways (add your echoes, build your first character, restore your backup), in the same
// order and to the same places as /account and the welcome card (ui/EmptyState.vue ACCOUNT_WAYS). /echo-lab and /energy
// had their own (other words, another order, the restore under Settings).
const v3 = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

const waysOf = (wrapper: string) =>
  cy.get(`${wrapper} [data-test-empty-way]`, { timeout: 30000 }).then(($a) => [...$a].map((a) => `${a.getAttribute("data-test-empty-way")} ${a.getAttribute("href")}`));

describe("one set of first steps on every empty page", () => {
  it("/echo-lab and /energy list the same three ways as /account", () => {
    cy.viewport(412, 915);
    cy.visit("/account", v3);
    waysOf("[data-test-account-empty]").then((account) => {
      expect(account, "/account's ways").to.have.length(3);
      cy.visit("/echo-lab", v3);
      waysOf("[data-test-echo-lab-empty]").should("deep.equal", account);
      cy.visit("/energy", v3);
      waysOf("[data-test-energy-empty]").should("deep.equal", account);
    });
  });
});
