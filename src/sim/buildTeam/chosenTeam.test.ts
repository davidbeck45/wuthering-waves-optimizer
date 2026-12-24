import { describe, expect, it } from "vitest";
import { chosenTeamQuery } from "./chosenTeam";

describe("three chosen resonators on Build my team", () => {
  const teams = [
    { id: "bare", characterIds: ["Chisa", "Ciaccona", "Cartethyia"], actions: [] },
    { id: "played", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], actions: [{}] },
    { id: "short", characterIds: ["Lynae", null, "Mornye"], actions: [{}] },
  ];
  it("opens the saved team with the same three in any order, the one with a rotation first", () => {
    expect(chosenTeamQuery(["Ciaccona", "Chisa", "Cartethyia"], teams)).toEqual({ team: "played" });
  });
  it("opens the three on their own when no saved team has exactly them", () => {
    expect(chosenTeamQuery(["Lynae", "Mornye", "Chisa"], teams)).toEqual({ members: "Lynae,Mornye,Chisa" });
  });
  it("finds the saved team that names the other form of the account's Rover", () => {
    const rover = [{ id: "r", characterIds: ["Cartethyia", "Ciaccona", "RoverAeroFemale"], actions: [{}] }];
    const mine = { RoverAeroMale: { weapon: "w" }, Cartethyia: { weapon: "w" }, Ciaccona: { weapon: "w" } };
    expect(chosenTeamQuery(["RoverAeroMale", "Cartethyia", "Ciaccona"], rover, mine)).toEqual({ team: "r" });
  });
});
