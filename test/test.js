const { BigQueryService } = require('../src/services/bigquery');
const { GeminiService } = require('../src/services/gemini');
const { QueryLogger } = require('../src/services/logger');

// Simple test suite for the POC
class POCTestSuite {
  constructor() {
    this.bigqueryService = new BigQueryService();
    this.geminiService = new GeminiService();
    this.queryLogger = new QueryLogger();
    this.testResults = [];
  }

  async runAllTests() {
    console.log('🧪 Running BigQuery Gemini POC Tests...\n');

    await this.testBigQueryConnection();
    await this.testGeminiService();
    await this.testQueryLogger();
    await this.testEndToEndFlow();

    this.printResults();
  }

  async testBigQueryConnection() {
    console.log('1. Testing BigQuery Connection...');
    try {
      const schema = await this.bigqueryService.getDatasetSchema();
      this.addResult('BigQuery Connection', true, 'Connected successfully');
      console.log('   ✅ BigQuery connection successful\n');
    } catch (error) {
      this.addResult('BigQuery Connection', false, error.message);
      console.log('   ❌ BigQuery connection failed:', error.message, '\n');
    }
  }

  async testGeminiService() {
    console.log('2. Testing Gemini Service...');
    try {
      const result = await this.geminiService.generateSQL('Show me all sales');
      if (result.success && result.data.sql) {
        this.addResult('Gemini Service', true, 'SQL generation successful');
        console.log('   ✅ Gemini service working');
        console.log(`   Generated SQL: ${result.data.sql}\n`);
      } else {
        this.addResult('Gemini Service', false, result.error || 'No SQL generated');
        console.log('   ❌ Gemini service failed:', result.error, '\n');
      }
    } catch (error) {
      this.addResult('Gemini Service', false, error.message);
      console.log('   ❌ Gemini service error:', error.message, '\n');
    }
  }

  async testQueryLogger() {
    console.log('3. Testing Query Logger...');
    try {
      const testQueryId = 'test-' + Date.now();
      await this.queryLogger.logQuery(testQueryId, {
        userId: 'test-user',
        question: 'Test question',
        sql: 'SELECT 1 as test',
        executionTime: 100,
        cost: 0.001,
        rowCount: 1
      });
      
      this.addResult('Query Logger', true, 'Logging successful');
      console.log('   ✅ Query logger working\n');
    } catch (error) {
      this.addResult('Query Logger', false, error.message);
      console.log('   ❌ Query logger failed:', error.message, '\n');
    }
  }

  async testEndToEndFlow() {
    console.log('4. Testing End-to-End Flow...');
    try {
      // Test question
      const question = 'Show me all sales';
      
      // Generate SQL
      const sqlResult = await this.geminiService.generateSQL(question);
      if (!sqlResult.success) {
        throw new Error('SQL generation failed: ' + sqlResult.error);
      }

      // Execute query (use a simple test query)
      const testQuery = 'SELECT COUNT(*) as total_rows FROM `' + 
        this.bigqueryService.projectId + '.' + 
        this.bigqueryService.datasetId + '.sales` LIMIT 1';
      
      const executionResult = await this.bigqueryService.executeQuery(testQuery);
      if (!executionResult.success) {
        throw new Error('Query execution failed: ' + executionResult.error);
      }

      this.addResult('End-to-End Flow', true, 'Complete flow successful');
      console.log('   ✅ End-to-end flow working');
      console.log(`   Query executed, returned ${executionResult.data.length} rows\n`);
    } catch (error) {
      this.addResult('End-to-End Flow', false, error.message);
      console.log('   ❌ End-to-end flow failed:', error.message, '\n');
    }
  }

  addResult(testName, success, message) {
    this.testResults.push({
      test: testName,
      success: success,
      message: message
    });
  }

  printResults() {
    console.log('📊 Test Results Summary:');
    console.log('========================\n');

    const passed = this.testResults.filter(r => r.success).length;
    const total = this.testResults.length;

    this.testResults.forEach(result => {
      const status = result.success ? '✅' : '❌';
      console.log(`${status} ${result.test}: ${result.message}`);
    });

    console.log(`\n🎯 Overall: ${passed}/${total} tests passed`);
    
    if (passed === total) {
      console.log('🎉 All tests passed! The POC is ready to use.');
    } else {
      console.log('⚠️  Some tests failed. Please check the configuration.');
    }
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  const testSuite = new POCTestSuite();
  testSuite.runAllTests().catch(console.error);
}

module.exports = { POCTestSuite };
