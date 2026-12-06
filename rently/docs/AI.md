# AI integration

## Flow

1. Owner uploads real photos (step 1).
2. `analyzeListingPhotos` (service) downloads up to 4 original photos from storage as data URLs (works for private/local storage).
3. If no category is chosen, the provider predicts one from the active category list.
4. The category's `schema_definition` is loaded and the provider is asked only for fields marked `"ai": "visual"`.
5. The raw JSON goes through `sanitizeDraft()` (`src/lib/ai/schema.ts`), which:
   - validates with Zod; malformed output yields an empty draft and a note, never a guess,
   - drops unknown categories/attributes and values outside select options,
   - forces every `"ai": "never"` field (sizes, measurements, armour condition, accident history, safety, service records...) to `null` with `low` confidence,
   - keeps brand only at medium/high confidence and model only at high confidence,
   - builds `missing_fields` and owner `questions` (required first) from the schema's `question` texts,
   - always sets `owner_confirmation_required: true`.
6. Non-null suggestions are stored in `product_attributes` as `source='ai'`, `verification_status='ai_suggested'` (hidden from the public).
7. The owner reviews everything on the details step, with "AI suggested" badges and an explicit confirmation checkbox. Saving marks all fields `owner_confirmed`. Publishing is blocked while any `ai_suggested` value remains (`listingReadiness`).
8. Descriptions are generated only from owner-confirmed, non-private facts; the owner edits before saving.

Visible defects detected by AI are offered as one-click additions to the condition disclosure, never applied automatically. AI-generated imagery is never used: listings show the owner's original photos as primary evidence.

## Providers

`src/lib/ai/provider.ts` defines `AIProvider` (`analyzeProduct`, `generateDescription`).

| Provider | Selected when | Behaviour |
| --- | --- | --- |
| `OpenAIProvider` | `AI_PROVIDER=openai` and `OPENAI_API_KEY` set | Chat Completions with image inputs and `response_format: json_object`; models via `OPENAI_VISION_MODEL` / `OPENAI_TEXT_MODEL`; any OpenAI-compatible endpoint via `OPENAI_BASE_URL` (e.g. Azure OpenAI gateway). 60 s timeout. |
| `MockAIProvider` | default | Does not inspect images. Returns an all-null draft; the UI shows "AI not configured in this environment". Descriptions are a plain template from confirmed facts. |

To add a provider (e.g. Gemini, a self-hosted VLM), implement the interface and register it in `getAIProvider()`. The sanitiser applies regardless of provider.

## Adding a category

Admins edit categories at `/admin/categories` (JSON schema editor). Field definition:

```json
{ "key": "label_size", "label": "Labelled size", "type": "text", "required": true,
  "ai": "never", "visibility": "public", "group": "Fit", "question": "What size is printed on the label?" }
```

Types: `text, textarea, number, select, multiselect, boolean, date`. `visibility: "private"` hides a field from renters (e.g. registration numbers). No code or migration is needed.

## Tests

`tests/ai-schema.test.ts` covers: sizes/measurements/safety never kept, question generation, low-confidence brand/model dropped, invalid select values rejected, malformed output handled.
