## BigQuery Remote Function: `nl_to_sql` — Minimal Example

### What this gives you
- Keep assistance fully inside BigQuery Studio and SQL.
- Convert natural language to SQL via a Remote Function, then run it with `EXECUTE IMMEDIATE`.

### High-level flow
```
(question, optional schema summary) → BigQuery Remote Function → Vertex AI (Gemini) → SQL → EXECUTE IMMEDIATE
```

---

### Prerequisites
- GCP APIs enabled: BigQuery, Cloud Functions (or Cloud Run for 2nd gen), Vertex AI.
- Service account with:
  - `roles/bigquery.user`
  - `roles/run.invoker` (or `roles/cloudfunctions.invoker`)
  - `roles/aiplatform.user`
- Region alignment: keep Vertex AI, function, and BigQuery connection in compatible regions (e.g., `us-central1`).

---

### 1) Cloud Function (HTTP) — Node.js (2nd gen)
Create `index.js`:
```javascript
// Minimal HTTP handler returning a BigQuery Remote Function-compatible response.
// Request payload shape: { calls: [[question, schemaText]] }

const { VertexAI } = require('@google-cloud/vertexai');

const LOCATION = process.env.VERTEX_LOCATION || 'us-central1';
const MODEL_ID = process.env.VERTEX_MODEL_ID || 'gemini-1.5-flash';

exports.nlToSql = async (req, res) => {
  try {
    const calls = req.body?.calls;
    if (!Array.isArray(calls) || calls.length === 0) {
      return res.status(400).json({ errorMessage: 'Invalid request: missing calls' });
    }

    const [question, schemaText] = calls[0];

    const vertexAI = new VertexAI({ project: process.env.GCP_PROJECT, location: LOCATION });
    const model = vertexAI.getGenerativeModel({ model: MODEL_ID });

    const prompt = `
Convert the user question to BigQuery Standard SQL only. Do not include markdown fences.
Use fully-qualified table names if possible. If ambiguous, propose a safe default with LIMIT.

Schema (may be partial):
${schemaText || '(not provided)'}

Question: ${question}

Return ONLY SQL.
`;

    const result = await model.generateContent({ contents: [{ role: 'user', parts: [{ text: prompt }] }] });
    const text = result?.response?.candidates?.[0]?.content?.parts?.[0]?.text || '';

    // Basic cleanup: strip accidental code fences or prefixes
    const sql = text
      .replace(/^```sql\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```\s*$/i, '')
      .replace(/^SQL:\s*/i, '')
      .trim();

    return res.json({ replies: [sql] });
  } catch (e) {
    return res.status(200).json({ errorMessage: e.message, replies: ['SELECT 1'] });
  }
};
```

Create `package.json`:
```json
{
  "name": "nl-to-sql-remote-function",
  "version": "1.0.0",
  "main": "index.js",
  "license": "Apache-2.0",
  "dependencies": {
    "@google-cloud/vertexai": "^1.7.0"
  }
}
```

Deploy (2nd gen example):
```bash
gcloud functions deploy nlToSql \
  --gen2 \
  --region=us-central1 \
  --runtime=nodejs20 \
  --entry-point=nlToSql \
  --trigger-http \
  --allow-unauthenticated=false
```
Grant the BigQuery connection service account (later) the invoker role for this function.

---

### 2) BigQuery connection and Remote Function
Create a connection (replace `PROJECT_ID`, `REGION`):
```sql
CREATE OR REPLACE CONNECTION `REGION`.nl_to_sql_conn;
```

Create the Remote Function (replace placeholders):
```sql
CREATE OR REPLACE FUNCTION `PROJECT_ID.DATASET.nl_to_sql`(
  question STRING,
  schema   STRING
) RETURNS STRING
REMOTE WITH CONNECTION `PROJECT_ID.REGION.nl_to_sql_conn`
OPTIONS (
  endpoint = 'https://REGION-PROJECT_ID.cloudfunctions.net/nlToSql',
  max_batching_rows = 1
);
```

Grant the connection’s service account permission to invoke the function:
```bash
# Find the connection service account
bq show --connection --location=REGION PROJECT_ID.REGION.nl_to_sql_conn
# Then grant run/functions invoker to that SA on your function
gcloud functions add-invoker-policy-binding nlToSql \
  --region=us-central1 \
  --member=serviceAccount:CONNECTION_SA@PROJECT_ID.iam.gserviceaccount.com
```

---

### 3) Studio usage pattern (script cell)
```sql
DECLARE generated_sql STRING;
DECLARE schema_info STRING;

-- Optional: build a compact schema summary
SET schema_info = (
  SELECT STRING_AGG(
    FORMAT("%s.%s (%s)", table_name, column_name, data_type), '\n'
  )
  FROM `PROJECT_ID.DATASET.INFORMATION_SCHEMA.COLUMN_FIELD_PATHS`
);

-- Get SQL from the Remote Function
SET generated_sql = `PROJECT_ID.DATASET.nl_to_sql`(
  'Show top 10 customers by total revenue last 90 days',
  schema_info
);

-- Inspect before running if desired
SELECT generated_sql;

-- Execute
EXECUTE IMMEDIATE generated_sql;
```

---

### Guardrails & tips
- Keep prompts short; always ask the model for BigQuery Standard SQL only.
- Enforce limits (e.g., `LIMIT 1000`) and avoid `SELECT *` in early iterations.
- Consider adding a validator step (regexes for disallowed ops) before `EXECUTE IMMEDIATE`.
- Cache frequent schema summaries in a table to reduce overhead.

### References
- BigQuery Remote Functions: https://cloud.google.com/bigquery/docs/remote-functions
- Vertex AI (Gemini) overview: https://cloud.google.com/vertex-ai/docs/generative-ai/learn/overview
- BigQuery Information Schema: https://cloud.google.com/bigquery/docs/information-schema-intro
