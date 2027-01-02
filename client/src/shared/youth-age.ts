export function ageFromBirthDate(birthDate: string | null): number | null {
  if (!birthDate) return null;
  const [birthYear, birthMonth, birthDay] = birthDate.slice(0, 10).split("-").map(Number);
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Luanda", year: "numeric", month: "2-digit", day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, Number(part.value)]));
  let age = values.year - birthYear;
  if (values.month < birthMonth || (values.month === birthMonth && values.day < birthDay)) age--;
  return age;
}

export function isYouthAgeEligible(birthDate: string | null): boolean {
  const age = ageFromBirthDate(birthDate);
  return age !== null && age >= 12 && age <= 25;
}

export function youthAgeLabel(birthDate: string | null): string {
  const age = ageFromBirthDate(birthDate);
  return age === null ? "Idade por confirmar" : `${age} anos`;
}
