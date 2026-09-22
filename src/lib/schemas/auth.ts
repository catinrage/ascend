import { z } from 'zod';
import { pinSchema } from './common';

export const unlockSchema = z.object({
	pin: pinSchema
});

export const changePinSchema = z.object({
	currentPin: pinSchema,
	newPin: pinSchema
});

export type UnlockInput = z.infer<typeof unlockSchema>;
export type ChangePinInput = z.infer<typeof changePinSchema>;
