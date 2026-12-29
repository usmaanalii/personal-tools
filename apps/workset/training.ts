import type {
  ArchiveState,
  Machine,
  PlannedSession,
  Prefill,
  Template,
  Variant,
  Workout,
  WorkoutPurpose,
} from './model.ts'
// Saving the workout and completing its scheduled slot share one IndexedDB write.
export function recordWorkout(
  state: ArchiveState,
  workout: Workout,
): ArchiveState {
  const variantProfiles = { ...state.variantProfiles }
  for (const exercise of workout.exercises) {
    if (
      exercise.familyName &&
      !Object.hasOwn(variantProfiles, exercise.variantId)
    ) {
      Object.defineProperty(variantProfiles, exercise.variantId, {
        enumerable: true,
        value: {
          name: exercise.name,
          familyName: exercise.familyName,
          photo: '',
          description: '',
        },
      })
    }
  }
  const blocks = state.planState.blocks.map((block) => {
    if (!workout.plannedSessionId) return block
    const sessions = block.sessions.map((session): PlannedSession => {
      if (session.id !== workout.plannedSessionId) return session
      if (session.status === 'completed' && session.workoutId !== workout.id) {
        throw new Error('This planned session has already been logged.')
      }
      return { ...session, status: 'completed', workoutId: workout.id }
    })
    return { ...block, sessions }
  })
  return {
    ...state,
    variantProfiles,
    lastGymId: workout.gymId || state.lastGymId,
    workouts: [
      workout,
      ...state.workouts.filter((previous) => previous.id !== workout.id),
    ],
    planState: { ...state.planState, blocks },
  }
}

type StartSession = {
  id: string
  title: string
  date?: string
  purpose?: WorkoutPurpose | ''
}

export function createPrefill(
  session: StartSession,
  template: Template | Workout | undefined,
  variants: readonly Variant[],
  machines: readonly Machine[],
): Prefill {
  const gymMachines = new Set(
    machines
      .filter((machine) => machine.gymId === template?.gymId)
      .map((machine) => machine.id),
  )
  const known = new Set(variants.map((variant) => variant.id))
  const exercises = (template?.exercises ?? []).map((exercise, index) => {
    const missingMachine =
      exercise.machineId && !gymMachines.has(exercise.machineId)
    return {
      name: exercise.name,
      ...(exercise.restTargetSeconds === undefined
        ? {}
        : { restTargetSeconds: exercise.restTargetSeconds }),
      familyName: known.has(exercise.name) ? '' : (exercise.familyName ?? ''),
      machineId: missingMachine ? '' : (exercise.machineId ?? ''),
      note: exercise.note ?? '',
      fromPlan: true,
      folded: index > 0,
      sets: missingMachine
        ? []
        : exercise.sets.map(
            ({ reps, weight, unit, drops, restTargetSeconds }) => ({
              ...(restTargetSeconds === undefined ? {} : { restTargetSeconds }),
              reps,
              weight,
              unit,
              drops: drops?.map((drop) => ({ ...drop })) ?? [],
            }),
          ),
    }
  })
  return {
    ...(session.date ? { date: session.date } : {}),
    title: session.title,
    purpose: session.purpose || 'normal',
    plannedSessionId: session.id,
    ...(template?.gymId ? { gymId: template.gymId } : {}),
    note: template?.note ?? '',
    exercises,
  }
}
