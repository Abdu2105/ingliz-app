/** The lesson path: linear unlocking of lessons, unit tests and units. See docs/LEARNING.md "Curriculum". */
import type { Course, CourseUnit } from '../content/loader';
import type { Progress } from './progress';

export type NodeState = 'locked' | 'open' | 'done';
export type UnitState = NodeState | 'preparing';

export interface PathOptions {
  /** The hidden "Hammasini ochish" switch. */
  unlockAll?: boolean;
}

export type NextStep = { kind: 'lesson'; lessonId: string } | { kind: 'test'; unitId: string };

function unitPassed(p: Progress, unitId: string): boolean {
  return p.units.get(unitId)?.passedAt !== undefined;
}

/** A unit is reachable when every earlier unit's test is passed. */
function unitReachable(course: Course, p: Progress, unit: CourseUnit, opts: PathOptions): boolean {
  if (!unit.playable) return false;
  if (opts.unlockAll) return true;
  return course.units.filter((u) => u.order < unit.order).every((u) => unitPassed(p, u.id));
}

export function unitState(course: Course, p: Progress, unitId: string, opts: PathOptions = {}): UnitState {
  const unit = course.units.find((u) => u.id === unitId);
  if (!unit) throw new Error(`unknown unit ${unitId}`);
  if (!unit.playable) return 'preparing';
  if (unitPassed(p, unitId)) return 'done';
  return unitReachable(course, p, unit, opts) ? 'open' : 'locked';
}

export function lessonState(course: Course, p: Progress, lessonId: string, opts: PathOptions = {}): NodeState {
  const lesson = course.lessons.get(lessonId);
  if (!lesson) return 'locked';
  if (p.lessons.has(lessonId)) return 'done';
  const unit = course.units.find((u) => u.id === lesson.unitId)!;
  // A passed unit can gain lessons in an update: all of them are open, none is required.
  if (unit.playable && unitPassed(p, unit.id)) return 'open';
  if (!unitReachable(course, p, unit, opts)) return 'locked';
  if (opts.unlockAll) return 'open';
  const previous = unit.lessons[lesson.index - 2];
  return previous === undefined || p.lessons.has(previous.id) ? 'open' : 'locked';
}

export function testState(course: Course, p: Progress, unitId: string, opts: PathOptions = {}): NodeState {
  const unit = course.units.find((u) => u.id === unitId);
  if (!unit || !unit.playable) return 'locked';
  if (unitPassed(p, unitId)) return 'done';
  if (!unitReachable(course, p, unit, opts)) return 'locked';
  if (opts.unlockAll) return 'open';
  return unit.lessons.every((l) => p.lessons.has(l.id)) ? 'open' : 'locked';
}

/** The next new thing to learn: the first unfinished lesson, or a pending unit test. */
export function nextStep(course: Course, p: Progress, opts: PathOptions = {}): NextStep | null {
  for (const unit of course.units) {
    if (!unit.playable) {
      if (opts.unlockAll) continue;
      return null;
    }
    if (unitPassed(p, unit.id)) continue;
    const lesson = unit.lessons.find((l) => !p.lessons.has(l.id));
    if (lesson) return { kind: 'lesson', lessonId: lesson.id };
    return { kind: 'test', unitId: unit.id };
  }
  return null;
}
