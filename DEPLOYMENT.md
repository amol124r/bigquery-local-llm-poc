# Deployment Guide - BigQuery Gemini POC

This guide covers various deployment options for the BigQuery Gemini POC application.

## 🏗️ Deployment Options

### 1. Local Development

**Prerequisites**:
- Node.js 18+
- Google Cloud SDK
- Service account credentials

**Steps**:
```bash
# Install dependencies
npm install

# Configure environment
cp env.example .env
# Edit .env with your settings

# Setup BigQuery resources
npm run setup

# Start development server
npm run dev
```

**Access**: http://localhost:8080

### 2. Google Cloud Functions

**Advantages**:
- Serverless scaling
- Pay-per-use pricing
- Automatic HTTPS
- Easy CI/CD integration

**Deployment**:
```bash
# Install Cloud Functions CLI
npm install -g @google-cloud/functions-framework

# Deploy function
gcloud functions deploy bigquery-gemini-poc \
  --runtime nodejs18 \
  --trigger-http \
  --allow-unauthenticated \
  --memory 1GB \
  --timeout 540s \
  --set-env-vars GOOGLE_CLOUD_PROJECT_ID=your-project-id
```

**Configuration**:
- Memory: 1GB (recommended for Gemini API calls)
- Timeout: 540s (for complex queries)
- Region: us-central1 (matches BigQuery region)

### 3. Google Cloud Run

**Advantages**:
- Container-based deployment
- Better for complex applications
- More control over runtime environment

**Dockerfile**:
```dockerfile
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./
RUN npm ci --only=production

# Copy application code
COPY . .

# Create non-root user
RUN addgroup -g 1001 -S nodejs
RUN adduser -S nodejs -u 1001
USER nodejs

EXPOSE 8080

CMD ["npm", "start"]
```

**Deployment**:
```bash
# Build and push container
gcloud builds submit --tag gcr.io/PROJECT_ID/bigquery-gemini-poc

# Deploy to Cloud Run
gcloud run deploy bigquery-gemini-poc \
  --image gcr.io/PROJECT_ID/bigquery-gemini-poc \
  --platform managed \
  --region us-central1 \
  --allow-unauthenticated \
  --memory 1Gi \
  --timeout 900 \
  --set-env-vars GOOGLE_CLOUD_PROJECT_ID=your-project-id
```

### 4. Google App Engine

**Advantages**:
- Fully managed platform
- Automatic scaling
- Built-in monitoring

**app.yaml**:
```yaml
runtime: nodejs18
service: bigquery-gemini-poc

env_variables:
  GOOGLE_CLOUD_PROJECT_ID: your-project-id
  BIGQUERY_DATASET_ID: gemini_poc_dataset
  BIGQUERY_REGION: us-central1
  GEMINI_MODEL_ID: gemini-1.5-pro
  GEMINI_LOCATION: us-central1

automatic_scaling:
  min_instances: 0
  max_instances: 10
  target_cpu_utilization: 0.6

resources:
  cpu: 1
  memory_gb: 1
```

**Deployment**:
```bash
gcloud app deploy
```

## 🔧 Environment Configuration

### Required Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `GOOGLE_CLOUD_PROJECT_ID` | GCP Project ID | `my-project-123` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Service account key path | `/path/to/key.json` |
| `BIGQUERY_DATASET_ID` | BigQuery dataset | `gemini_poc_dataset` |
| `BIGQUERY_REGION` | BigQuery region | `us-central1` |
| `GEMINI_MODEL_ID` | Gemini model | `gemini-1.5-pro` |
| `GEMINI_LOCATION` | Gemini API location | `us-central1` |

### Optional Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `8080` |
| `LOG_LEVEL` | Logging level | `info` |
| `ALLOWED_ORIGINS` | CORS origins | `*` |

## 🔐 Security Configuration

### Service Account Setup

1. **Create Service Account**:
```bash
gcloud iam service-accounts create bigquery-gemini-poc \
  --display-name="BigQuery Gemini POC Service Account"
```

2. **Assign Roles**:
```bash
# BigQuery roles
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="serviceAccount:bigquery-gemini-poc@PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/bigquery.admin"

# Vertex AI roles
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="serviceAccount:bigquery-gemini-poc@PROJECT_ID.iam.gserviceaccount.com" \
  --role="roles/aiplatform.user"
```

3. **Create and Download Key**:
```bash
gcloud iam service-accounts keys create key.json \
  --iam-account=bigquery-gemini-poc@PROJECT_ID.iam.gserviceaccount.com
```

### IAM Roles for Users

For end users accessing the application:

```bash
# Basic BigQuery access
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="user:user@example.com" \
  --role="roles/bigquery.user"

# Job execution
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="user:user@example.com" \
  --role="roles/bigquery.jobUser"

# Data viewing
gcloud projects add-iam-policy-binding PROJECT_ID \
  --member="user:user@example.com" \
  --role="roles/bigquery.dataViewer"
```

## 📊 Monitoring Setup

### Cloud Logging

Enable structured logging:
```javascript
// In your application
const winston = require('winston');

const logger = winston.createLogger({
  level: 'info',
  format: winston.format.json(),
  transports: [
    new winston.transports.Console()
  ]
});
```

### Cloud Monitoring

Create custom metrics:
```javascript
// Query execution metrics
const monitoring = require('@google-cloud/monitoring');
const client = new monitoring.MetricServiceClient();

async function recordQueryMetric(queryId, executionTime, cost) {
  const request = {
    name: client.projectPath(PROJECT_ID),
    timeSeries: [{
      metric: {
        type: 'custom.googleapis.com/bigquery_gemini_poc/query_execution',
        labels: {
          query_id: queryId
        }
      },
      points: [{
        interval: {
          endTime: {
            seconds: Date.now() / 1000
          }
        },
        value: {
          doubleValue: executionTime
        }
      }]
    }]
  };
  
  await client.createTimeSeries(request);
}
```

### Error Reporting

Enable error reporting:
```javascript
const { ErrorReporting } = require('@google-cloud/error-reporting');
const errors = new ErrorReporting();

// Report errors
app.use(errors.express);
```

## 🚀 CI/CD Pipeline

### GitHub Actions

**.github/workflows/deploy.yml**:
```yaml
name: Deploy to Cloud Run

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    
    steps:
    - uses: actions/checkout@v3
    
    - name: Setup Node.js
      uses: actions/setup-node@v3
      with:
        node-version: '18'
        
    - name: Install dependencies
      run: npm ci
      
    - name: Run tests
      run: npm test
      
    - name: Build container
      run: |
        gcloud builds submit --tag gcr.io/${{ secrets.GCP_PROJECT_ID }}/bigquery-gemini-poc
        
    - name: Deploy to Cloud Run
      run: |
        gcloud run deploy bigquery-gemini-poc \
          --image gcr.io/${{ secrets.GCP_PROJECT_ID }}/bigquery-gemini-poc \
          --platform managed \
          --region us-central1 \
          --allow-unauthenticated
      env:
        GCLOUD_PROJECT: ${{ secrets.GCP_PROJECT_ID }}
        GCLOUD_SA_KEY: ${{ secrets.GCP_SA_KEY }}
```

### Cloud Build

**cloudbuild.yaml**:
```yaml
steps:
  # Install dependencies
  - name: 'node:18'
    entrypoint: 'npm'
    args: ['ci']
    
  # Run tests
  - name: 'node:18'
    entrypoint: 'npm'
    args: ['test']
    
  # Build container
  - name: 'gcr.io/cloud-builders/docker'
    args: ['build', '-t', 'gcr.io/$PROJECT_ID/bigquery-gemini-poc', '.']
    
  # Push container
  - name: 'gcr.io/cloud-builders/docker'
    args: ['push', 'gcr.io/$PROJECT_ID/bigquery-gemini-poc']
    
  # Deploy to Cloud Run
  - name: 'gcr.io/google.com/cloudsdktool/cloud-sdk'
    entrypoint: 'gcloud'
    args: [
      'run', 'deploy', 'bigquery-gemini-poc',
      '--image', 'gcr.io/$PROJECT_ID/bigquery-gemini-poc',
      '--platform', 'managed',
      '--region', 'us-central1',
      '--allow-unauthenticated'
    ]
```

## 🔍 Health Checks

### Application Health Check

**Endpoint**: `GET /health`

**Response**:
```json
{
  "status": "healthy",
  "timestamp": "2024-01-15T10:30:00Z",
  "services": {
    "bigquery": "connected",
    "gemini": "ready"
  }
}
```

### Load Balancer Health Check

For Cloud Run/App Engine:
```bash
gcloud run services update bigquery-gemini-poc \
  --region us-central1 \
  --health-check-path /health
```

## 📈 Scaling Configuration

### Cloud Run Scaling

```bash
gcloud run services update bigquery-gemini-poc \
  --region us-central1 \
  --min-instances 1 \
  --max-instances 10 \
  --concurrency 100 \
  --cpu-throttling
```

### App Engine Scaling

```yaml
automatic_scaling:
  min_instances: 1
  max_instances: 10
  target_cpu_utilization: 0.6
  target_throughput_utilization: 0.6
```

## 💰 Cost Optimization

### BigQuery Costs

- Use `LIMIT` clauses to reduce data processing
- Implement query result caching
- Use appropriate data types to reduce storage costs
- Schedule expensive queries during off-peak hours

### Gemini API Costs

- Cache common SQL patterns
- Use lower temperature settings for consistency
- Implement request deduplication
- Monitor API usage and set quotas

### Infrastructure Costs

- Use Cloud Functions for sporadic usage
- Use Cloud Run for consistent usage
- Implement auto-scaling to minimize idle instances
- Use preemptible instances for non-critical workloads

## 🔧 Troubleshooting

### Common Deployment Issues

1. **Authentication Errors**:
   - Verify service account permissions
   - Check environment variable configuration
   - Ensure APIs are enabled

2. **Memory Issues**:
   - Increase memory allocation
   - Optimize application code
   - Use streaming for large datasets

3. **Timeout Issues**:
   - Increase timeout settings
   - Optimize query performance
   - Implement query cancellation

### Debug Commands

```bash
# Check service status
gcloud run services describe bigquery-gemini-poc --region us-central1

# View logs
gcloud logging read "resource.type=cloud_run_revision" --limit 50

# Check BigQuery usage
bq query --use_legacy_sql=false "SELECT * FROM \`project.dataset.query_logs\` ORDER BY timestamp DESC LIMIT 10"
```

## 📋 Pre-deployment Checklist

- [ ] All environment variables configured
- [ ] Service account permissions verified
- [ ] APIs enabled in GCP project
- [ ] BigQuery dataset and tables created
- [ ] Sample data loaded
- [ ] Health check endpoint working
- [ ] Error handling implemented
- [ ] Logging configured
- [ ] Monitoring setup
- [ ] Security review completed
- [ ] Performance testing done
- [ ] Cost estimates calculated

---

**Ready to deploy! 🚀**
