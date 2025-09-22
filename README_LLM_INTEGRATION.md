# LLM Integration Guide - BigQuery POC

## 🎯 Quick Answer: Where Gemini "Thinks" and Generates SQL

### **Main Files:**
1. **`src/services/gemini.js`** - Complete Gemini integration
2. **`server.js`** - Main orchestration (lines 95-97)
3. **`debug-gemini-thinking.js`** - Debug script to monitor Gemini's process

### **Key Methods:**
- **`buildPrompt()`** (lines 213-241) - Constructs the prompt sent to Gemini
- **`callGeminiAPI()`** (lines 76-120) - Makes the actual API call where Gemini "thinks"
- **`parseResponse()`** (lines 130-180) - Processes Gemini's response
- **`fixTableNames()`** (lines 185-205) - Post-processes the SQL

## 🚀 How to Monitor Gemini's Thinking Process

### **Option 1: Use the Debug Script**
```bash
# Run the debug script to see Gemini's complete thinking process
node debug-gemini-thinking.js "Your question here"

# Example:
node debug-gemini-thinking.js "Show me the top 3 products by sales"
```

### **Option 2: Check Server Logs**
When you run queries through the API, look for these console outputs:
```bash
[Gemini] Generating SQL for question: "Your question"
[Gemini] Raw response: SQL: SELECT ... EXPLANATION: ...
[Gemini] Generated SQL: SELECT ...
```

### **Option 3: Add Debug Logging**
Add this to `src/services/gemini.js` in the `buildPrompt()` method:
```javascript
buildPrompt(question, schemaContext) {
  const prompt = `...`; // your prompt here
  console.log('=== GEMINI PROMPT DEBUG ===');
  console.log('Full prompt sent to Gemini:');
  console.log(prompt);
  console.log('=== END PROMPT DEBUG ===');
  return prompt;
}
```

## 📊 Data Flow Process

```
User Question
     ↓
server.js (lines 95-97) - LLM selection
     ↓
geminiService.generateSQL(question)
     ↓
buildPrompt() - Constructs prompt with schema + instructions
     ↓
callGeminiAPI() - Gemini "thinks" and generates response
     ↓
parseResponse() - Extracts SQL and explanation
     ↓
fixTableNames() - Post-processes SQL for BigQuery
     ↓
BigQuery execution
     ↓
Results returned to user
```

## 🧠 Prompt Engineering Strategy

### **Current Prompt Structure:**
1. **Role**: "You are a SQL expert assistant"
2. **Schema**: Database structure and field descriptions
3. **Instructions**: 10 specific rules for SQL generation
4. **Format**: Structured output requirements
5. **Example**: Concrete example with expected output

### **Training Opportunities:**
1. **Add more examples** in the prompt
2. **Implement few-shot learning** with query pairs
3. **Add domain-specific instructions** for your data
4. **Include error handling patterns** in prompts
5. **Use chain-of-thought prompting** for complex queries

## 🔧 Files for Training and Improvement

### **Core Integration Files:**
- **`src/services/gemini.js`** - Main Gemini service
- **`src/services/localLLM.js`** - Local LLM service
- **`server.js`** - Orchestration and logging

### **Documentation Files:**
- **`LLM_DATA_FLOW_DOCUMENTATION.md`** - Complete technical documentation
- **`GEMINI_PROMPT_DEBUGGING.md`** - Debugging and monitoring guide
- **`debug-gemini-thinking.js`** - Interactive debug script

### **Configuration Files:**
- **`.env`** - API keys and configuration
- **`package.json`** - Dependencies and scripts

## 🎯 Training and Improvement Areas

### **1. Prompt Engineering**
- **Location**: `src/services/gemini.js:buildPrompt()`
- **Current**: Basic prompt with schema and instructions
- **Improvement**: Add more examples, few-shot learning, chain-of-thought

### **2. Response Processing**
- **Location**: `src/services/gemini.js:parseResponse()`
- **Current**: Basic parsing for SQL and explanation
- **Improvement**: Better error handling, SQL validation, query optimization

### **3. Feedback Loop**
- **Location**: `src/services/logger.js`
- **Current**: Logs all queries with metadata
- **Improvement**: Collect user corrections, track success rates, A/B testing

### **4. Model Fine-tuning**
- **Current**: Uses pre-trained models
- **Improvement**: Collect high-quality query pairs, fine-tune on your domain

## 📈 Monitoring and Analytics

### **Query History Analysis**
```sql
-- View all queries by LLM provider
SELECT 
  llm_provider,
  COUNT(*) as query_count,
  AVG(execution_time_ms) as avg_execution_time,
  SUM(cost_usd) as total_cost
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`
GROUP BY llm_provider;

-- View failed queries for debugging
SELECT 
  question,
  sql,
  error,
  llm_provider,
  timestamp
FROM `carbide-bonsai-452119-q1.local_llm_poc_dataset.query_logs`
WHERE success = false
ORDER BY timestamp DESC;
```

### **Performance Metrics**
- **Query Success Rate**: Track successful vs failed queries
- **Execution Time**: Monitor query performance
- **Cost Analysis**: Track BigQuery usage costs
- **SQL Quality**: Analyze generated SQL patterns

## 🚀 Next Steps for Training

1. **Collect Query Pairs**: Gather high-quality question-SQL pairs
2. **Implement Feedback Loop**: Allow users to correct generated SQL
3. **A/B Testing**: Test different prompt strategies
4. **Domain Adaptation**: Add domain-specific examples and instructions
5. **Model Fine-tuning**: Train custom models on your data
6. **Automated Testing**: Create test suites for prompt changes

## 🛠️ Quick Start Commands

```bash
# Start the server
npm start

# Debug Gemini thinking process
node debug-gemini-thinking.js "Your question here"

# Test both LLM providers
curl -X POST http://localhost:8080/api/query \
  -H "Content-Type: application/json" \
  -d '{"question": "Your question", "llmProvider": "gemini"}'

# View query history
curl "http://localhost:8080/api/history?userId=test-user&limit=10"
```

This guide provides everything you need to understand, monitor, and improve the LLM integration in your BigQuery POC!
