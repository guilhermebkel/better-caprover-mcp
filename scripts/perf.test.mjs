import { describe, expect, it } from "vitest";
import { findBudgetFailures, findMedian, readMedianResult } from "./perf.mjs";

const PASSING_SCORES = { "performance": 0.95, "accessibility": 1, "best-practices": 1, "seo": 1 };
const PASSING_TIMINGS = { "largest-contentful-paint": 1500, "cumulative-layout-shift": 0.001, "total-blocking-time": 100 };

describe("findMedian()", () => {
  describe("three runs", () => {
    it("takes the middle value", () => {
      expect(findMedian([0.9, 0.7, 0.8])).toBe(0.8);
    });
  });

  describe("four runs", () => {
    it("takes the mean of the two middle values", () => {
      expect(findMedian([1, 2, 3, 4])).toBe(2.5);
    });
  });
});

describe("readMedianResult()", () => {
  describe("three runs with one slow spike", () => {
    it("reports the median of each number", () => {
      const runs = [
        { scores: PASSING_SCORES, timings: PASSING_TIMINGS },
        { scores: { ...PASSING_SCORES, performance: 0.5 }, timings: { ...PASSING_TIMINGS, "largest-contentful-paint": 9000 } },
        { scores: PASSING_SCORES, timings: PASSING_TIMINGS },
      ];
      expect(readMedianResult(runs).scores.performance).toBe(0.95);
      expect(readMedianResult(runs).timings["largest-contentful-paint"]).toBe(1500);
    });
  });
});

describe("findBudgetFailures()", () => {
  describe("a mobile profile within every budget", () => {
    it("reports nothing", () => {
      expect(findBudgetFailures({ route: "/", profile: "mobile", scores: PASSING_SCORES, timings: PASSING_TIMINGS })).toStrictEqual([]);
    });
  });

  describe("a mobile profile with performance 0.89 and LCP of 2001 ms", () => {
    it("names both budgets it misses", () => {
      const scores = { ...PASSING_SCORES, performance: 0.89 };
      const timings = { ...PASSING_TIMINGS, "largest-contentful-paint": 2001 };
      expect(findBudgetFailures({ route: "/", profile: "mobile", scores, timings })).toStrictEqual([
        "/ (mobile) performance 0.89 < 0.9",
        "/ (mobile) largest-contentful-paint 2001 > 2000",
      ]);
    });
  });

  describe("a desktop profile with a slow LCP", () => {
    it("checks the scores only", () => {
      const timings = { ...PASSING_TIMINGS, "largest-contentful-paint": 9000 };
      expect(findBudgetFailures({ route: "/", profile: "desktop", scores: PASSING_SCORES, timings })).toStrictEqual([]);
    });
  });
});
