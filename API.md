# Administrator API Reference

**Base Endpoint:** `https://ruwbpdinwehilieqpzdq.supabase.co/functions/v1/admin-exam-api`  
**OpenAPI Specification:** [`docs/openapi.yaml`](./docs/openapi.yaml)  
**JSON Import Template:** [`seeds/question-import-template.json`](./seeds/question-import-template.json)

## Authentication
Pass either:
- `Authorization: Bearer <admin-jwt-token>`
- `x-admin-api-key: <ADMIN_API_SECRET>`

## Supported Operations (`?action=<operation>`)
| Method | Action | Description |
| --- | --- | --- |
| `GET` | `list_exams` | List all examinations |
| `GET` | `get_submissions` | Retrieve student attempts/submissions |
| `GET` | `get_results` | Retrieve result records |
| `GET` | `get_stats` | Retrieve portal statistics |
| `POST` | `create_exam` | Create a new draft examination |
| `POST` | `update_exam` | Update examination metadata/settings |
| `POST` | `add_questions` | Add questions & answer keys |
| `POST` | `import_question_set` | Bulk import validated questions |
| `POST` | `update_question` | Update an existing question |
| `POST` | `publish_exam` | Snapshot version & publish examination |
| `POST` | `close_exam` | Close examination to new attempts |

> **Note:** ChatGPT Actions integration is ready for configuration once the Edge Function is deployed to Supabase with `ADMIN_API_SECRET` set (see `SUPABASE-HANDOVER.md`).
