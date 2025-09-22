const { BigQuery } = require('@google-cloud/bigquery');

class QueryLogger {
  constructor() {
    this.projectId = process.env.GOOGLE_CLOUD_PROJECT_ID;
    this.datasetId = process.env.BIGQUERY_DATASET_ID || 'gemini_poc_dataset';
    this.region = process.env.BIGQUERY_REGION || 'us-central1';
    
    this.bigquery = new BigQuery({
      projectId: this.projectId,
      location: this.region
    });
    
    this.logTableId = 'query_logs';
    this.initializeLogTable();
  }

  /**
   * Initialize the query logs table
   */
  async initializeLogTable() {
    try {
      const dataset = this.bigquery.dataset(this.datasetId);
      const table = dataset.table(this.logTableId);
      
      // Check if table exists
      const [exists] = await table.exists();
      
      if (!exists) {
        console.log('Creating query logs table...');
        
        const schema = [
          { name: 'query_id', type: 'STRING', mode: 'REQUIRED' },
          { name: 'user_id', type: 'STRING', mode: 'REQUIRED' },
          { name: 'question', type: 'STRING', mode: 'REQUIRED' },
          { name: 'sql', type: 'STRING', mode: 'NULLABLE' },
          { name: 'execution_time_ms', type: 'INTEGER', mode: 'REQUIRED' },
          { name: 'cost_usd', type: 'FLOAT', mode: 'REQUIRED' },
          { name: 'row_count', type: 'INTEGER', mode: 'NULLABLE' },
          { name: 'error', type: 'STRING', mode: 'NULLABLE' },
          { name: 'timestamp', type: 'TIMESTAMP', mode: 'REQUIRED' },
          { name: 'success', type: 'BOOLEAN', mode: 'REQUIRED' },
          { name: 'llm_provider', type: 'STRING', mode: 'NULLABLE' }
        ];

        await table.create({
          schema: schema,
          description: 'Logs of all conversational SQL queries for governance and analytics'
        });
        
        console.log('Query logs table created successfully');
      }
    } catch (error) {
      console.error('Error initializing log table:', error);
      // Don't throw error to avoid breaking the main application
    }
  }

  /**
   * Log a query execution
   * @param {string} queryId - Unique query identifier
   * @param {Object} logData - Query log data
   */
  async logQuery(queryId, logData) {
    try {
      const {
        userId,
        question,
        sql,
        executionTime,
        cost,
        rowCount,
        error,
        llmProvider
      } = logData;

      const logEntry = {
        query_id: queryId,
        user_id: userId,
        question: question,
        sql: sql,
        execution_time_ms: executionTime,
        cost_usd: cost || 0,
        row_count: rowCount || null,
        error: error || null,
        timestamp: new Date().toISOString(),
        success: !error,
        llm_provider: llmProvider || null
      };

      const table = this.bigquery.dataset(this.datasetId).table(this.logTableId);
      await table.insert([logEntry]);

      console.log(`[${queryId}] Query logged successfully`);

    } catch (error) {
      console.error(`[${queryId}] Error logging query:`, error);
      // Don't throw error to avoid breaking the main application
    }
  }

  /**
   * Get query history for a user
   * @param {string} userId - User identifier
   * @param {number} limit - Maximum number of records to return
   * @returns {Array} - Query history
   */
  async getQueryHistory(userId, limit = 50) {
    try {
      const sql = `
        SELECT 
          query_id,
          question,
          sql,
          execution_time_ms,
          cost_usd,
          row_count,
          error,
          timestamp,
          success,
          llm_provider
        FROM \`${this.projectId}.${this.datasetId}.${this.logTableId}\`
        WHERE user_id = @userId
        ORDER BY timestamp DESC
        LIMIT @limit
      `;

      const options = {
        query: sql,
        params: {
          userId: userId,
          limit: limit
        },
        location: this.region
      };

      const [rows] = await this.bigquery.query(options);
      return rows;

    } catch (error) {
      console.error('Error fetching query history:', error);
      throw new Error(`Failed to fetch query history: ${error.message}`);
    }
  }

  /**
   * Get analytics data for governance
   * @param {Object} filters - Optional filters (dateRange, userId, etc.)
   * @returns {Object} - Analytics data
   */
  async getAnalytics(filters = {}) {
    try {
      const { startDate, endDate, userId } = filters;
      
      let whereClause = 'WHERE 1=1';
      const params = {};

      if (startDate) {
        whereClause += ' AND timestamp >= @startDate';
        params.startDate = startDate;
      }

      if (endDate) {
        whereClause += ' AND timestamp <= @endDate';
        params.endDate = endDate;
      }

      if (userId) {
        whereClause += ' AND user_id = @userId';
        params.userId = userId;
      }

      const sql = `
        SELECT 
          COUNT(*) as total_queries,
          COUNT(CASE WHEN success = true THEN 1 END) as successful_queries,
          COUNT(CASE WHEN success = false THEN 1 END) as failed_queries,
          AVG(execution_time_ms) as avg_execution_time_ms,
          SUM(cost_usd) as total_cost_usd,
          AVG(cost_usd) as avg_cost_usd,
          COUNT(DISTINCT user_id) as unique_users,
          COUNT(DISTINCT DATE(timestamp)) as active_days
        FROM \`${this.projectId}.${this.datasetId}.${this.logTableId}\`
        ${whereClause}
      `;

      const options = {
        query: sql,
        params: params,
        location: this.region
      };

      const [rows] = await this.bigquery.query(options);
      return rows[0] || {};

    } catch (error) {
      console.error('Error fetching analytics:', error);
      throw new Error(`Failed to fetch analytics: ${error.message}`);
    }
  }

  /**
   * Get top queries by frequency
   * @param {number} limit - Maximum number of queries to return
   * @returns {Array} - Top queries
   */
  async getTopQueries(limit = 10) {
    try {
      const sql = `
        SELECT 
          question,
          COUNT(*) as frequency,
          AVG(execution_time_ms) as avg_execution_time_ms,
          AVG(cost_usd) as avg_cost_usd,
          COUNT(CASE WHEN success = true THEN 1 END) as success_count,
          COUNT(CASE WHEN success = false THEN 1 END) as failure_count
        FROM \`${this.projectId}.${this.datasetId}.${this.logTableId}\`
        GROUP BY question
        ORDER BY frequency DESC
        LIMIT @limit
      `;

      const options = {
        query: sql,
        params: { limit: limit },
        location: this.region
      };

      const [rows] = await this.bigquery.query(options);
      return rows;

    } catch (error) {
      console.error('Error fetching top queries:', error);
      throw new Error(`Failed to fetch top queries: ${error.message}`);
    }
  }

  /**
   * Get cost analysis by user
   * @param {Object} filters - Optional filters
   * @returns {Array} - Cost analysis by user
   */
  async getCostAnalysisByUser(filters = {}) {
    try {
      const { startDate, endDate } = filters;
      
      let whereClause = 'WHERE 1=1';
      const params = {};

      if (startDate) {
        whereClause += ' AND timestamp >= @startDate';
        params.startDate = startDate;
      }

      if (endDate) {
        whereClause += ' AND timestamp <= @endDate';
        params.endDate = endDate;
      }

      const sql = `
        SELECT 
          user_id,
          COUNT(*) as query_count,
          SUM(cost_usd) as total_cost_usd,
          AVG(cost_usd) as avg_cost_usd,
          MAX(cost_usd) as max_cost_usd,
          COUNT(CASE WHEN success = true THEN 1 END) as successful_queries,
          COUNT(CASE WHEN success = false THEN 1 END) as failed_queries
        FROM \`${this.projectId}.${this.datasetId}.${this.logTableId}\`
        ${whereClause}
        GROUP BY user_id
        ORDER BY total_cost_usd DESC
      `;

      const options = {
        query: sql,
        params: params,
        location: this.region
      };

      const [rows] = await this.bigquery.query(options);
      return rows;

    } catch (error) {
      console.error('Error fetching cost analysis:', error);
      throw new Error(`Failed to fetch cost analysis: ${error.message}`);
    }
  }
}

module.exports = { QueryLogger };
