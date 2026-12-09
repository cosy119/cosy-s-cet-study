import {
  FSRS,
  Rating,
  State,
  createEmptyCard,
  generatorParameters,
  type Card,
  type Grade,
} from 'ts-fsrs'

export type ProgressLike = {
  status: string
  correctCount: number
  wrongCount: number
  streak: number
  ease: number
  interval: number
  dueAt: Date
  stability?: number | null
  difficulty?: number | null
  reps?: number | null
  lapses?: number | null
  fsrsState?: string | null
  lastReview?: Date | null
  scheduledDays?: number | null
  learningSteps?: number | null
}

const scheduler = new FSRS(generatorParameters())
const MASTERED_STABILITY = 21

function stateFrom(value?: string | null): State {
  if (value === 'Learning') return State.Learning
  if (value === 'Review') return State.Review
  if (value === 'Relearning') return State.Relearning
  return State.New
}

export function stateName(state: State): string {
  if (state === State.Learning) return 'Learning'
  if (state === State.Review) return 'Review'
  if (state === State.Relearning) return 'Relearning'
  return 'New'
}

export function resultToGrade(result: string): Grade {
  if (result === 'KNOW') return Rating.Good
  if (result === 'FUZZY') return Rating.Hard
  return Rating.Again
}

function buildCard(base: ProgressLike | null, now: Date): Card {
  if (!base || !base.reps) return createEmptyCard(now)

  return {
    due: base.dueAt,
    stability: base.stability ?? 0,
    difficulty: base.difficulty ?? 0,
    elapsed_days: 0,
    scheduled_days: base.scheduledDays ?? base.interval ?? 0,
    learning_steps: base.learningSteps ?? 0,
    reps: base.reps,
    lapses: base.lapses ?? 0,
    state: stateFrom(base.fsrsState),
    last_review: base.lastReview ?? undefined,
  }
}

function statusFor(card: Card): 'NEW' | 'LEARNING' | 'MASTERED' {
  if (card.state === State.Review && card.stability >= MASTERED_STABILITY) return 'MASTERED'
  if (card.reps > 0) return 'LEARNING'
  return 'NEW'
}

export function applyReview(base: ProgressLike | null, result: string, now = new Date()) {
  const card = buildCard(base, now)
  const grade = resultToGrade(result)
  const { card: next } = scheduler.next(card, now, grade)

  return {
    card: next,
    grade,
    status: statusFor(next),
    state: stateName(next.state),
  }
}
