import load from '@mujoco/mujoco'
import wasm from '@mujoco/mujoco/mujoco.wasm?url'

export const physics = load({ locateFile: () => wasm })
