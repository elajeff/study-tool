import test from "node:test";
import assert from "node:assert/strict";
import { parseStudyPace, roundHours } from "../src/lib/study-pace.ts";

test("study pace retains daily hours, days and lesson duration without rounding the weekly budget", () => {
  assert.deepEqual(parseStudyPace("90.5.45"), { hoursPerDay: 1.5, daysPerWeek: 5, minutesPerLesson: 45 });
});
test("missing, malformed and out-of-range saved schedules are ignored", () => {
  for (const raw of [undefined, "", "NaN.5.30", "0.5.30", "60.0.30", "60.8.30", "60.5.0", "60.5.300", "60.5.30.extra"])
    assert.equal(parseStudyPace(raw), null);
});
test("hours are shown with two decimals and save back as the same minutes", () => {
  assert.equal(roundHours(20 / 60), 0.33);
  assert.equal(roundHours(1.1 * 3), 3.3);
  for (let minutes = 6; minutes <= 960; minutes++) assert.equal(Math.round(roundHours(minutes / 60) * 60), minutes);
});
