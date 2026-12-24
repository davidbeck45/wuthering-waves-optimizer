// The faces of a team on /endgame read in the order of its name, the main DPS first (batch 36, look-08).
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import ToaPortraits from "./ToaPortraits.vue";

const faces = (keys: string[], main: string | null) => mount(ToaPortraits, { props: { keys, main } }).findAll("img").map((i) => i.attributes("alt"));

describe("ToaPortraits", () => {
  it("draws the main DPS first and the others in the order given", () => {
    expect(faces(["Mornye", "Lynae", "Aemeath"], "Aemeath")).toEqual(["Aemeath", "Mornye", "Lynae"]);
  });
  it("without a main DPS, or with one who is not in it, the order stays", () => {
    expect(faces(["Mornye", "Lynae"], null)).toEqual(["Mornye", "Lynae"]);
    expect(faces(["Mornye", "Lynae"], "Aemeath")).toEqual(["Mornye", "Lynae"]);
  });
});
