import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Please enter a valid email address'),
  roll_number: z.string().trim().max(30).optional(),
  board_class: z.string().trim().min(2, 'Class/Board is required').max(50),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
});

export const examFormSchema = z.object({
  title: z.string().trim().min(3, 'Examination title is required').max(200),
  description: z.string().trim().max(2000).default(''),
  subject: z.string().trim().min(2, 'Subject is required').max(120),
  board: z.string().trim().min(2).max(120),
  class_level: z.string().trim().min(2).max(60),
  exam_code: z.string().trim().min(3, 'Exam code must be at least 3 characters').max(32),
  duration_minutes: z.coerce.number().int().min(1).max(480),
  total_marks: z.coerce.number().positive().max(1000),
  passing_marks: z.coerce.number().min(0).max(1000),
  max_attempts: z.coerce.number().int().min(1).max(20),
  randomize_questions: z.boolean(),
  randomize_options: z.boolean(),
  auto_submit: z.boolean(),
  integrity_warning_limit: z.coerce.number().int().min(1).max(20),
  auto_submit_on_violation: z.boolean(),
  result_release_mode: z.enum(['immediate', 'after_manual_evaluation', 'manual_publish']),
  instructions: z.string().trim().max(5000).default(''),
  start_at: z.string().nullable().optional(),
  end_at: z.string().nullable().optional(),
});

export const questionKindEnum = z.enum([
  'mcq',
  'multiple_mcq',
  'true_false',
  'numeric',
  'short_answer',
  'long_answer',
  'equation',
  'proof',
  'construction',
  'diagram',
  'image',
]);

export const questionImportItemSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  prompt: z.string().trim().min(3, 'Question prompt is required'),
  description: z.string().trim().optional().default(''),
  kind: questionKindEnum,
  options: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        text: z.string().min(1),
      })
    )
    .optional()
    .default([]),
  answer: z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]).optional(),
  marks: z.coerce.number().positive('Marks must be greater than 0').max(100),
  position: z.coerce.number().int().positive().optional(),
  math_notation: z.string().optional().default(''),
  diagram_svg: z.string().nullable().optional(),
  image_url: z.string().nullable().optional(),
  explanation: z.string().optional().default(''),
  rubric: z.string().optional().default(''),
  partial_marks_enabled: z.boolean().optional().default(false),
  numerical_tolerance: z.coerce.number().min(0).optional().default(0),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  subject_tag: z.string().optional().default('Geometry'),
  chapter_tag: z.string().optional().default(''),
  reference_solution: z.string().optional().default(''),
});

export const bulkQuestionImportSchema = z.object({
  schema_version: z.string().optional(),
  questions: z.array(questionImportItemSchema).min(1, 'At least one question is required'),
});
