import { describe, expect, it } from "vitest";
import { ageOnDate, isYouthAge } from "./youth-age";

describe("official youth age range", () => {
  const referenceDate = "2027-01-02";

  it("calculates the age correctly on the birthday", () => {
    expect(ageOnDate("2015-01-02", referenceDate)).toBe(12);
    expect(ageOnDate("2002-01-02", referenceDate)).toBe(25);
  });

  it("does not count a birthday that has not yet occurred this year", () => {
    expect(ageOnDate("2015-01-03", referenceDate)).toBe(11);
    expect(ageOnDate("2001-01-03", referenceDate)).toBe(25);
  });

  it("accepts the inclusive limits from 12 to 25", () => {
    expect(isYouthAge(12)).toBe(true);
    expect(isYouthAge(25)).toBe(true);
  });

  it("rejects ages below 12 and above 25", () => {
    expect(isYouthAge(11)).toBe(false);
    expect(isYouthAge(26)).toBe(false);
  });
});
