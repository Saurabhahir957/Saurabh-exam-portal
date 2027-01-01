# Evaluation & Grading Architecture

## Automatic Objective Evaluation
Evaluated server-side (`submit_and_evaluate_attempt` & `src/services/evaluationEngine.ts`):
- Single-answer MCQ, Multiple-answer MCQ (with optional partial marks), True/False, Fill in the Blank (with alternative accepted answers), Numerical (with configurable `±` tolerance), Match-the-Following, and optional negative marking.
- Awarded marks are strictly clamped between `[0, question.marks]` (or `[-negative, question.marks]`).

## Deterministic Geometry Evaluation (`src/geometry/geometryEvaluator.ts`)
Verifies structured `ConstructionScene` JSON against required point counts, segment lengths (`±` tolerance in cm), circle/arc radii, triangles, and perpendicularity relationships, routing ambiguous or handwritten submissions to faculty review.

## AI-Assisted Proof & Handwritten Checking (`supabase/functions/ai-assist-grade`)
- Strips student PII and wraps student text in `<student_answer>` tags to defend against prompt injection.
- Never fabricates marks when no AI provider key is configured; routes to manual faculty review.
- Low-confidence AI assessments (`< 0.85`) require authorized human review.
