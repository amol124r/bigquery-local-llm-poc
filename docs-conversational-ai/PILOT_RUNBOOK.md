## Conversational AI in BigQuery Studio — Pilot Runbook

### Scope
- Audience: data analysts and BI power users
- Surface: BigQuery Studio with Gemini enabled
- Datasets: 1–2 candidate domains (e.g., sales, customers)

### Success Criteria (define up front)
- ≥75% NL→SQL acceptance rate (accepted with ≤1 edit)
- Median time-to-first-insight ≤ 3 minutes
- Average query cost ≤ target (e.g., $0.02/query)
- Participant satisfaction ≥ 4/5

### Roles
- Product owner: defines use cases, success metrics
- Data engineering: schema descriptions, semantic views, guardrails
- Analytics lead: golden queries, acceptance testing
- Platform/SecOps: IAM/RLS/CLS, VPC-SC, audit

### Week-by-week plan (2–3 weeks)
- Week 1
  - Enable Gemini in BigQuery for pilot users
  - Add table/column descriptions; publish 2–3 semantic views
  - Define golden questions (15–20) and expected SQL
  - Baseline metrics dashboard (INFORMATION_SCHEMA + Cloud Logging)
- Week 2
  - Turn on BI Engine acceleration on target datasets
  - Enforce guardrails: RLS/CLS, dry-run, max-bytes-billed guidance
  - Run user sessions in Studio: Ask → preview SQL → run → refine → save named query/view
- Week 3 (optional)
  - Add Remote Function `nl_to_sql` for in‑SQL assistance
  - Review metrics, gather feedback, tune descriptions/views

### Guardrails
- Security: RLS for row scoping; CLS/policy tags for PII; least-privilege IAM
- Cost: dry-run estimates; Maximum bytes billed; partition pruning; avoid `SELECT *`; enforce `LIMIT`
- Reliability: materialized/semantic views for common tasks; documented fallbacks

### Operating procedures
- Golden queries library: store approved named queries/views
- Change control: new tables must include descriptions; semantic view catalog maintained
- Monitoring: success rate, edit rate, BI Engine hit rate, cost/query, latency

### Exit criteria → Enterprise adoption
- Metrics meet targets for 2 consecutive weeks
- Security/Compliance sign-off (RLS/CLS, VPC-SC/CMEK where required)
- Rollout plan ready (training, documentation, support)

### References
- Gemini Code Assist (BigQuery data insights): https://codeassist.google/products/business?hl=en
- BigQuery BI Engine: https://cloud.google.com/bi-engine/docs/introduction
- Row-level security: https://cloud.google.com/bigquery/docs/row-level-security-intro
- Column-level security: https://cloud.google.com/bigquery/docs/column-level-security-intro
- Remote Functions: https://cloud.google.com/bigquery/docs/remote-functions
