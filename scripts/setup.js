#!/usr/bin/env node

const { BigQueryService } = require('../src/services/bigquery');
const { QueryLogger } = require('../src/services/logger');
require('dotenv').config();

async function setupProject() {
  console.log('🚀 Setting up BigQuery Gemini POC project...\n');

  try {
    // Step 1: Verify environment variables
    console.log('1. Verifying environment variables...');
    const requiredEnvVars = [
      'GOOGLE_CLOUD_PROJECT_ID',
      'GOOGLE_APPLICATION_CREDENTIALS'
    ];

    const missingVars = requiredEnvVars.filter(varName => !process.env[varName]);
    
    if (missingVars.length > 0) {
      console.error('❌ Missing required environment variables:');
      missingVars.forEach(varName => console.error(`   - ${varName}`));
      console.error('\nPlease set these variables in your .env file or environment.');
      process.exit(1);
    }

    console.log('✅ Environment variables verified\n');

    // Step 2: Test BigQuery connection
    console.log('2. Testing BigQuery connection...');
    const bigqueryService = new BigQueryService();
    
    try {
      await bigqueryService.getDatasetSchema();
      console.log('✅ BigQuery connection successful\n');
    } catch (error) {
      console.log('⚠️  BigQuery dataset not found, will create it...\n');
    }

    // Step 3: Create dataset if it doesn't exist
    console.log('3. Creating BigQuery dataset...');
    try {
      const dataset = bigqueryService.bigquery.dataset(bigqueryService.datasetId);
      const [exists] = await dataset.exists();
      
      if (!exists) {
        await dataset.create({
          location: bigqueryService.region,
          description: 'Dataset for BigQuery Gemini POC - Conversational SQL'
        });
        console.log(`✅ Dataset '${bigqueryService.datasetId}' created successfully\n`);
      } else {
        console.log(`✅ Dataset '${bigqueryService.datasetId}' already exists\n`);
      }
    } catch (error) {
      console.error('❌ Failed to create dataset:', error.message);
      process.exit(1);
    }

    // Step 4: Create sample tables
    console.log('4. Creating sample tables...');
    try {
      const tableResult = await bigqueryService.createSampleTables();
      if (tableResult.success) {
        console.log(`✅ Sample tables created: ${tableResult.tables.join(', ')}\n`);
      }
    } catch (error) {
      console.log('⚠️  Sample tables may already exist or creation failed:', error.message);
    }

    // Step 5: Insert sample data
    console.log('5. Inserting sample data...');
    try {
      const dataResult = await bigqueryService.insertSampleData();
      if (dataResult.success) {
        console.log(`✅ Sample data inserted: ${dataResult.salesRecords} sales, ${dataResult.customerRecords} customers\n`);
      }
    } catch (error) {
      console.log('⚠️  Sample data insertion failed (tables may already have data):', error.message);
    }

    // Step 6: Initialize query logging
    console.log('6. Initializing query logging...');
    try {
      const logger = new QueryLogger();
      await logger.initializeLogTable();
      console.log('✅ Query logging initialized\n');
    } catch (error) {
      console.log('⚠️  Query logging initialization failed:', error.message);
    }

    // Step 7: Display next steps
    console.log('🎉 Setup completed successfully!\n');
    console.log('Next steps:');
    console.log('1. Start the server: npm start');
    console.log('2. Open http://localhost:8080 in your browser');
    console.log('3. Try asking questions like:');
    console.log('   - "Show me all sales in the North East region"');
    console.log('   - "What are the top 3 products by total sales amount?"');
    console.log('   - "How many customers do we have in each region?"\n');

  } catch (error) {
    console.error('❌ Setup failed:', error.message);
    process.exit(1);
  }
}

// Run setup if this script is executed directly
if (require.main === module) {
  setupProject();
}

module.exports = { setupProject };
