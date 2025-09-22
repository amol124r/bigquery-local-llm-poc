const { BigQuery } = require('@google-cloud/bigquery');

class BigQueryService {
  constructor() {
    this.projectId = process.env.GOOGLE_CLOUD_PROJECT_ID;
    this.datasetId = process.env.BIGQUERY_DATASET_ID || 'gemini_poc_dataset';
    this.region = process.env.BIGQUERY_REGION || 'us-central1';
    
    this.bigquery = new BigQuery({
      projectId: this.projectId,
      location: this.region
    });
  }

  /**
   * Execute a SQL query and return results
   * @param {string} sql - SQL query to execute
   * @returns {Object} - Result object with success flag, data, and metadata
   */
  async executeQuery(sql) {
    try {
      console.log(`Executing SQL: ${sql}`);
      
      const startTime = Date.now();
      const [job] = await this.bigquery.createQueryJob({
        query: sql,
        location: this.region,
        useLegacySql: false
      });

      console.log(`Job ${job.id} started.`);

      // Wait for the query to complete
      const [rows] = await job.getQueryResults();
      const executionTime = Date.now() - startTime;

      // Get job statistics for cost calculation
      const [metadata] = await job.getMetadata();
      const cost = this.calculateCost(metadata);

      console.log(`Query completed in ${executionTime}ms, cost: $${cost}`);

      return {
        success: true,
        data: rows,
        executionTime,
        cost,
        jobId: job.id,
        metadata: {
          totalBytesProcessed: metadata.statistics?.totalBytesProcessed || 0,
          totalSlotMs: metadata.statistics?.totalSlotMs || 0
        }
      };

    } catch (error) {
      console.error('BigQuery execution error:', error);
      
      return {
        success: false,
        error: this.formatError(error),
        cost: 0
      };
    }
  }

  /**
   * Get dataset schema information
   * @returns {Object} - Schema information
   */
  async getDatasetSchema() {
    try {
      const dataset = this.bigquery.dataset(this.datasetId);
      const [tables] = await dataset.getTables();

      const schemaInfo = {
        datasetId: this.datasetId,
        tables: []
      };

      for (const table of tables) {
        const [metadata] = await table.getMetadata();
        schemaInfo.tables.push({
          tableId: table.id,
          description: metadata.description || '',
          schema: metadata.schema?.fields || [],
          numRows: metadata.numRows || 0,
          numBytes: metadata.numBytes || 0
        });
      }

      return schemaInfo;
    } catch (error) {
      console.error('Error getting dataset schema:', error);
      throw new Error(`Failed to get schema: ${error.message}`);
    }
  }

  /**
   * Create sample tables for testing
   * @returns {Object} - Creation result
   */
  async createSampleTables() {
    try {
      const dataset = this.bigquery.dataset(this.datasetId);
      
      // Create sales table
      const salesTable = dataset.table('sales');
      const salesSchema = [
        { name: 'id', type: 'INTEGER', mode: 'REQUIRED' },
        { name: 'region', type: 'STRING', mode: 'REQUIRED' },
        { name: 'product', type: 'STRING', mode: 'REQUIRED' },
        { name: 'amount', type: 'FLOAT', mode: 'REQUIRED' },
        { name: 'quantity', type: 'INTEGER', mode: 'REQUIRED' },
        { name: 'sale_date', type: 'DATE', mode: 'REQUIRED' },
        { name: 'customer_id', type: 'STRING', mode: 'REQUIRED' }
      ];

      await salesTable.create({
        schema: salesSchema,
        description: 'Sample sales data for testing conversational SQL'
      });

      // Create customers table
      const customersTable = dataset.table('customers');
      const customersSchema = [
        { name: 'customer_id', type: 'STRING', mode: 'REQUIRED' },
        { name: 'name', type: 'STRING', mode: 'REQUIRED' },
        { name: 'email', type: 'STRING', mode: 'REQUIRED' },
        { name: 'region', type: 'STRING', mode: 'REQUIRED' },
        { name: 'customer_type', type: 'STRING', mode: 'REQUIRED' },
        { name: 'registration_date', type: 'DATE', mode: 'REQUIRED' }
      ];

      await customersTable.create({
        schema: customersSchema,
        description: 'Sample customer data for testing conversational SQL'
      });

      return {
        success: true,
        tables: ['sales', 'customers']
      };

    } catch (error) {
      console.error('Error creating sample tables:', error);
      throw new Error(`Failed to create sample tables: ${error.message}`);
    }
  }

  /**
   * Insert sample data into tables
   * @returns {Object} - Insertion result
   */
  async insertSampleData() {
    try {
      // Sample sales data
      const salesData = [
        { id: 1, region: 'North East', product: 'Widget A', amount: 150.50, quantity: 2, sale_date: '2024-01-15', customer_id: 'CUST001' },
        { id: 2, region: 'South West', product: 'Widget B', amount: 275.75, quantity: 1, sale_date: '2024-01-16', customer_id: 'CUST002' },
        { id: 3, region: 'North East', product: 'Widget A', amount: 300.00, quantity: 2, sale_date: '2024-01-17', customer_id: 'CUST003' },
        { id: 4, region: 'West Coast', product: 'Widget C', amount: 425.25, quantity: 3, sale_date: '2024-01-18', customer_id: 'CUST004' },
        { id: 5, region: 'South West', product: 'Widget B', amount: 200.00, quantity: 1, sale_date: '2024-01-19', customer_id: 'CUST005' },
        { id: 6, region: 'North East', product: 'Widget A', amount: 450.75, quantity: 3, sale_date: '2024-01-20', customer_id: 'CUST001' },
        { id: 7, region: 'West Coast', product: 'Widget C', amount: 175.50, quantity: 1, sale_date: '2024-01-21', customer_id: 'CUST006' },
        { id: 8, region: 'South West', product: 'Widget B', amount: 325.00, quantity: 2, sale_date: '2024-01-22', customer_id: 'CUST007' }
      ];

      // Sample customers data
      const customersData = [
        { customer_id: 'CUST001', name: 'John Smith', email: 'john@example.com', region: 'North East', customer_type: 'Premium', registration_date: '2023-06-15' },
        { customer_id: 'CUST002', name: 'Sarah Johnson', email: 'sarah@example.com', region: 'South West', customer_type: 'Standard', registration_date: '2023-07-20' },
        { customer_id: 'CUST003', name: 'Mike Brown', email: 'mike@example.com', region: 'North East', customer_type: 'Premium', registration_date: '2023-08-10' },
        { customer_id: 'CUST004', name: 'Emily Davis', email: 'emily@example.com', region: 'West Coast', customer_type: 'Enterprise', registration_date: '2023-05-05' },
        { customer_id: 'CUST005', name: 'David Wilson', email: 'david@example.com', region: 'South West', customer_type: 'Standard', registration_date: '2023-09-12' },
        { customer_id: 'CUST006', name: 'Lisa Anderson', email: 'lisa@example.com', region: 'West Coast', customer_type: 'Premium', registration_date: '2023-10-01' },
        { customer_id: 'CUST007', name: 'Tom Garcia', email: 'tom@example.com', region: 'South West', customer_type: 'Standard', registration_date: '2023-11-15' }
      ];

      // Insert sales data
      const salesTable = this.bigquery.dataset(this.datasetId).table('sales');
      await salesTable.insert(salesData);

      // Insert customers data
      const customersTable = this.bigquery.dataset(this.datasetId).table('customers');
      await customersTable.insert(customersData);

      return {
        success: true,
        salesRecords: salesData.length,
        customerRecords: customersData.length
      };

    } catch (error) {
      console.error('Error inserting sample data:', error);
      throw new Error(`Failed to insert sample data: ${error.message}`);
    }
  }

  /**
   * Calculate query cost based on BigQuery pricing
   * @param {Object} metadata - Job metadata
   * @returns {number} - Estimated cost in USD
   */
  calculateCost(metadata) {
    const bytesProcessed = metadata.statistics?.totalBytesProcessed || 0;
    const costPerTB = 5.0; // $5 per TB for on-demand queries
    return (bytesProcessed / (1024 ** 4)) * costPerTB;
  }

  /**
   * Format BigQuery errors for better user experience
   * @param {Error} error - Original error
   * @returns {string} - Formatted error message
   */
  formatError(error) {
    if (error.message.includes('permission')) {
      return 'Permission denied. Please check your IAM roles and BigQuery access.';
    }
    if (error.message.includes('not found')) {
      return 'Table or dataset not found. Please check the table names and ensure sample data is loaded.';
    }
    if (error.message.includes('syntax')) {
      return 'SQL syntax error. Please check the generated query.';
    }
    return error.message;
  }
}

module.exports = { BigQueryService };
