import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyRiskTier,
  computeWhatIfDelta,
  DEFAULT_PREDICTION_INPUT,
  TELCO_REQUIRED_COLUMNS,
  validateCsvHeaderLine,
  validateCustomerForm,
} from "./churnLogic";

test("validateCustomerForm accepts valid IBM Telco input", () => {
  const res = validateCustomerForm(DEFAULT_PREDICTION_INPUT);
  assert.equal(res.valid, true);
  assert.deepEqual(res.errors, {});
});

test("validateCustomerForm rejects negative tenure and zero monthly charges", () => {
  const res = validateCustomerForm({
    ...DEFAULT_PREDICTION_INPUT,
    tenure: -2,
    MonthlyCharges: 0,
    TotalCharges: -10,
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.tenure);
  assert.ok(res.errors.MonthlyCharges);
  assert.ok(res.errors.TotalCharges);
});

test("validateCsvHeaderLine validates all 21 required IBM Telco columns", () => {
  const fullHeader = TELCO_REQUIRED_COLUMNS.join(",");
  const ok = validateCsvHeaderLine("telco.csv", fullHeader);
  assert.equal(ok.valid, true);
  assert.equal(ok.missingColumns.length, 0);

  const missingHeader = "customerID,gender,tenure,MonthlyCharges";
  const bad = validateCsvHeaderLine("partial.csv", missingHeader);
  assert.equal(bad.valid, false);
  assert.ok(bad.missingColumns.includes("Churn"));
  assert.ok(bad.missingColumns.includes("TotalCharges"));

  const nonCsv = validateCsvHeaderLine("notes.txt", fullHeader);
  assert.equal(nonCsv.valid, false);
});

test("classifyRiskTier classifies Low, Medium, and High risk correctly", () => {
  assert.equal(classifyRiskTier(15.2), "Low Risk");
  assert.equal(classifyRiskTier(35.0), "Medium Risk");
  assert.equal(classifyRiskTier(64.9), "Medium Risk");
  assert.equal(classifyRiskTier(65.0), "High Risk");
  assert.equal(classifyRiskTier(91.4), "High Risk");
});

test("computeWhatIfDelta computes signed probability change and tier transition", () => {
  const improved = computeWhatIfDelta(78.5, 29.0);
  assert.equal(improved.diff, -49.5);
  assert.equal(improved.absDiff, 49.5);
  assert.equal(improved.baselineTier, "High Risk");
  assert.equal(improved.simulatedTier, "Low Risk");
  assert.equal(improved.tierChanged, true);
  assert.equal(improved.direction, "improved");

  const worsened = computeWhatIfDelta(22.0, 52.5);
  assert.equal(worsened.diff, 30.5);
  assert.equal(worsened.direction, "worsened");
});
