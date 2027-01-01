# Database Schema & Migration Reference

## Existing Compatible Tables (Non-Destructively Extended)
- `public.exams`: Extended with `subject`, `board`, `class_level`, `exam_code`, `total_marks`, `passing_marks`, `max_attempts`, randomization flags, integrity settings, `result_release_mode`, `version`, `instructions`.
- `public.questions`: Extended `questions_kind_check` to support all 11 question types (`mcq`, `multiple_mcq`, `true_false`, `numeric`, `short_answer`, `long_answer`, `equation`, `proof`, `construction`, `diagram`, `image`), plus `rubric`, `explanation`, `numerical_tolerance`, `partial_marks_enabled`, `difficulty`, `subject_tag`, `chapter_tag`, `diagram_svg`.
- `public.answer_keys`: Extended with `tolerance`, `partial_rules`, `reference_solution`.
- `public.attempts`: Migrated unique constraint to `(exam_id, student_id, attempt_number)` to support multiple attempts safely; added `server_deadline_at`, `question_order`, `option_orders`, `status`, `integrity_warnings_count`.
- `public.responses`: Added `is_marked_for_review`, `is_answered`, `auto_marks`, `manual_marks`, `evaluator_comment`, `evaluated_by`, `evaluated_at`.
- `public.results`: Added `percentage`, `passed`, `correct_count`, `incorrect_count`, `unanswered_count`, `time_taken_seconds`, `evaluation_status`, `admin_feedback`.

## New Tables Added
- `public.profiles`
- `public.exam_versions`
- `public.construction_submissions`
- `public.integrity_events`
- `public.evaluation_records`
- `public.audit_logs`
- `public.api_rate_limits`
