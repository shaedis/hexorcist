/**
 * Rule registry. Every rule is exported here and in `allRules`.
 * To add a rule: create its file, add an export, and append to `allRules`.
 */
import type { Rule, Surface } from "../model.js";
import { HK001 } from "./hk-001.js";
import { HK002 } from "./hk-002.js";
import { HK003 } from "./hk-003.js";
import { HK004 } from "./hk-004.js";
import { HK005 } from "./hk-005.js";
import { HK006 } from "./hk-006.js";
import { ST001 } from "./st-001.js";
import { ST002 } from "./st-002.js";
import { ST003 } from "./st-003.js";
import { ST004 } from "./st-004.js";
import { ST005 } from "./st-005.js";
import { ST006 } from "./st-006.js";
import { PW001 } from "./pw-001.js";
import { PW002 } from "./pw-002.js";
import { PW003 } from "./pw-003.js";
import { PW005 } from "./pw-005.js";
import { SP001 } from "./sp-001.js";
import { CF001 } from "./cf-001.js";
import { INT001 } from "./int-001.js";

export { HK001, HK002, HK003, HK004, HK005, HK006, ST001, ST002, ST003, ST004, ST005, ST006, PW001, PW002, PW003, PW005, SP001, CF001, INT001 };

/** All registered rules, in id order. */
export const allRules: Rule[] = [
  HK001, HK002, HK003, HK004, HK005, HK006,
  ST001, ST002, ST003, ST004, ST005, ST006,
  PW001, PW002, PW003, PW005,
  SP001,
  CF001,
  INT001,
];

/** Map of rule id -> Rule, for quick lookup. */
export const ruleById: ReadonlyMap<string, Rule> = new Map(allRules.map((r) => [r.id, r]));

/** Rules that apply to a given surface. */
export function rulesForSurface(surface: Surface): Rule[] {
  return allRules.filter((r) => r.surfaces.includes(surface));
}
