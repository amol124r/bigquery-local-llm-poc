#!/usr/bin/env node

/**
 * Debug script to monitor Gemini's thinking process
 * This script shows you exactly what prompt is sent to Gemini and how it responds
 */

const fetch = require('node-fetch');
require('dotenv').config();

class GeminiDebugger {
  constructor() {
    this.apiKey = process.env.GEMINI_API_KEY;
    this.modelId = process.env.GEMINI_MODEL_ID || 'gemini-1.5-flash';
    this.projectId = process.env.GOOGLE_CLOUD_PROJECT_ID;
    this.datasetId = process.env.BIGQUERY_DATASET_ID;
  }

  async debugQuery(question) {
    console.log('🔍 DEBUGGING GEMINI THINKING PROCESS');
    console.log('=====================================\n');

    // Step 1: Show the question
    console.log('📝 USER QUESTION:');
    console.log(`"${question}"\n`);

    // Step 2: Build and show the prompt
    const prompt = this.buildPrompt(question);
    console.log('🧠 PROMPT SENT TO GEMINI:');
    console.log('=' .repeat(50));
    console.log(prompt);
    console.log('=' .repeat(50));
    console.log(`Prompt length: ${prompt.length} characters\n`);

    // Step 3: Show API configuration
    console.log('⚙️  GEMINI API CONFIGURATION:');
    console.log(`Model: ${this.modelId}`);
    console.log(`Temperature: 0.1 (low = focused, high = creative)`);
    console.log(`Max Output Tokens: 1024`);
    console.log(`Top-P: 0.8`);
    console.log(`Top-K: 40\n`);

    // Step 4: Make the API call
    console.log('🚀 CALLING GEMINI API...');
    const startTime = Date.now();
    
    try {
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
            temperature: 0.1,
            maxOutputTokens: 1024,
            topP: 0.8,
            topK: 40
          }
        }),
        timeout: 30000
      });

      const responseTime = Date.now() - startTime;
      console.log(`✅ API call completed in ${responseTime}ms\n`);

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP error! status: ${response.status}, message: ${JSON.stringify(errorData)}`);
      }

      const data = await response.json();

      if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
        const rawResponse = data.candidates[0].content.parts[0].text;
        
        // Step 5: Show Gemini's raw response
        console.log('🤖 GEMINI RAW RESPONSE:');
        console.log('=' .repeat(50));
        console.log(rawResponse);
        console.log('=' .repeat(50));
        console.log(`Response length: ${rawResponse.length} characters\n`);

        // Step 6: Parse the response
        const parsedResult = this.parseResponse(rawResponse);
        console.log('🔧 PARSED RESULT:');
        console.log(`SQL: ${parsedResult.sql}`);
        console.log(`Explanation: ${parsedResult.explanation}\n`);

        // Step 7: Show post-processing
        const fixedSQL = this.fixTableNames(parsedResult.sql);
        console.log('🛠️  POST-PROCESSED SQL:');
        console.log('=' .repeat(50));
        console.log(fixedSQL);
        console.log('=' .repeat(50));

        return {
          success: true,
          sql: fixedSQL,
          explanation: parsedResult.explanation,
          rawResponse: rawResponse,
          responseTime: responseTime
        };

      } else {
        throw new Error('Invalid response format from Gemini API');
      }

    } catch (error) {
      console.log(`❌ ERROR: ${error.message}\n`);
      return {
        success: false,
        error: error.message
      };
    }
  }

  buildPrompt(question) {
    const schemaContext = `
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

    return `You are a SQL expert assistant. Convert the following natural language question into a BigQuery SQL query.

${schemaContext}

Instructions:
1. Generate ONLY valid BigQuery SQL (Standard SQL, not Legacy SQL)
2. Use fully qualified table names: \`${this.projectId}.${this.datasetId}.table_name\`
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
SQL: SELECT region, SUM(amount) as total_sales FROM \`${this.projectId}.${this.datasetId}.sales\` WHERE sale_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 90 DAY) GROUP BY region ORDER BY total_sales DESC
EXPLANATION: This query calculates total sales by region for the last 90 days, ordered by sales amount descending.`;
  }

  parseResponse(response) {
    try {
      // First try to extract SQL from code blocks
      const codeBlockMatch = response.match(/```sql\s*([\s\S]+?)\s*```/i);
      if (codeBlockMatch) {
        const sql = codeBlockMatch[1].trim();
        return {
          sql: sql,
          explanation: 'Generated SQL query from code block'
        };
      }

      // Try to extract SQL from code blocks without language specification
      const genericCodeBlockMatch = response.match(/```\s*([\s\S]+?)\s*```/);
      if (genericCodeBlockMatch) {
        const sql = genericCodeBlockMatch[1].trim();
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

  fixTableNames(sql) {
    const projectId = this.projectId;
    const datasetId = this.datasetId;
    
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
}

// Main execution
async function main() {
  const question = process.argv[2] || "Show me the top 3 products by total sales amount";
  
  if (!process.env.GEMINI_API_KEY) {
    console.error('❌ GEMINI_API_KEY not found in environment variables');
    console.log('Please set your Gemini API key in the .env file');
    process.exit(1);
  }

  const geminiDebugger = new GeminiDebugger();
  const result = await geminiDebugger.debugQuery(question);

  if (result.success) {
    console.log('\n✅ DEBUG COMPLETE - Gemini thinking process analyzed!');
  } else {
    console.log('\n❌ DEBUG FAILED - Check the error above');
  }
}

// Run the script
if (require.main === module) {
  main().catch(console.error);
}

module.exports = GeminiDebugger;
