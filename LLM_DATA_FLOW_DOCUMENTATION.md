# LLM Data Flow and Prompt Engineering Documentation

## Overview
This document explains how the POC leverages Large Language Models (LLMs) to convert natural language questions into BigQuery SQL queries. It covers the complete data flow, prompt engineering strategies, and areas for improvement.

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [Data Flow Process](#data-flow-process)
3. [LLM Integration Points](#llm-integration-points)
4. [Prompt Engineering Strategy](#prompt-engineering-strategy)
5. [Code Locations](#code-locations)
6. [Training and Improvement Opportunities](#training-and-improvement-opportunities)
7. [Debugging and Monitoring](#debugging-and-monitoring)

## Architecture Overview

```
User Question → LLM Service → SQL Generation → BigQuery Execution → Results
     ↓              ↓              ↓              ↓              ↓
  Frontend → Prompt Builder → API Call → Query Parser → Response
     ↓              ↓              ↓              ↓              ↓
  History ← Logger Service ← Metadata ← Execution ← Results
```

## Data Flow Process

### 1. User Input Processing
**Location**: `server.js` (lines 91-115)
```javascript
// Step 1: Generate SQL using selected LLM provider
let sqlGeneration;
let selectedService;

if (llmProvider === 'gemini' && geminiService) {
  selectedService = 'Gemini';
  sqlGeneration = await geminiService.generateSQL(question);
} else if (llmProvider === 'local' && localLLMService) {
  selectedService = 'Local LLM';
  sqlGeneration = await localLLMService.generateSQL(question);
}
```

### 2. LLM Service Selection
**Available Services**:
- **Gemini Service**: `src/services/gemini.js`
- **Local LLM Service**: `src/services/localLLM.js`

### 3. Prompt Construction
**Location**: `src/services/gemini.js` (lines 213-241)

The prompt is built with the following components:

#### A. Schema Context
**Location**: `src/services/gemini.js` (lines 247-280)
```javascript
async getSchemaContext() {
  return `
Database Schema:
- Table: sales
  - id (INTEGER): Unique identifier
  - region (STRING): Geographic region
  - product (STRING): Product name
  - amount (FLOAT): Sale amount
  - quantity (INTEGER): Quantity sold
  - sale_date (DATE): Date of sale
  - customer_id (STRING): Customer identifier

- Table: customers
  - customer_id (STRING): Unique customer identifier
  - name (STRING): Customer name
  - email (STRING): Customer email
  - region (STRING): Customer region
  - registration_date (DATE): Registration date
`;
}
```

#### B. Prompt Template
**Location**: `src/services/gemini.js` (lines 214-240)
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

### 4. LLM API Call
**Location**: `src/services/gemini.js` (lines 76-120)

#### Gemini API Configuration
```javascript
const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${this.modelId}:generateContent?key=${this.apiKey}`, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    contents: [{
      parts: [{
        text: prompt
      }]
    }],
    generationConfig: {
      temperature: 0.1,        // Low temperature for consistent SQL
      maxOutputTokens: 1024,   // Limit response length
      topP: 0.8,              // Nucleus sampling
      topK: 40                // Top-k sampling
    }
  }),
  timeout: 30000 // 30 second timeout
});
```

### 5. Response Parsing
**Location**: `src/services/gemini.js` (lines 130-180)

The LLM response is parsed to extract SQL and explanation:

```javascript
parseResponse(response) {
  try {
    console.log('Raw LLM response:', response);

    // First try to extract SQL from code blocks (most common format)
    const codeBlockMatch = response.match(/```sql\s*([\s\S]+?)\s*```/i);
    if (codeBlockMatch) {
      const sql = codeBlockMatch[1].trim();
      console.log('Extracted SQL from code block:', sql);
      return {
        sql: sql,
        explanation: 'Generated SQL query from code block'
      };
    }

    // Look for SQL: and EXPLANATION: patterns
    const sqlMatch = response.match(/SQL:\s*([\s\S]+?)(?=EXPLANATION:|$)/i);
    const explanationMatch = response.match(/EXPLANATION:\s*([\s\S]+?)$/i);

    if (sqlMatch) {
      const sql = sqlMatch[1].trim();
      console.log('Extracted SQL from SQL: pattern:', sql);
      return {
        sql: sql,
        explanation: explanationMatch ? explanationMatch[1].trim() : 'Generated SQL query'
      };
    }

    // Last resort: clean up the response and use as SQL
    let cleanedSQL = response.trim();
    cleanedSQL = cleanedSQL.replace(/^```sql\s*/i, '');
    cleanedSQL = cleanedSQL.replace(/^```\s*/, '');
    cleanedSQL = cleanedSQL.replace(/\s*```$/, '');
    cleanedSQL = cleanedSQL.replace(/^SQL:\s*/i, '');

    console.log('Using cleaned response as SQL:', cleanedSQL);
    return {
      sql: cleanedSQL,
      explanation: 'Generated SQL query'
    };
  } catch (error) {
    console.error('Error parsing LLM response:', error);
    return {
      sql: response.trim(),
      explanation: 'Generated SQL query'
    };
  }
}
```

### 6. SQL Post-Processing
**Location**: `src/services/gemini.js` (lines 185-205)

The generated SQL is post-processed to ensure proper table qualification:

```javascript
fixTableNames(sql) {
  const projectId = this.projectId;
  const datasetId = process.env.BIGQUERY_DATASET_ID;
  
  let fixedSQL = sql
    .replace(/\bFROM\s+sales\b/gi, `FROM \`${projectId}.${datasetId}.sales\``)
    .replace(/\bFROM\s+customers\b/gi, `FROM \`${projectId}.${datasetId}.customers\``)
    .replace(/\bJOIN\s+sales\b/gi, `JOIN \`${projectId}.${datasetId}.sales\``)
    .replace(/\bJOIN\s+customers\b/gi, `JOIN \`${projectId}.${datasetId}.customers\``)
    .replace(/\bUPDATE\s+sales\b/gi, `UPDATE \`${projectId}.${datasetId}.sales\``)
    .replace(/\bUPDATE\s+customers\b/gi, `UPDATE \`${projectId}.${datasetId}.customers\``)
    .replace(/\bINSERT\s+INTO\s+sales\b/gi, `INSERT INTO \`${projectId}.${datasetId}.sales\``)
    .replace(/\bINSERT\s+INTO\s+customers\b/gi, `INSERT INTO \`${projectId}.${datasetId}.customers\``);
  
  return fixedSQL;
}
```

### 7. BigQuery Execution
**Location**: `src/services/bigquery.js`

The generated SQL is executed against BigQuery, and results are returned to the user.

## LLM Integration Points

### 1. Gemini Integration
- **API**: Google's Generative Language API
- **Model**: `gemini-1.5-flash` (configurable)
- **Endpoint**: `https://generativelanguage.googleapis.com/v1beta/models/{modelId}:generateContent`
- **Authentication**: API Key based

### 2. Local LLM Integration
- **API**: Custom local server
- **Model**: `meta-llama-3.1-8b-instruct` (configurable)
- **Endpoint**: `http://10.168.168.94:3003/v1/chat/completions`
- **Authentication**: None (local network)

## Prompt Engineering Strategy

### Current Prompt Structure
1. **Role Definition**: "You are a SQL expert assistant"
2. **Task Description**: "Convert natural language to BigQuery SQL"
3. **Schema Context**: Database structure and field descriptions
4. **Instructions**: 10 specific rules for SQL generation
5. **Format Requirements**: Structured output format
6. **Example**: Concrete example with expected output

### Prompt Optimization Opportunities

#### 1. Few-Shot Learning
Add more examples to improve SQL generation:

```javascript
const examples = `
Examples:

Question: "Show me sales in the North East region"
SQL: SELECT * FROM \`${this.projectId}.${process.env.BIGQUERY_DATASET_ID}.sales\` WHERE region = 'North East'
EXPLANATION: This query retrieves all sales records where the region is 'North East'.

Question: "What are the top 3 products by total sales?"
SQL: SELECT product, SUM(amount) as total_sales FROM \`${this.projectId}.${process.env.BIGQUERY_DATASET_ID}.sales\` GROUP BY product ORDER BY total_sales DESC LIMIT 3
EXPLANATION: This query calculates total sales by product, groups by product, and returns the top 3 products by sales amount.

Question: "How many customers registered last month?"
SQL: SELECT COUNT(*) as customer_count FROM \`${this.projectId}.${process.env.BIGQUERY_DATASET_ID}.customers\` WHERE registration_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 1 MONTH)
EXPLANATION: This query counts customers who registered in the last month using date functions.
`;
```

#### 2. Chain-of-Thought Prompting
Add reasoning steps to improve complex query generation:

```javascript
const chainOfThought = `
Think step by step:
1. Identify the main entities (tables) needed
2. Determine the required fields and aggregations
3. Apply appropriate filters and conditions
4. Add sorting and limiting as needed
5. Ensure proper table joins if multiple tables are involved
`;
```

#### 3. Error Handling Prompts
Add specific instructions for common error scenarios:

```javascript
const errorHandling = `
Common mistakes to avoid:
- Don't use Legacy SQL syntax
- Always use fully qualified table names
- Use proper BigQuery date functions
- Handle NULL values appropriately
- Use appropriate data types for comparisons
`;
```

## Code Locations

### Core Files
- **Main Server**: `server.js` (lines 91-115) - LLM selection and orchestration
- **Gemini Service**: `src/services/gemini.js` - Complete Gemini integration
- **Local LLM Service**: `src/services/localLLM.js` - Local LLM integration
- **BigQuery Service**: `src/services/bigquery.js` - SQL execution
- **Logger Service**: `src/services/logger.js` - Query logging and history

### Key Methods
- **Prompt Building**: `src/services/gemini.js:buildPrompt()`
- **API Calling**: `src/services/gemini.js:callGeminiAPI()`
- **Response Parsing**: `src/services/gemini.js:parseResponse()`
- **SQL Post-Processing**: `src/services/gemini.js:fixTableNames()`

## Training and Improvement Opportunities

### 1. Prompt Engineering
- **Add more examples** for different query types
- **Implement chain-of-thought** prompting for complex queries
- **Add domain-specific** instructions for your data
- **Include error handling** patterns in prompts

### 2. Response Processing
- **Improve parsing** for edge cases
- **Add SQL validation** before execution
- **Implement query optimization** suggestions
- **Add query explanation** generation

### 3. Feedback Loop
- **Log user corrections** to improve prompts
- **Track query success rates** by type
- **Implement A/B testing** for different prompt strategies
- **Collect user feedback** on generated SQL

### 4. Model Fine-tuning
- **Collect high-quality** query pairs
- **Fine-tune models** on your specific domain
- **Implement custom** model training
- **Use reinforcement learning** from human feedback

## Debugging and Monitoring

### Console Logs
The system provides detailed logging at each step:

```javascript
console.log(`[Gemini] Generating SQL for question: "${question}"`);
console.log(`[Gemini] Raw response:`, response);
console.log(`[Gemini] Generated SQL: ${fixedSQL}`);
```

### Query History
All queries are logged with:
- Original question
- Generated SQL
- LLM provider used
- Execution time and cost
- Success/failure status

### Monitoring Queries
```sql
-- View all queries by LLM provider
SELECT 
  llm_provider,
  COUNT(*) as query_count,
  AVG(execution_time_ms) as avg_execution_time,
  SUM(cost_usd) as total_cost
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`
GROUP BY llm_provider;

-- View failed queries for debugging
SELECT 
  question,
  sql,
  error,
  llm_provider,
  timestamp
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`
WHERE success = false
ORDER BY timestamp DESC;
```

## Next Steps for Improvement

1. **Implement prompt versioning** to track improvements
2. **Add query complexity scoring** to identify difficult cases
3. **Create query templates** for common patterns
4. **Implement user feedback** collection
5. **Add query performance** analysis
6. **Create automated testing** for prompt changes

This documentation provides a complete understanding of how LLMs are leveraged in the POC and serves as a foundation for future improvements and training initiatives.
