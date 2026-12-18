import React, { useState } from 'react';
import { Database, Code2, Play, RefreshCw, CheckCircle2, AlertCircle, ArrowLeft, Table } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SqlPracticeEngine, SqlQueryResult } from '../services/sqlPracticeEngine';
import { PythonPracticeEngine, PythonExecutionResult } from '../services/pythonPracticeEngine';

const sqlEngine = new SqlPracticeEngine();
const pythonEngine = new PythonPracticeEngine();

export const PracticeSandboxPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'sql' | 'python'>('sql');

  // SQL State
  const [sqlQuery, setSqlQuery] = useState<string>(`-- Write an ANSI SQL query with a CTE to rank customers by spending
WITH RankedCustomers AS (
    SELECT 
        c.id, 
        c.name, 
        c.region_id, 
        SUM(o.order_total) AS total_spent,
        DENSE_RANK() OVER (PARTITION BY c.region_id ORDER BY SUM(o.order_total) DESC) as regional_rank
    FROM customers c
    JOIN orders o ON c.id = o.customer_id
    GROUP BY c.id, c.name, c.region_id
)
SELECT id, name, region_id, total_spent, regional_rank
FROM RankedCustomers
WHERE regional_rank <= 2;`);
  const [sqlResult, setSqlResult] = useState<SqlQueryResult | null>(null);
  const [sqlExecuting, setSqlExecuting] = useState(false);

  // Python State
  const [pythonCode, setPythonCode] = useState<string>(`import pandas as pd
import numpy as np

def clean_transaction_data(df):
    """
    1. Strip column whitespace
    2. Convert transaction_date to datetime
    3. Filter out negative or null amounts
    4. Return sorted DataFrame
    """
    df.columns = df.columns.str.strip()
    df['transaction_date'] = pd.to_datetime(df['transaction_date'])
    clean_df = df[df['amount'].notna() & (df['amount'] > 0)]
    return clean_df.sort_values(by='transaction_date')

# Test function with sample transaction DataFrame
result = clean_transaction_data(df)
`);
  const [pythonResult, setPythonResult] = useState<PythonExecutionResult | null>(null);
  const [pythonExecuting, setPythonExecuting] = useState(false);

  const handleRunSql = async () => {
    setSqlExecuting(true);
    const res = await sqlEngine.executeQuery(sqlQuery);
    setSqlResult(res);
    setSqlExecuting(false);
  };

  const handleRunPython = async () => {
    setPythonExecuting(true);
    const res = await pythonEngine.executeScript(pythonCode);
    setPythonResult(res);
    setPythonExecuting(false);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
            Client-Side Practice Sandbox
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            In-Browser Code Execution (SQL & Python)
          </h1>
          <p className="text-xs text-slate-500">
            Interactive sandboxes executing locally in browser memory. Zero cloud server compute and zero cost.
          </p>
        </div>

        <Link
          to="/student/practice"
          className="text-xs font-semibold text-slate-600 hover:text-slate-900 flex items-center gap-1.5 self-start sm:self-center"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Practice Catalogue
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 bg-slate-100 rounded-xl w-fit">
        <button
          onClick={() => setActiveTab('sql')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === 'sql'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>In-Browser SQL Engine (sql.js)</span>
        </button>

        <button
          onClick={() => setActiveTab('python')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
            activeTab === 'python'
              ? 'bg-white text-indigo-700 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>In-Browser Python Engine (Pyodide)</span>
        </button>
      </div>

      {/* SQL Tab Content */}
      {activeTab === 'sql' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-indigo-600" /> SQL Query Editor
                </span>
                <span className="text-2xs font-mono text-slate-400">In-Memory SQLite Sandbox</span>
              </div>

              <textarea
                rows={12}
                value={sqlQuery}
                onChange={(e) => setSqlQuery(e.target.value)}
                className="w-full p-4 font-mono text-xs bg-slate-900 text-slate-100 rounded-xl border border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden leading-relaxed"
              />

              <div className="flex justify-between items-center pt-2">
                <span className="text-2xs text-slate-500">Sample schema: `customers`, `orders`</span>
                <button
                  onClick={handleRunSql}
                  disabled={sqlExecuting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-xs transition"
                >
                  {sqlExecuting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>Execute SQL Query</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Table className="w-4 h-4 text-indigo-600" /> Query Output Table
                </span>
                {sqlResult && (
                  <span className="text-2xs font-mono text-slate-500">
                    {sqlResult.rowCount} rows in {sqlResult.executionTimeMs}ms
                  </span>
                )}
              </div>

              {sqlResult?.error ? (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{sqlResult.error}</span>
                </div>
              ) : sqlResult ? (
                <div className="overflow-x-auto max-h-80 overflow-y-auto">
                  <table className="w-full text-left text-2xs font-mono border border-slate-200 rounded-lg">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase">
                      <tr>
                        {sqlResult.columns.map((col, idx) => (
                          <th key={idx} className="p-2 border-r border-slate-200 last:border-r-0">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {sqlResult.values.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50">
                          {row.map((val, cIdx) => (
                            <td key={cIdx} className="p-2 border-r border-slate-100 last:border-r-0">
                              {val ?? 'NULL'}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Click "Execute SQL Query" to run your query in-browser.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Python Tab Content */}
      {activeTab === 'python' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <Code2 className="w-4 h-4 text-indigo-600" /> Python Code Editor
                </span>
                <span className="text-2xs font-mono text-slate-400">In-Browser Pyodide Sandbox</span>
              </div>

              <textarea
                rows={12}
                value={pythonCode}
                onChange={(e) => setPythonCode(e.target.value)}
                className="w-full p-4 font-mono text-xs bg-slate-900 text-slate-100 rounded-xl border border-slate-700 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden leading-relaxed"
              />

              <div className="flex justify-between items-center pt-2">
                <span className="text-2xs text-slate-500">Pre-imported: `pandas as pd`, `numpy as np`</span>
                <button
                  onClick={handleRunPython}
                  disabled={pythonExecuting}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-2 cursor-pointer shadow-xs transition"
                >
                  {pythonExecuting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  <span>Run Python Script</span>
                </button>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-indigo-600" /> Python stdout & Output
                </span>
                {pythonResult && (
                  <span className="text-2xs font-mono text-slate-500">
                    Execution: {pythonResult.executionTimeMs}ms
                  </span>
                )}
              </div>

              {pythonResult?.error ? (
                <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>{pythonResult.error}</span>
                </div>
              ) : pythonResult ? (
                <pre className="p-4 bg-slate-950 text-emerald-400 font-mono text-2xs rounded-xl overflow-x-auto border border-slate-800 leading-relaxed max-h-80 overflow-y-auto">
                  {pythonResult.stdout}
                </pre>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  Click "Run Python Script" to execute in client sandbox.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
