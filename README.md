# BigQuery Local LLM POC - Conversational SQL

A proof-of-concept application that demonstrates using a local LLM within BigQuery Studio to enable conversational SQL queries. Users can ask questions in natural language, and the system automatically generates SQL, executes it in BigQuery, and returns results.

## 🚀 Features

- **Natural Language to SQL**: Convert conversational questions into BigQuery SQL queries using Local LLM
- **Real-time Execution**: Execute generated SQL queries directly in BigQuery
- **Interactive UI**: Clean, modern web interface for asking questions and viewing results
- **Query Logging**: Comprehensive logging of all queries for governance and analytics
- **Cost Tracking**: Monitor BigQuery usage costs for each query
- **Error Handling**: Robust error handling for ambiguous queries and permission issues
- **Sample Data**: Pre-loaded sample datasets for testing

## 📋 Prerequisites

### Google Cloud Setup

1. **Google Cloud Project**: Create a new GCP project or use an existing one
2. **Enable APIs**: Enable the following APIs in your project:
   ```bash
   gcloud services enable bigquery.googleapis.com
   gcloud services enable aiplatform.googleapis.com
   ```

3. **Service Account**: Create a service account with the following roles:
   - `BigQuery Admin` (or `BigQuery Data Editor` + `BigQuery Job User`)
   - `Vertex AI User`
   - `Storage Admin` (if using Cloud Storage for credentials)

4. **Authentication**: Download the service account key JSON file and set the path in your environment

### Required IAM Roles

For testing users, ensure they have these roles:
- `bigquery.user`
- `bigquery.jobUser` 
- `bigquery.dataViewer`

## 🛠️ Installation

1. **Clone and Setup**:
   ```bash
   cd bigquery-gemini-poc
   npm install
   ```

2. **Environment Configuration**:
   ```bash
   cp env.example .env
   ```
   
   Edit `.env` with your configuration:
   ```env
   GOOGLE_CLOUD_PROJECT_ID=your-project-id
   GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account-key.json
   BIGQUERY_DATASET_ID=local_llm_poc_dataset
   BIGQUERY_REGION=us-central1
LOCAL_LLM_MODEL_ID=meta-llama-3.1-8b-instruct
LOCAL_LLM_URL=http://10.168.168.94:3003
   PORT=8080
   ```

3. **Run Setup Script**:
   ```bash
   npm run setup
   ```

4. **Start the Application**:
   ```bash
   npm start
   ```

5. **Access the UI**: Open http://localhost:8080 in your browser

## 🎯 Usage

### Basic Usage

1. **Ask Questions**: Enter natural language questions in the text area
   - "Show me all sales in the North East region"
   - "What are the top 3 products by total sales amount?"
   - "How many customers do we have in each region?"

2. **View Results**: The system will:
   - Generate SQL using Gemini AI
   - Execute the query in BigQuery
   - Display results in a formatted table
   - Show execution metadata (time, cost, etc.)

3. **Review Generated SQL**: Each query shows the generated SQL for transparency

### Sample Questions

The application includes sample questions to get you started:
- Sales analysis by region
- Product performance metrics
- Customer segmentation
- Time-based analysis
- Revenue calculations

### Query History

- View your query history with execution details
- Track costs and performance over time
- Review failed queries for debugging

## 🏗️ Architecture

### Components

1. **Express Server** (`server.js`): Main application server
2. **BigQuery Service** (`src/services/bigquery.js`): Handles BigQuery operations
3. **Local LLM Service** (`src/services/localLLM.js`): Manages AI model interactions
4. **Query Logger** (`src/services/logger.js`): Logs queries for governance
5. **Web UI** (`public/index.html`): Interactive user interface

### Data Flow

```
User Question → Local LLM → SQL Generation → BigQuery Execution → Results Display
                     ↓
              Query Logging (Governance)
```

### Database Schema

The POC uses two sample tables:

**Sales Table**:
- `id` (INTEGER): Unique sale identifier
- `region` (STRING): Geographic region
- `product` (STRING): Product name
- `amount` (FLOAT): Sale amount
- `quantity` (INTEGER): Number of items
- `sale_date` (DATE): Date of sale
- `customer_id` (STRING): Customer reference

**Customers Table**:
- `customer_id` (STRING): Unique identifier
- `name` (STRING): Customer name
- `email` (STRING): Email address
- `region` (STRING): Geographic region
- `customer_type` (STRING): Customer tier
- `registration_date` (DATE): Registration date

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `GOOGLE_CLOUD_PROJECT_ID` | GCP Project ID | Required |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path to service account key | Required |
| `BIGQUERY_DATASET_ID` | BigQuery dataset name | `gemini_poc_dataset` |
| `BIGQUERY_REGION` | BigQuery region | `us-central1` |
| `LOCAL_LLM_MODEL_ID` | Local LLM model to use | `meta-llama-3.1-8b-instruct` |
| `LOCAL_LLM_URL` | Local LLM server URL | `http://10.168.168.94:3003` |
| `PORT` | Server port | `8080` |

### Local LLM Configuration

The application uses meta-llama-3.1-8b-instruct with optimized parameters:
- Temperature: 0.1 (for consistent SQL generation)
- Max Output Tokens: 1024
- Timeout: 30 seconds

## 📊 Monitoring & Governance

### Query Logging

All queries are logged to BigQuery with the following information:
- Query ID (unique identifier)
- User ID
- Original question
- Generated SQL
- Execution time
- Cost (USD)
- Row count
- Success/failure status
- Timestamp

### Analytics Endpoints

- `/api/history` - Get query history for a user
- Analytics queries available in the logger service for:
  - Total queries and success rates
  - Cost analysis by user
  - Most common questions
  - Performance metrics

## 🚨 Error Handling

### Common Error Scenarios

1. **Permission Errors**: Insufficient IAM roles
2. **SQL Generation Failures**: Ambiguous or complex questions
3. **Query Execution Errors**: Invalid SQL or missing tables
4. **LLM Connection Errors**: Local LLM server unavailable

### Error Recovery

- Automatic retry logic for transient failures
- Graceful degradation when services are unavailable
- Clear error messages for user guidance

## 🔒 Security Considerations

### SQL Injection Prevention

- Generated SQL is validated before execution
- Only SELECT queries are allowed
- Dangerous operations (DROP, DELETE, etc.) are blocked

### Access Control

- Service account authentication required
- IAM roles enforce proper permissions
- User identification for audit trails

## 🚀 Deployment

### Local Development

```bash
npm run dev  # Uses nodemon for auto-restart
```

### Cloud Functions Deployment

```bash
npm run deploy  # Deploys to Google Cloud Functions
```

### Docker Deployment

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
EXPOSE 8080
CMD ["npm", "start"]
```

## 📈 Performance Optimization

### BigQuery Optimization

- Use appropriate WHERE clauses
- Limit result sets when possible
- Optimize table schemas for common queries

### Local LLM Optimization

- Cache common SQL patterns
- Use lower temperature for consistency
- Implement query result caching

## 🧪 Testing

### Manual Testing

1. Use the sample questions provided
2. Test edge cases (ambiguous queries, invalid data)
3. Verify error handling scenarios

### Sample Test Cases

```javascript
// Test cases to verify
const testQuestions = [
  "Show me all sales",
  "What is the total revenue?",
  "Which region has the most customers?",
  "Show me sales from last month",
  "What are the top 5 products?"
];
```

## 📚 API Reference

### Endpoints

- `POST /api/query` - Execute conversational SQL query
- `GET /api/history` - Get query history
- `GET /api/schema` - Get dataset schema
- `POST /api/setup` - Setup sample data
- `GET /health` - Health check

### Request/Response Formats

**Query Request**:
```json
{
  "question": "Show me sales in North East region",
  "userId": "user123"
}
```

**Query Response**:
```json
{
  "queryId": "uuid",
  "question": "Show me sales in North East region",
  "sql": "SELECT * FROM sales WHERE region = 'North East'",
  "explanation": "This query returns all sales records from the North East region",
  "data": [...],
  "metadata": {
    "executionTime": 150,
    "cost": 0.000001,
    "rowCount": 25
  }
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details

## 🆘 Troubleshooting

### Common Issues

1. **Authentication Errors**:
   - Verify service account key path
   - Check IAM roles and permissions
   - Ensure APIs are enabled

2. **BigQuery Errors**:
   - Verify dataset exists
   - Check table schemas
   - Confirm region settings

3. **Local LLM Errors**:
   - Check LLM server connectivity
   - Verify model availability
   - Confirm server is running

### Debug Mode

Set `LOG_LEVEL=debug` in your environment for detailed logging.

## 📞 Support

For issues and questions:
1. Check the troubleshooting section
2. Review the error logs
3. Verify your GCP setup
4. Create an issue in the repository

---

**Built with ❤️ using Google Cloud BigQuery and Local LLM**
