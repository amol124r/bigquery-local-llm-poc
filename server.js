const express = require('express');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

const { BigQueryService } = require('./src/services/bigquery');
const { LocalLLMService } = require('./src/services/localLLM');
const { GeminiService } = require('./src/services/gemini');
const { QueryLogger } = require('./src/services/logger');
const { setupSampleData } = require('./src/utils/setup');

const app = express();
const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors({
  origin: process.env.ALLOWED_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Initialize services
let bigqueryService, localLLMService, geminiService, queryLogger;

try {
  bigqueryService = new BigQueryService();
  localLLMService = new LocalLLMService();
  geminiService = new GeminiService();
  queryLogger = new QueryLogger();
  console.log('✅ All services initialized successfully');
} catch (error) {
  console.log('⚠️  Running in demo mode - Google Cloud services not available');
  console.log('   Error:', error.message);
  console.log('   To use full functionality, configure Google Cloud credentials');
}

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    services: {
      bigquery: bigqueryService ? 'connected' : 'demo-mode',
      localLLM: localLLMService ? 'ready' : 'demo-mode',
      gemini: geminiService ? 'ready' : 'demo-mode'
    },
    mode: bigqueryService ? 'full' : 'demo'
  });
});

// Main conversational SQL endpoint
app.post('/api/query', async (req, res) => {
  const startTime = Date.now();
  const queryId = require('uuid').v4();
  
  try {
    const { question, userId = 'anonymous', llmProvider = 'gemini' } = req.body;
    
    if (!question) {
      return res.status(400).json({ 
        error: 'Question is required',
        queryId 
      });
    }

    console.log(`[${queryId}] Processing question: "${question}" with ${llmProvider} provider`);

    // Check if running in demo mode
    if (!bigqueryService) {
      return res.json({
        queryId,
        question,
        sql: "SELECT 'Demo mode - configure Google Cloud credentials for full functionality' as message",
        explanation: "This is a demo response. To use the full functionality, please configure your Google Cloud credentials in the .env file.",
        data: [
          { message: "Demo mode active", 
            instruction: "Configure GOOGLE_CLOUD_PROJECT_ID and GOOGLE_APPLICATION_CREDENTIALS in .env file",
            setup_url: "https://cloud.google.com/docs/authentication/getting-started" }
        ],
        metadata: {
          executionTime: Date.now() - startTime,
          cost: 0,
          rowCount: 1,
          timestamp: new Date().toISOString(),
          mode: 'demo'
        }
      });
    }

    // Step 1: Generate SQL using selected LLM provider
    let sqlGeneration;
    let selectedService;
    
    if (llmProvider === 'gemini' && geminiService) {
      selectedService = 'Gemini';
      sqlGeneration = await geminiService.generateSQL(question);
    } else if (llmProvider === 'local' && localLLMService) {
      selectedService = 'Local LLM';
      sqlGeneration = await localLLMService.generateSQL(question);
    } else {
      // Fallback logic
      if (geminiService) {
        selectedService = 'Gemini (fallback)';
        sqlGeneration = await geminiService.generateSQL(question);
      } else if (localLLMService) {
        selectedService = 'Local LLM (fallback)';
        sqlGeneration = await localLLMService.generateSQL(question);
      } else {
        return res.status(500).json({
          error: 'No LLM service available',
          queryId
        });
      }
    }
    
    if (!sqlGeneration.success) {
      if (queryLogger) {
        await queryLogger.logQuery(queryId, {
          userId,
          question,
          sql: null,
          error: sqlGeneration.error,
          executionTime: Date.now() - startTime,
          cost: 0,
          llmProvider: selectedService
        });
      }
      
      return res.status(400).json({
        error: 'Failed to generate SQL',
        details: sqlGeneration.error,
        queryId
      });
    }

    const { sql, explanation } = sqlGeneration.data;
    console.log(`[${queryId}] Generated SQL: ${sql}`);

    // Step 2: Execute SQL in BigQuery
    const executionResult = await bigqueryService.executeQuery(sql);
    
    if (!executionResult.success) {
      await queryLogger.logQuery(queryId, {
        userId,
        question,
        sql,
        error: executionResult.error,
        executionTime: Date.now() - startTime,
        cost: executionResult.cost || 0
      });
      
      return res.status(400).json({
        error: 'Query execution failed',
        details: executionResult.error,
        sql,
        explanation,
        queryId
      });
    }

    const executionTime = Date.now() - startTime;

    // Step 3: Log the successful query
    if (queryLogger) {
      await queryLogger.logQuery(queryId, {
        userId,
        question,
        sql,
        executionTime,
        cost: executionResult.cost,
        rowCount: executionResult.data?.length || 0,
        llmProvider: selectedService
      });
    }

    // Step 4: Return results
    res.json({
      queryId,
      question,
      sql,
      explanation,
      data: executionResult.data,
      llmProvider: selectedService,
      metadata: {
        executionTime,
        cost: executionResult.cost,
        rowCount: executionResult.data?.length || 0,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error(`[${queryId}] Unexpected error:`, error);
    
    if (queryLogger) {
      await queryLogger.logQuery(queryId, {
        userId: req.body.userId || 'anonymous',
        question: req.body.question,
        sql: null,
        error: error.message,
        executionTime: Date.now() - startTime,
        cost: 0,
        llmProvider: req.body.llmProvider || 'unknown'
      });
    }

    res.status(500).json({
      error: 'Internal server error',
      details: error.message,
      queryId
    });
  }
});

// Get query history
app.get('/api/history', async (req, res) => {
  try {
    if (!queryLogger) {
      return res.json([]);
    }
    const { userId = 'anonymous', limit = 50 } = req.query;
    const history = await queryLogger.getQueryHistory(userId, parseInt(limit));
    res.json(history);
  } catch (error) {
    console.error('Error fetching query history:', error);
    res.status(500).json({ error: 'Failed to fetch query history' });
  }
});

// Get dataset schema information
app.get('/api/schema', async (req, res) => {
  try {
    const schema = await bigqueryService.getDatasetSchema();
    res.json(schema);
  } catch (error) {
    console.error('Error fetching schema:', error);
    res.status(500).json({ error: 'Failed to fetch schema' });
  }
});

// Setup sample data endpoint (for development)
app.post('/api/setup', async (req, res) => {
  try {
    const result = await setupSampleData();
    res.json({ 
      message: 'Sample data setup completed',
      details: result 
    });
  } catch (error) {
    console.error('Error setting up sample data:', error);
    res.status(500).json({ error: 'Failed to setup sample data' });
  }
});

// Serve the main UI
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Error handling middleware
app.use((error, req, res, next) => {
  console.error('Unhandled error:', error);
  res.status(500).json({ 
    error: 'Internal server error',
    message: error.message 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`🚀 BigQuery Local LLM POC server running on port ${PORT}`);
  console.log(`📊 Health check: http://localhost:${PORT}/health`);
  console.log(`🎯 Main UI: http://localhost:${PORT}`);
});

module.exports = app;
