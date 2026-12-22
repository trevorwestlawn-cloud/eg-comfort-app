// Home score from the family's own answers. It is a conversation starter, not a
// measurement: leakage is only known once it is tested.

export function getHomeEra(yearBuilt) {
  var y = parseInt(yearBuilt) || 0;
  if (y === 0)        return { era: "unknown", label: "Unknown era", eraCode: "X" };
  if (y < 1980)       return { era: "A", label: "Pre-1980", eraCode: "A" };
  if (y < 1990)       return { era: "B", label: "1980s", eraCode: "B" };
  if (y < 2006)       return { era: "C", label: "1990-2005", eraCode: "C" };
  if (y < 2016)       return { era: "D", label: "2006-2015", eraCode: "D" };
  if (y < 2022)       return { era: "E", label: "2016-2021", eraCode: "E" };
  return              { era: "F", label: "2022-present", eraCode: "F" };
}

export function getEraScorePenalty(era, scoreInputs) {
  var penalty = 0;
  var si = scoreInputs;
  // Older eras get a baseline penalty for likely unverified deficiencies
  if (era === "A") penalty += 8;   // Pre-1980: high leakage/insulation risk
  if (era === "B") penalty += 6;   // 1980s: moderate-high risk
  if (era === "C") penalty += 4;   // 1990-2005: moderate risk
  if (era === "D") penalty += 2;   // 2006-2015: mild baseline risk
  // Era E and F get no era-only penalty -- symptoms must drive the score
  // Override: if upgrades confirmed, reduce era penalty
  if (si.upgrades === "recent") penalty = Math.max(0, penalty - 4);
  return penalty;
}

export function calculateEfficiencyScore(inputs) {
  var score = 100;

  // Comfort issues -- direct signal of airflow imbalance
  if (inputs.comfort === "some")  score -= 12;
  if (inputs.comfort === "major") score -= 24;

  // Energy bills
  if (inputs.bills === "slightly") score -= 10;
  if (inputs.bills === "much")     score -= 22;

  // Airflow -- primary duct-performance signal
  if (inputs.airflow === "weak")      score -= 14;
  if (inputs.airflow === "veryWeak")  score -= 26;

  // Runtime -- long cycles often mean leaky delivery
  if (inputs.runtime === "long")     score -= 10;
  if (inputs.runtime === "neverOff") score -= 20;

  // Prior duct/efficiency work
  if (inputs.upgrades === "none") score -= 15;

  // Dust -- often a signal of leaky return ducts pulling in attic air
  if (inputs.dust === "some")   score -= 6;
  if (inputs.dust === "severe") score -= 12;

  // Unused rooms with vents open -- airflow balance issue
  if (inputs.unusedRooms === "occasional") score -= 5;
  if (inputs.unusedRooms === "multiple")   score -= 10;

  // HVAC age -- older systems often paired with older, leakier ducts
  if (inputs.hvacAge === "5to10")  score -= 5;
  if (inputs.hvacAge === "10plus") score -= 10;

  // Home era baseline penalty
  var era = getHomeEra(inputs.yearBuilt || 0);
  score -= getEraScorePenalty(era.era, inputs);

  return Math.max(0, Math.min(100, score));
}
