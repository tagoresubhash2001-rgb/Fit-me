import { z } from 'zod';

/** Staff edit of one exercise (admin action 'exercises.save'). */
export const ExerciseInput = z.object({
  id: z.string().regex(/^[a-z0-9-]{2,60}$/),
  name: z.string().trim().min(2).max(80),
  aliases: z.array(z.string().trim().min(2).max(60)).max(15).default([]),
  category: z.enum(['strength', 'bodyweight', 'cardio', 'hiit', 'indian', 'sports', 'walking', 'running', 'cycling', 'yoga', 'stretching']),
  muscles: z.array(z.string().trim().min(2).max(40)).min(1).max(10),
  equipment: z.enum(['none', 'home_basic', 'gym']),
  level: z.enum(['beginner', 'intermediate', 'advanced']),
  trackBy: z.enum(['reps', 'time']),
  instructions: z.string().trim().min(20).max(2000),
  // Compendium of Physical Activities range; used only for calorie ESTIMATES.
  met: z.number().min(1).max(23),
  status: z.enum(['active', 'hidden']).default('active'),
  reason: z.string().trim().min(3).max(500),
});
