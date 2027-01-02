export const YOUTH_MIN_AGE = 12;
export const YOUTH_MAX_AGE = 25;

export function luandaToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export function ageOnDate(birthDate: string, referenceDate = luandaToday()): number {
  const [birthYear, birthMonth, birthDay] = birthDate.slice(0, 10).split("-").map(Number);
  const [year, month, day] = referenceDate.split("-").map(Number);
  let age = year - birthYear;
  if (month < birthMonth || (month === birthMonth && day < birthDay)) age -= 1;
  return age;
}

export function isYouthAge(age: number): boolean {
  return age >= YOUTH_MIN_AGE && age <= YOUTH_MAX_AGE;
}

export function isEligibleYouthBirthDate(birthDate: string): boolean {
  return isYouthAge(ageOnDate(birthDate));
}

export const youthAgeValidationMessage =
  "A Juventude da Igreja Metodista Unida abrange jovens dos 12 aos 25 anos, inclusive.";
