import fs from "fs";
import path from "path";
import {
  PRICE_FIRST, PRICE_EXTRA, sealingPrice, sealingPriceLabel, systemsLabel,
  estimateLoss, HVAC_SHARE, MAX_BAND, CASE_STUDY,
} from "./salesModel";

const site = (f) => fs.readFileSync(path.join(__dirname, "../../website/src", f), "utf8");
const siteNumber = (src, name) => Number(src.match(new RegExp("const " + name + " = ([\\d.]+);"))[1]);

test("price: $3,000 first system, $400 each additional", () => {
  expect([1, 2, 3, 4].map(sealingPrice)).toEqual([3000, 3400, 3800, 4200]);
  expect(sealingPriceLabel(2)).toBe("$3,400");
  expect(sealingPriceLabel(5)).toBe("$4,600+");
  expect(systemsLabel(1)).toBe("1 system");
  expect(systemsLabel(5)).toBe("5+ systems");
});

test("price and estimate limits match the website", () => {
  const form = site("lib/leadForm.js");
  expect(PRICE_FIRST).toBe(siteNumber(form, "PRICE_FIRST"));
  expect(PRICE_EXTRA).toBe(siteNumber(form, "PRICE_EXTRA"));
  const quiz = site("lib/quiz.js");
  expect(HVAC_SHARE).toBe(siteNumber(quiz, "HVAC_SHARE"));
  expect(MAX_BAND).toBe(siteNumber(quiz, "MAX_BAND"));
});

test("case study data matches the website", () => {
  const src = site("EGComfortWebsite.jsx");
  const rows = (name) => JSON.parse(src.match(new RegExp("const " + name + " = (\\[\\[.*\\]\\]);"))[1]);
  expect(CASE_STUDY.gas).toEqual(rows("HOME_GAS"));
  expect(CASE_STUDY.elec).toEqual(rows("HOME_ELEC"));
});

test("no bill entered gives no estimate", () => {
  expect(estimateLoss("", "", 40)).toBeNull();
  expect(estimateLoss(0, undefined, 40)).toBeNull();
});

test("estimate matches the website sample and never passes 20% of half the bills", () => {
  expect(estimateLoss(275, 150, 60)).toMatchObject({ low: 250, high: 400 });
  for (const elec of [20, 75, 180, 425, 900]) {
    for (const score of [0, 55, 75, 95]) {
      const e = estimateLoss(elec, 60, score);
      expect(e.high).toBeLessThanOrEqual((elec + 60) * 12 * HVAC_SHARE * MAX_BAND);
      expect(e.low).toBeLessThanOrEqual(e.high);
    }
  }
});
