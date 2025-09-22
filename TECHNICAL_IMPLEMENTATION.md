# Technical Implementation Document
## BigQuery Local LLM POC - Conversational SQL Application

### Overview
This document provides a comprehensive technical overview of the BigQuery Local LLM POC implementation, detailing the architecture, components, and implementation decisions.

---

## 🏗️ Architecture Overview

### High-Level Architecture
```
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│   User      │───▶│   Web UI     │───▶│   Express   │───▶│   Local LLM  │
│  Question   │    │ (index.html) │    │   Server    │    │ (Port 3003)  │
└─────────────┘    └──────────────┘    └─────────────┘    └──────────────┘
                                                                    │
                                                                    ▼
┌─────────────┐    ┌──────────────┐    ┌─────────────┐    ┌──────────────┐
│   Results   │◀───│   BigQuery   │◀───│   SQL       │◀───│   SQL        │
│  Display    │    │  Execution   │    │ Validation  │    │ Generation   │
└─────────────┘    └──────────────┘    └─────────────┘    └──────────────┘
                            │
                            ▼
                   ┌──────────────┐
                   │   Query      │
                   │   Logging    │
                   │ (Governance) │
                   └──────────────┘
```

### Technology Stack
- **Backend**: Node.js with Express.js
- **AI/ML**: Local LLM (meta-llama-3.1-8b-instruct) via HTTP API
- **Database**: Google BigQuery
- **Frontend**: Vanilla HTML/CSS/JavaScript
- **Authentication**: Google Cloud Service Account

---

## 📁 Project Structure

```
bigquery-gemini-poc/
├── server.js                 # Main application server
├── package.json              # Dependencies and scripts
├── .env                      # Environment configuration
├── service-account-key.json  # Google Cloud credentials
├── public/
│   └── index.html           # Web interface
├── src/
│   ├── services/
│   │   ├── bigquery.js      # BigQuery integration
│   │   ├── localLLM.js      # Local LLM integration
│   │   └── logger.js        # Query logging service
│   └── utils/
│       └── setup.js         # Setup utilities
└── README.md                # Documentation
```

---

## 🔧 Core Components

### 1. Express Server (`server.js`)

**Purpose**: Main application server handling HTTP requests and orchestrating the conversational SQL flow.

**Key Features**:
- RESTful API endpoints
- CORS configuration
- Error handling middleware
- Service initialization with fallback handling

**API Endpoints**:
- `GET /health` - Health check endpoint
- `POST /api/query` - Main conversational SQL endpoint
- `GET /api/history` - Query history retrieval
- `GET /api/schema` - Dataset schema information
- `POST /api/setup` - Sample data setup

**Implementation Highlights**:
```javascript
// Service initialization with error handling
let bigqueryService, geminiService, queryLogger;

try {
  bigqueryService = new BigQueryService();
  geminiService = new GeminiService();
  queryLogger = new QueryLogger();
  console.log('✅ All services initialized successfully');
} catch (error) {
  console.log('⚠️  Running in demo mode - Google Cloud services not available');
}
```

### 2. BigQuery Service (`src/services/bigquery.js`)

**Purpose**: Handles all BigQuery operations including query execution, schema management, and cost calculation.

**Key Methods**:
- `executeQuery(sql)` - Executes SQL queries and returns results
- `getDatasetSchema()` - Retrieves dataset schema information
- `createSampleTables()` - Creates sample tables for testing
- `insertSampleData()` - Inserts sample data
- `calculateCost(metadata)` - Calculates query costs

**Implementation Highlights**:
```javascript
async executeQuery(sql) {
  try {
    const [job] = await this.bigquery.createQueryJob({
      query: sql,
      location: this.region,
      useLegacySql: false
    });

    const [rows] = await job.getQueryResults();
    const cost = this.calculateCost(metadata);
    
    return {
      success: true,
      data: rows,
      executionTime,
      cost,
      jobId: job.id
    };
  } catch (error) {
    return {
      success: false,
      error: this.formatError(error)
    };
  }
}
```

### 3. Local LLM Service (`src/services/localLLM.js`)

**Purpose**: Integrates with local LLM to generate SQL from natural language questions.

**Key Features**:
- Local LLM integration via HTTP API
- SQL generation with context-aware prompts
- Table name fixing for BigQuery compatibility
- Fallback to rule-based SQL generation

**Implementation Highlights**:
```javascript
async callLocalLLM(prompt) {
  const response = await fetch(`${this.localLLMUrl}/v1/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'meta-llama-3.1-8b-instruct',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 1024
    }),
    timeout: 30000
  });
  
  const data = await response.json();
  return data.choices[0].message.content;
}

fixTableNames(sql) {
  const datasetId = process.env.BIGQUERY_DATASET_ID;
  const projectId = this.projectId;
  
  return sql
    .replace(/\bFROM\s+sales\b/gi, `FROM \`${projectId}.${datasetId}.sales\``)
    .replace(/\bFROM\s+customers\b/gi, `FROM \`${projectId}.${datasetId}.customers\``)
    .replace(/\bJOIN\s+sales\b/gi, `JOIN \`${projectId}.${datasetId}.sales\``)
    .replace(/\bJOIN\s+customers\b/gi, `JOIN \`${projectId}.${datasetId}.customers\``);
}
```

### 4. Query Logger (`src/services/logger.js`)

**Purpose**: Provides comprehensive logging and governance for all queries.

**Key Features**:
- Logs all queries with metadata
- Tracks execution time and costs
- Provides query history and analytics
- Stores logs in BigQuery for analysis

**Implementation Highlights**:
```javascript
async logQuery(queryId, logData) {
  const logEntry = {
    query_id: queryId,
    user_id: logData.userId,
    question: logData.question,
    sql: logData.sql,
    execution_time_ms: logData.executionTime,
    cost_usd: logData.cost || 0,
    row_count: logData.rowCount || null,
    error: logData.error || null,
    timestamp: new Date().toISOString(),
    success: !logData.error
  };

  const table = this.bigquery.dataset(this.datasetId).table(this.logTableId);
  await table.insert([logEntry]);
}
```

### 5. Web Interface (`public/index.html`)

**Purpose**: Provides a user-friendly interface for asking questions and viewing results.

**Key Features**:
- Clean, modern UI design
- Real-time query execution
- Results display with metadata
- Query history viewing
- Sample question suggestions

**Implementation Highlights**:
```javascript
async function askQuestion() {
  const response = await fetch('/api/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: question,
      userId: userId
    })
  });

  const data = await response.json();
  displayResults(data);
}
```

---

## 🔄 Data Flow

### 1. Query Processing Flow
```
User Input → Question Validation → LLM Prompt Generation → Local LLM Call → SQL Parsing → Table Name Fixing → BigQuery Execution → Result Processing → Response
```

### 2. Error Handling Flow
```
Error Detection → Error Classification → Fallback Strategy → User Notification → Logging
```

### 3. Logging Flow
```
Query Execution → Metadata Collection → Log Entry Creation → BigQuery Insert → Analytics Update
```

---

## 🛠️ Configuration

### Environment Variables
```env
# Google Cloud Configuration
GOOGLE_CLOUD_PROJECT_ID=carbide-bonsai-452119-q1
GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account-key.json

# BigQuery Configuration
BIGQUERY_DATASET_ID=local_llm_poc_dataset
BIGQUERY_REGION=us-central1

# Local LLM Configuration
LOCAL_LLM_MODEL_ID=meta-llama-3.1-8b-instruct
LOCAL_LLM_URL=http://10.168.168.94:3003

# Application Configuration
PORT=8080
LOG_LEVEL=info
```

### Service Account Permissions
- `roles/bigquery.admin` - Full BigQuery access
- `roles/aiplatform.user` - Vertex AI access (for future Gemini integration)

---

## 📊 Sample Data Schema

### Sales Table
```sql
CREATE TABLE sales (
  id INTEGER NOT NULL,
  region STRING NOT NULL,
  product STRING NOT NULL,
  amount FLOAT NOT NULL,
  quantity INTEGER NOT NULL,
  sale_date DATE NOT NULL,
  customer_id STRING NOT NULL
);
```

### Customers Table
```sql
CREATE TABLE customers (
  customer_id STRING NOT NULL,
  name STRING NOT NULL,
  email STRING NOT NULL,
  region STRING NOT NULL,
  customer_type STRING NOT NULL,
  registration_date DATE NOT NULL
);
```

### Query Logs Table
```sql
CREATE TABLE query_logs (
  query_id STRING NOT NULL,
  user_id STRING NOT NULL,
  question STRING NOT NULL,
  sql STRING,
  execution_time_ms INTEGER NOT NULL,
  cost_usd FLOAT NOT NULL,
  row_count INTEGER,
  error STRING,
  timestamp TIMESTAMP NOT NULL,
  success BOOLEAN NOT NULL
);
```

---

## 🔒 Security Considerations

### 1. Authentication
- Service account-based authentication
- Credentials stored in environment variables
- No hardcoded secrets in code

### 2. SQL Injection Prevention
- Generated SQL validation
- Only SELECT queries allowed
- Dangerous operations blocked (DROP, DELETE, UPDATE, etc.)

### 3. Access Control
- IAM roles enforce proper permissions
- User identification for audit trails
- Query logging for governance

---

## 🚀 Performance Optimizations

### 1. LLM Integration
- 30-second timeout for LLM calls
- Fallback to rule-based SQL generation
- Caching of common patterns (future enhancement)

### 2. BigQuery Optimization
- Proper table qualifications
- Query result limiting
- Cost monitoring and alerts

### 3. Error Handling
- Graceful degradation
- Comprehensive error logging
- User-friendly error messages

---

## 🔧 Development Setup

### Prerequisites
- Node.js 18+
- Google Cloud CLI
- Local LLM server running on `http://10.168.168.94:3003`

### Installation Steps
1. Clone the repository
2. Install dependencies: `npm install`
3. Configure environment variables in `.env`
4. Set up Google Cloud credentials
5. Start the server: `npm start`

### Testing
- Health check: `curl http://localhost:8080/health`
- Sample query: `curl -X POST http://localhost:8080/api/query -H "Content-Type: application/json" -d '{"question": "show me all sales", "userId": "test-user"}'`

---

## 📈 Monitoring and Analytics

### Query Metrics
- Execution time tracking
- Cost monitoring
- Success/failure rates
- User activity patterns

### Logging
- All queries logged to BigQuery
- Comprehensive metadata collection
- Error tracking and analysis

### Analytics Queries
```sql
-- Query performance analysis
SELECT 
  AVG(execution_time_ms) as avg_execution_time,
  SUM(cost_usd) as total_cost,
  COUNT(*) as total_queries
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`;

-- Most common questions
SELECT 
  question,
  COUNT(*) as frequency
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`
GROUP BY question
ORDER BY frequency DESC;
```

---

## 🔮 Future Enhancements

### 1. AI Improvements
- Integration with Google's Gemini API (future enhancement)
- Better SQL generation with context awareness
- Query result caching

### 2. User Experience
- Advanced query builder
- Query result visualization
- Export capabilities

### 3. Enterprise Features
- Multi-user support
- Role-based access control
- Advanced analytics dashboard

### 4. Performance
- Query optimization suggestions
- Automatic indexing recommendations
- Cost optimization alerts

---

## 🐛 Troubleshooting

### Common Issues

1. **Local LLM Connection Failed**
   - Check if LLM server is running
   - Verify network connectivity
   - Check timeout settings

2. **BigQuery Permission Errors**
   - Verify service account permissions
   - Check IAM roles
   - Ensure APIs are enabled

3. **SQL Generation Errors**
   - Check prompt formatting
   - Verify table names
   - Review LLM response parsing

### Debug Mode
Set `LOG_LEVEL=debug` in environment variables for detailed logging.

---

## 📚 References

- [Google Cloud BigQuery Documentation](https://cloud.google.com/bigquery/docs)
- [Express.js Documentation](https://expressjs.com/)
- [Node.js Documentation](https://nodejs.org/docs/)
- [BigQuery SQL Reference](https://cloud.google.com/bigquery/docs/reference/standard-sql)

---

**Document Version**: 1.0  
**Last Updated**: September 19, 2025  
**Author**: BigQuery Local LLM POC Team
