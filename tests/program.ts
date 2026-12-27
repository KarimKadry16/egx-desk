// The calculations with given data and settings, as the tests need them
import { kind } from '../src/calc/groups';
import { levels } from '../src/calc/levels';
import { cases, planFill, planList, planResult, type Chosen } from '../src/calc/planner';
import { scores } from '../src/calc/scores';
import { signal, value } from '../src/calc/valuation';
import type { Data } from '../src/data/types';
import { createState } from '../src/state';
import { planView } from '../src/views/plan-result';
import { ring } from '../src/views/ring';

export function program(data: Data) {
  const state = createState(data);
  const { assume, type, plan } = state;
  const lists = () => planList(data.ALL, data.STOCKS, plan, type);
  return {
    state,
    scores,
    value: (s: any, change = {}) => value(s, assume, change),
    signal: (s: any, v = value(s, assume).v) => signal(s, v, assume),
    levels: (t: string) => levels(data.DAILY[t]),
    kind: (c: any) => kind(c, type),
    cases: (c: any) => cases(c, plan.fall),
    planList: lists,
    planFill: () => {
      plan.pick = planFill(lists(), plan);
      plan.w = {};
    },
    planPage: () => {
      const chosen = plan.pick.map((x) => ({ ...data.ALL.find((c) => c.t === x.t)!, G: x.G })) as Chosen[];
      return planView(planResult(chosen, plan), plan).text;
    },
    ring: () => ring({ data, state }).text,
  };
}
