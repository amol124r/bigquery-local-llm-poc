const { BigQueryService } = require('../services/bigquery');

/**
 * Setup sample data for testing
 * @returns {Object} - Setup result
 */
async function setupSampleData() {
  try {
    console.log('Setting up sample data...');
    
    const bigqueryService = new BigQueryService();
    
    // Step 1: Create sample tables
    console.log('Creating sample tables...');
    const tableResult = await bigqueryService.createSampleTables();
    
    if (!tableResult.success) {
      throw new Error('Failed to create sample tables');
    }
    
    // Step 2: Insert sample data
    console.log('Inserting sample data...');
    const dataResult = await bigqueryService.insertSampleData();
    
    if (!dataResult.success) {
      throw new Error('Failed to insert sample data');
    }
    
    console.log('Sample data setup completed successfully');
    
    return {
      success: true,
      message: 'Sample data setup completed',
      tables: tableResult.tables,
      records: {
        sales: dataResult.salesRecords,
        customers: dataResult.customerRecords
      }
    };
    
  } catch (error) {
    console.error('Error setting up sample data:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Verify BigQuery setup and permissions
 * @returns {Object} - Verification result
 */
async function verifySetup() {
  try {
    console.log('Verifying BigQuery setup...');
    
    const bigqueryService = new BigQueryService();
    
    // Test basic BigQuery connection
    const schema = await bigqueryService.getDatasetSchema();
    
    return {
      success: true,
      message: 'BigQuery setup verified',
      dataset: schema.datasetId,
      tables: schema.tables.map(t => t.tableId)
    };
    
  } catch (error) {
    console.error('Setup verification failed:', error);
    return {
      success: false,
      error: error.message
    };
  }
}

/**
 * Generate sample questions for testing
 * @returns {Array} - Sample questions
 */
function getSampleQuestions() {
  return [
    "Show me all sales in the North East region",
    "What are the top 3 products by total sales amount?",
    "How many customers do we have in each region?",
    "Show me sales from the last 30 days",
    "Which customers have made purchases over $300?",
    "What is the average sale amount by product?",
    "Show me all premium customers from the West Coast",
    "What are the total sales by region for this year?",
    "Which products have the highest quantity sold?",
    "Show me customers who registered in the last 6 months"
  ];
}

module.exports = {
  setupSampleData,
  verifySetup,
  getSampleQuestions
};
