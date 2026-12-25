// Lets Node run the TypeScript sources as they are: web/ and shared/ import without a file ending.
import { registerHooks } from 'node:module'

registerHooks({
  resolve(name, context, next) {
    try {
      return next(name, context)
    } catch (error) {
      if (!name.startsWith('.')) throw error
      return next(name + '.ts', context)
    }
  },
})
