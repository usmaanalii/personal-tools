import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Training } from '../v3/training.tsx'

export function openTraining(props: Parameters<typeof Training>[0] = {}) {
  const user = userEvent.setup()
  render(<Training {...props} />)

  return {
    user,
    tap: (name: string | RegExp) =>
      user.click(screen.getByRole('button', { name })),
  }
}

export async function openPlanSetup(
  tap: ReturnType<typeof openTraining>['tap'],
) {
  await tap('Plan')
  await tap('Base')
  await tap('Upper A')
  await tap('Lat Pulldown')
  await tap('Setup')
}
