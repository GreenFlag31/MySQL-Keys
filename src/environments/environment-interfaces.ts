import type { output } from 'zod';
import type { environmentIdSchema, environmentSchema } from './environment-validation';

export type EnvironmentId = output<typeof environmentIdSchema>;
export type Environment = output<typeof environmentSchema>;
