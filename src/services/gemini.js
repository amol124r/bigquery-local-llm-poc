const fetch = require('node-fetch');

class GeminiService {
  constructor() {
    this.projectId = process.env.GOOGLE_CLOUD_PROJECT_ID;
    this.apiKey = process.env.GEMINI_API_KEY;
    this.modelId = process.env.GEMINI_MODEL_ID || 'gemini-1.5-flash';
    
    if (!this.apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
  }

  /**
   * Generate SQL from natural language question using Gemini
   * @param {string} question - Natural language question
   * @returns {Object} - Result object with success flag, SQL, and explanation
   */
  async generateSQL(question) {
    try {
      console.log(`[Gemini] Generating SQL for question: "${question}"`);

      const schemaContext = await this.getSchemaContext();
      const prompt = this.buildPrompt(question, schemaContext);
      
      // Call Gemini API using the free API
      const response = await this.callGeminiAPI(prompt);
      
      console.log(`[Gemini] Raw response:`, response);
      
      // Parse the response
      const parsedResult = this.parseResponse(response);
      
      if (parsedResult.sql) {
        // Fix table names to use fully qualified names
        const fixedSQL = this.fixTableNames(parsedResult.sql);
        console.log(`[Gemini] Generated SQL: ${fixedSQL}`);
        return {
          success: true,
          data: {
            sql: fixedSQL,
            explanation: parsedResult.explanation
          }
        };
      } else {
        throw new Error('No SQL found in Gemini response');
      }

    } catch (error) {
      console.error('[Gemini] SQL generation error:', error);
      
      // Fallback to simple SQL generation
      try {
        const generatedSQL = this.generateSimpleSQL(question);
        return {
          success: true,
          data: {
            sql: generatedSQL.sql,
            explanation: generatedSQL.explanation
          }
        };
      } catch (fallbackError) {
        return {
          success: false,
          error: this.formatError(error)
        };
      }
    }
  }

  /**
   * Call the Gemini API using the free API
   * @param {string} prompt - The prompt to send to Gemini
   * @returns {string} - The Gemini response
   */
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
        timeout: 30000 // 30 second timeout
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`HTTP error! status: ${response.status}, message: ${JSON.stringify(errorData)}`);
      }

      const data = await response.json();
      
      if (data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) {
        return data.candidates[0].content.parts[0].text;
      } else {
        throw new Error('Invalid response format from Gemini API');
      }
    } catch (error) {
      console.error('[Gemini] API error:', error);
      throw new Error(`Failed to call Gemini API: ${error.message}`);
    }
  }

  /**
   * Parse the Gemini response to extract SQL and explanation
   * @param {string} response - Raw response from Gemini
   * @returns {Object} - Parsed SQL and explanation
   */
  parseResponse(response) {
    try {
      console.log('[Gemini] Parsing response:', response);
      
      // First try to extract SQL from code blocks (most common format)
      const codeBlockMatch = response.match(/```sql\s*([\s\S]+?)\s*```/i);
      if (codeBlockMatch) {
        const sql = codeBlockMatch[1].trim();
        console.log('[Gemini] Extracted SQL from code block:', sql);
        return {
          sql: sql,
          explanation: 'Generated SQL query from code block'
        };
      }
      
      // Try to extract SQL from code blocks without language specification
      const genericCodeBlockMatch = response.match(/```\s*([\s\S]+?)\s*```/);
      if (genericCodeBlockMatch) {
        const sql = genericCodeBlockMatch[1].trim();
        console.log('[Gemini] Extracted SQL from generic code block:', sql);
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
        console.log('[Gemini] Extracted SQL from SQL: pattern:', sql);
        return {
          sql: sql,
          explanation: explanationMatch ? explanationMatch[1].trim() : 'Generated SQL query'
        };
      }
      
      // Last resort: clean up the response and use as SQL
      let cleanedSQL = response.trim();
      
      // Remove any remaining markdown artifacts
      cleanedSQL = cleanedSQL.replace(/^```sql\s*/i, '');
      cleanedSQL = cleanedSQL.replace(/^```\s*/, '');
      cleanedSQL = cleanedSQL.replace(/\s*```$/, '');
      cleanedSQL = cleanedSQL.replace(/^SQL:\s*/i, '');
      
      console.log('[Gemini] Using cleaned response as SQL:', cleanedSQL);
      return {
        sql: cleanedSQL,
        explanation: 'Generated SQL query'
      };
    } catch (error) {
      console.error('[Gemini] Error parsing response:', error);
      return {
        sql: response.trim(),
        explanation: 'Generated SQL query'
      };
    }
  }

  /**
   * Fix table names to use fully qualified names
   * @param {string} sql - SQL query with unqualified table names
   * @returns {string} - SQL query with fully qualified table names
   */
  fixTableNames(sql) {
    const datasetId = process.env.BIGQUERY_DATASET_ID;
    const projectId = this.projectId;
    
    // Replace table names with fully qualified names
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

  /**
   * Build the prompt for Gemini
   * @param {string} question - User's natural language question
   * @param {string} schemaContext - Database schema context
   * @returns {string} - Formatted prompt
   */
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

  /**
   * Get schema context for the database
   * @returns {string} - Schema information
   */
  async getSchemaContext() {
    return `
Database Schema:

Table: sales
- id (INTEGER): Unique sale identifier
- region (STRING): Geographic region (North East, South West, etc.)
- product (STRING): Product name
- amount (FLOAT): Sale amount in USD
- quantity (INTEGER): Number of items sold
- sale_date (DATE): Date of sale
- customer_id (STRING): Customer reference

Table: customers
- customer_id (STRING): Unique customer identifier
- name (STRING): Customer name
- email (STRING): Email address
- region (STRING): Geographic region
- customer_type (STRING): Customer tier (Premium, Standard, Basic)
- registration_date (DATE): Registration date

Common query patterns:
- Sales analysis by region: GROUP BY region
- Time-based queries: WHERE sale_date >= DATE_SUB(CURRENT_DATE(), INTERVAL X DAY)
- Top products: ORDER BY amount DESC LIMIT N
- Customer segmentation: GROUP BY customer_type
`;
  }

  /**
   * Generate simple SQL as fallback
   * @param {string} question - User's question
   * @returns {Object} - SQL and explanation
   */
  generateSimpleSQL(question) {
    const lowerQuestion = question.toLowerCase();
    const datasetId = process.env.BIGQUERY_DATASET_ID;
    const projectId = this.projectId;
    
    // Simple pattern matching for common queries
    if (lowerQuestion.includes('all sales') || lowerQuestion.includes('show sales')) {
      return {
        sql: `SELECT * FROM \`${projectId}.${datasetId}.sales\` ORDER BY sale_date DESC LIMIT 100`,
        explanation: 'Returns all sales records ordered by date'
      };
    }
    
    if (lowerQuestion.includes('customers') || lowerQuestion.includes('customer')) {
      return {
        sql: `SELECT * FROM \`${projectId}.${datasetId}.customers\` ORDER BY registration_date DESC LIMIT 100`,
        explanation: 'Returns customer information ordered by registration date'
      };
    }
    
    if (lowerQuestion.includes('region') && lowerQuestion.includes('sales')) {
      return {
        sql: `SELECT region, SUM(amount) as total_sales FROM \`${projectId}.${datasetId}.sales\` GROUP BY region ORDER BY total_sales DESC`,
        explanation: 'Returns total sales by region'
      };
    }
    
    if (lowerQuestion.includes('total') && lowerQuestion.includes('revenue')) {
      return {
        sql: `SELECT SUM(amount) as total_revenue FROM \`${projectId}.${datasetId}.sales\``,
        explanation: 'Calculates total revenue from all sales'
      };
    }
    
    // Default fallback
    return {
      sql: `SELECT * FROM \`${projectId}.${datasetId}.sales\` LIMIT 10`,
      explanation: 'Returns sample sales data'
    };
  }

  /**
   * Format error messages
   * @param {Error} error - Error object
   * @returns {string} - Formatted error message
   */
  formatError(error) {
    if (error.message.includes('Vertex AI')) {
      return 'Gemini API service is unavailable. Please check your Google Cloud configuration.';
    }
    
    if (error.message.includes('permission')) {
      return 'Permission denied. Please check your IAM roles for Vertex AI.';
    }
    
    if (error.message.includes('quota')) {
      return 'API quota exceeded. Please try again later.';
    }
    
    return `SQL generation failed: ${error.message}`;
  }
}

module.exports = { GeminiService };
