# Gemini Prompt Debugging and Monitoring Guide

## Where Gemini "Thinks" and Generates SQL

### 1. **Main Entry Point**: `server.js` (lines 95-97)
```javascript
if (llmProvider === 'gemini' && geminiService) {
  selectedService = 'Gemini';
  sqlGeneration = await geminiService.generateSQL(question);
}
```

### 2. **Gemini Service**: `src/services/gemini.js`

#### A. **Prompt Construction** (lines 213-241)
This is where Gemini receives its "thinking instructions":

```javascript
buildPrompt(question, schemaContext) {
  return `
You are a SQL expert assistant. Convert the following natural language question into a BigQuery SQL query.

${schemaContext}

Instructions:
1. Generate ONLY valid BigQuery SQL (Standard SQL, not Legacy SQL)
2. Use fully qualified table names: \`${this.projectId}.${process.env.BIGQUERY_DATASET_ID}.table_name\`
3. Use proper table aliases for readability
4. Include appropriate WHERE clauses for filtering
5. Use proper date functions for date-related queries
6. Include ORDER BY when appropriate for better results
7. Use LIMIT when the question asks for "top", "first", "last", etc.
8. Provide a brief explanation of what the query does
9. DO NOT wrap the SQL in markdown code blocks
10. Return ONLY the SQL query and explanation in the specified format

Question: "${question}"

Please respond in the following format (NO markdown code blocks):
SQL: [your SQL query here]
EXPLANATION: [brief explanation of what the query does]

Example:
SQL: SELECT region, SUM(amount) as total_sales FROM \`${this.projectId}.${process.env.BIGQUERY_DATASET_ID}.sales\` WHERE sale_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 90 DAY) GROUP BY region ORDER BY total_sales DESC
EXPLANATION: This query calculates total sales by region for the last 90 days, ordered by sales amount descending.
`;
}
```

#### B. **API Call to Gemini** (lines 76-120)
This is where Gemini actually "thinks" and generates the response:

```javascript
async callGeminiAPI(prompt) {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.modelId}:generateContent?key=${this.apiKey}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt  // <-- This is the full prompt sent to Gemini
          }]
        }],
        generationConfig: {
          temperature: 0.1,        // How creative Gemini should be (0.1 = very focused)
          maxOutputTokens: 1024,   // Maximum response length
          topP: 0.8,              // Nucleus sampling parameter
          topK: 40                // Top-k sampling parameter
        }
      }),
      timeout: 30000
    });
```

#### C. **Response Processing** (lines 130-180)
This is where Gemini's "thinking" is parsed and converted to executable SQL:

```javascript
parseResponse(response) {
  try {
    console.log('Raw LLM response:', response);  // <-- See Gemini's raw thinking here

    // Extract SQL from various response formats
    const codeBlockMatch = response.match(/```sql\s*([\s\S]+?)\s*```/i);
    if (codeBlockMatch) {
      const sql = codeBlockMatch[1].trim();
      console.log('Extracted SQL from code block:', sql);
      return {
        sql: sql,
        explanation: 'Generated SQL query from code block'
      };
    }
    // ... more parsing logic
  }
}
```

## How to Monitor Gemini's "Thinking" Process

### 1. **Enable Debug Logging**
The system already logs Gemini's thinking process. Look for these console outputs:

```bash
# When you run a query, you'll see:
[Gemini] Generating SQL for question: "Show me sales in the North East region"
[Gemini] Raw response: SQL: SELECT * FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.sales` WHERE region = 'North East'
EXPLANATION: This query retrieves all sales records where the region is 'North East'.
[Gemini] Generated SQL: SELECT * FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.sales` WHERE region = 'North East'
```

### 2. **View the Complete Prompt**
To see exactly what prompt is sent to Gemini, add this debug line in `buildPrompt()`:

```javascript
buildPrompt(question, schemaContext) {
  const prompt = `...`; // your prompt here
  console.log('=== GEMINI PROMPT DEBUG ===');
  console.log('Full prompt sent to Gemini:');
  console.log(prompt);
  console.log('=== END PROMPT DEBUG ===');
  return prompt;
}
```

### 3. **Monitor API Calls**
To see the exact API request/response, add logging in `callGeminiAPI()`:

```javascript
async callGeminiAPI(prompt) {
  console.log('=== GEMINI API REQUEST ===');
  console.log('Model:', this.modelId);
  console.log('Temperature:', 0.1);
  console.log('Max Tokens:', 1024);
  console.log('Prompt Length:', prompt.length);
  console.log('=== END API REQUEST ===');
  
  const response = await fetch(/* ... */);
  
  console.log('=== GEMINI API RESPONSE ===');
  console.log('Status:', response.status);
  console.log('Response Headers:', response.headers);
  console.log('=== END API RESPONSE ===');
}
```

## Data Flow Visualization

```
User Question: "Show me sales in North East"
         ↓
    server.js (line 95-97)
         ↓
    geminiService.generateSQL(question)
         ↓
    buildPrompt(question, schemaContext)  ← PROMPT CONSTRUCTION
         ↓
    callGeminiAPI(prompt)  ← GEMINI "THINKS" HERE
         ↓
    parseResponse(response)  ← RESPONSE PARSING
         ↓
    fixTableNames(sql)  ← SQL POST-PROCESSING
         ↓
    BigQuery Execution
         ↓
    Results to User
```

## Key Files for Gemini Integration

1. **`src/services/gemini.js`** - Complete Gemini integration
   - `buildPrompt()` - Constructs the prompt sent to Gemini
   - `callGeminiAPI()` - Makes the actual API call
   - `parseResponse()` - Processes Gemini's response
   - `fixTableNames()` - Post-processes the SQL

2. **`server.js`** - Main orchestration
   - Lines 95-97: Gemini service selection
   - Lines 164-175: Query logging with LLM provider

3. **`.env`** - Configuration
   - `GEMINI_API_KEY` - Your Gemini API key
   - `GEMINI_MODEL_ID` - Model to use (default: gemini-1.5-flash)

## Training Opportunities

### 1. **Prompt Engineering**
- Modify `buildPrompt()` to add more examples
- Add domain-specific instructions
- Implement few-shot learning with examples

### 2. **Response Processing**
- Improve `parseResponse()` for edge cases
- Add SQL validation before execution
- Implement query optimization suggestions

### 3. **Feedback Loop**
- Log user corrections to improve prompts
- Track query success rates by type
- Implement A/B testing for different prompt strategies

## Example: Complete Gemini Thinking Process

When you ask: **"Show me the top 3 products by sales"**

1. **Prompt Sent to Gemini**:
```
You are a SQL expert assistant. Convert the following natural language question into a BigQuery SQL query.

Database Schema:
- Table: sales
  - id (INTEGER): Unique identifier
  - region (STRING): Geographic region
  - product (STRING): Product name
  - amount (FLOAT): Sale amount
  - quantity (INTEGER): Quantity sold
  - sale_date (DATE): Date of sale
  - customer_id (STRING): Customer identifier

Instructions:
1. Generate ONLY valid BigQuery SQL (Standard SQL, not Legacy SQL)
2. Use fully qualified table names: `carbide-bonsai-452119-q1.local_llm_poc_dataset.table_name`
3. Use proper table aliases for readability
4. Include appropriate WHERE clauses for filtering
5. Use proper date functions for date-related queries
6. Include ORDER BY when appropriate for better results
7. Use LIMIT when the question asks for "top", "first", "last", etc.
8. Provide a brief explanation of what the query does
9. DO NOT wrap the SQL in markdown code blocks
10. Return ONLY the SQL query and explanation in the specified format

Question: "Show me the top 3 products by sales"

Please respond in the following format (NO markdown code blocks):
SQL: [your SQL query here]
EXPLANATION: [brief explanation of what the query does]

Example:
SQL: SELECT region, SUM(amount) as total_sales FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.sales` WHERE sale_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 90 DAY) GROUP BY region ORDER BY total_sales DESC
EXPLANATION: This query calculates total sales by region for the last 90 days, ordered by sales amount descending.
```

2. **Gemini's Response**:
```
SQL: SELECT product, SUM(amount) as total_sales FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.sales` GROUP BY product ORDER BY total_sales DESC LIMIT 3
EXPLANATION: This query calculates total sales by product, groups by product, and returns the top 3 products by sales amount.
```

3. **Final SQL Executed**:
```sql
SELECT product, SUM(amount) as total_sales 
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.sales` 
GROUP BY product 
ORDER BY total_sales DESC 
LIMIT 3
```

This documentation shows you exactly where Gemini "thinks" and how you can monitor, debug, and improve the process!
