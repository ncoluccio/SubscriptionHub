import { afterEach, describe, expect, it } from "vitest";

import {
  addDays,
  addMonthsClamped,
  compareIsoDates,
  daysBetween,
  daysInMonth,
  formatDate,
  formatLongDate,
  isIsoDate,
  monthsBetween,
  parseIsoDate,
  toIsoDate,
  todayInMadrid,
} from "@/lib/domain/dates";

const ORIGINAL_TZ = process.env.TZ;

afterEach(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

describe("daysInMonth", () => {
  it.each([
    [2026, 1, 31],
    [2026, 2, 28],
    [2028, 2, 29],
    [2100, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
    [2026, 12, 31],
  ])("%i-%i tiene %i días", (year, month, days) => {
    expect(daysInMonth(year, month)).toBe(days);
  });
});

describe("parseIsoDate / isIsoDate / toIsoDate", () => {
  it("interpreta una fecha válida", () => {
    expect(parseIsoDate("2028-02-29")).toEqual({ year: 2028, month: 2, day: 29 });
    expect(isIsoDate("2026-12-03")).toBe(true);
  });

  it.each([
    "2026-02-29",
    "2026-13-01",
    "2026-00-10",
    "2026-04-31",
    "2026-1-01",
    "26-01-01",
    "2026-01-01T00:00",
    "",
    "abc",
    "0999-01-01",
  ])("rechaza %j", (value) => {
    expect(parseIsoDate(value)).toBeNull();
    expect(isIsoDate(value)).toBe(false);
  });

  it("rechaza valores que no son texto", () => {
    expect(isIsoDate(20260101)).toBe(false);
    expect(isIsoDate(null)).toBe(false);
  });

  it("formatea con ceros a la izquierda", () => {
    expect(toIsoDate({ year: 2027, month: 1, day: 5 })).toBe("2027-01-05");
  });
});

describe("comparaciones y diferencias", () => {
  it("compara fechas cronológicamente", () => {
    expect(compareIsoDates("2026-01-31", "2026-02-01")).toBeLessThan(0);
    expect(compareIsoDates("2026-02-01", "2026-01-31")).toBeGreaterThan(0);
    expect(compareIsoDates("2026-02-01", "2026-02-01")).toBe(0);
  });

  it("suma días cruzando meses, años y bisiestos", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-03", 7)).toBe("2026-12-10");
  });

  it("cuenta días y meses entre fechas", () => {
    expect(daysBetween("2026-12-03", "2026-12-10")).toBe(7);
    expect(daysBetween("2026-12-10", "2026-12-03")).toBe(-7);
    expect(monthsBetween("2026-01-31", "2026-02-01")).toBe(1);
    expect(monthsBetween("2026-11-15", "2027-02-01")).toBe(3);
    expect(monthsBetween("2027-02-01", "2026-11-15")).toBe(-3);
  });

  it("lanza un error claro ante una fecha no válida", () => {
    expect(() => addDays("2026-02-30", 1)).toThrow(RangeError);
    expect(() => monthsBetween("x", "2026-01-01")).toThrow(RangeError);
  });
});

describe("addMonthsClamped (RN-06)", () => {
  it.each([
    ["2026-01-31", 1, 31, "2026-02-28"],
    ["2026-02-28", 1, 31, "2026-03-31"],
    ["2028-01-31", 1, 31, "2028-02-29"],
    ["2026-08-31", 1, 31, "2026-09-30"],
    ["2026-10-31", 3, 31, "2027-01-31"],
    ["2028-02-29", 12, 29, "2029-02-28"],
    ["2026-12-15", 1, 15, "2027-01-15"],
    ["2026-03-31", -1, 31, "2026-02-28"],
    ["2026-01-10", 25, 10, "2028-02-10"],
  ])("%s + %i meses con ancla %i = %s", (date, months, anchor, expected) => {
    expect(addMonthsClamped(date, months, anchor)).toBe(expected);
  });
});

describe("formatDate", () => {
  it("formatea en dd/mm/aaaa", () => {
    expect(formatDate("2027-01-31")).toBe("31/01/2027");
    expect(formatDate("2026-03-05")).toBe("05/03/2026");
  });
});

describe("todayInMadrid (RN-08)", () => {
  it("usa la fecha de Madrid aunque en UTC ya sea otro día (invierno, UTC+1)", () => {
    // 23:30 UTC del 31/12 = 00:30 del 01/01 en Madrid.
    expect(todayInMadrid(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
    expect(todayInMadrid(new Date("2026-12-31T22:59:59Z"))).toBe("2026-12-31");
    expect(todayInMadrid(new Date("2026-12-31T23:00:00Z"))).toBe("2027-01-01");
  });

  it("aplica el horario de verano (UTC+2)", () => {
    expect(todayInMadrid(new Date("2026-07-14T21:59:59Z"))).toBe("2026-07-14");
    expect(todayInMadrid(new Date("2026-07-14T22:00:00Z"))).toBe("2026-07-15");
  });

  it("sin argumento usa el reloj actual y devuelve una fecha válida", () => {
    expect(isIsoDate(todayInMadrid())).toBe(true);
  });
});

describe("independencia de la zona horaria del proceso", () => {
  it.each(["UTC", "America/Los_Angeles", "Pacific/Kiritimati", "Asia/Tokyo", "Europe/Madrid"])(
    "da los mismos resultados con TZ=%s",
    (tz) => {
      process.env.TZ = tz;
      expect(todayInMadrid(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01");
      expect(todayInMadrid(new Date("2026-03-29T00:30:00Z"))).toBe("2026-03-29");
      expect(addMonthsClamped("2026-01-31", 1, 31)).toBe("2026-02-28");
      expect(addDays("2026-03-28", 1)).toBe("2026-03-29");
      expect(addDays("2026-10-24", 1)).toBe("2026-10-25");
      expect(daysInMonth(2028, 2)).toBe(29);
      expect(formatDate("2026-10-25")).toBe("25/10/2026");
    },
  );
});

describe("formatLongDate (etapa 7)", () => {
  it("formatea la fecha en formato largo en español", () => {
    expect(formatLongDate("2026-12-04")).toBe("viernes, 4 de diciembre de 2026");
    expect(formatLongDate("2028-02-29")).toBe("martes, 29 de febrero de 2028");
    expect(formatLongDate("2027-01-01")).toBe("viernes, 1 de enero de 2027");
  });

  it("no depende de la zona horaria del proceso", () => {
    process.env.TZ = "Pacific/Kiritimati";
    expect(formatLongDate("2026-12-04")).toBe("viernes, 4 de diciembre de 2026");
    process.env.TZ = "Pacific/Pago_Pago";
    expect(formatLongDate("2026-12-04")).toBe("viernes, 4 de diciembre de 2026");
  });

  it("rechaza una fecha no válida", () => {
    expect(() => formatLongDate("2026-02-30")).toThrow(RangeError);
  });
});
