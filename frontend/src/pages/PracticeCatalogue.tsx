import React from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, ArrowRight, Table, Database, BarChart3, Code2 } from 'lucide-react';

export const PracticeCatalogue: React.FC = () => {
  const domains = [
    {
      id: 'excel',
      name: 'Microsoft Excel',
      icon: Table,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      description: 'Master advanced lookup formulas (XLOOKUP, INDEX/MATCH), 2-variable sensitivity tables, dynamic financial models, and IRR projections.',
      topics: ['Lookup Functions', 'Financial Modeling', 'Pivot Tables', 'Data Cleaning'],
      questionCount: 12,
    },
    {
      id: 'sql',
      name: 'SQL (Structured Query Language)',
      icon: Database,
      color: 'text-sky-600 bg-sky-50 border-sky-200',
      description: 'Practice complex analytics queries with CTEs, window functions (ROW_NUMBER, DENSE_RANK), joins, subqueries, and HAVING filters.',
      topics: ['Window Functions', 'Common Table Expressions', 'Aggregations', 'Partitioning'],
      questionCount: 15,
    },
    {
      id: 'power_bi',
      name: 'Microsoft Power BI',
      icon: BarChart3,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
      description: 'Deep dive into Star Schema data modeling, DAX time intelligence (CALCULATE, DATEADD), MoM Growth %, and interactive dashboards.',
      topics: ['Star Schema', 'DAX Measures', 'Time Intelligence', 'Cross Filtering'],
      questionCount: 8,
    },
    {
      id: 'python',
      name: 'Python for Data Analysis',
      icon: Code2,
      color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
      description: 'Strengthen data manipulation with Pandas, vectorized missing value imputation, text cleaning, data type casting, and filtering logic.',
      topics: ['Pandas Operations', 'Missing Value Imputation', 'Data Cleaning', 'DataFrames'],
      questionCount: 14,
    },
  ];

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div>
          <span className="text-2xs font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-indigo-50 text-indigo-700">
            Ungraded Learning Environment
          </span>
          <h1 className="text-2xl font-extrabold text-slate-900 mt-1">
            Domain Practice Catalogue
          </h1>
          <p className="text-xs text-slate-500">
            Unlimited practice attempts with instant feedback and explanations. Scores never affect official records.
          </p>
        </div>

        <Link
          to="/student/practice/sandbox"
          className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-2 shadow-xs transition cursor-pointer self-start sm:self-center"
        >
          <Sparkles className="w-4 h-4" /> Open In-Browser Code Sandbox (SQL & Python)
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {domains.map((dom) => {
          const Icon = dom.icon;
          return (
            <div
              key={dom.id}
              className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs hover:border-slate-300 transition flex flex-col justify-between space-y-4"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className={`p-2.5 rounded-xl border ${dom.color}`}>
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-mono font-medium px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    {dom.questionCount} Questions Available
                  </span>
                </div>

                <div>
                  <h3 className="text-base font-bold text-slate-900">{dom.name}</h3>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">{dom.description}</p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {dom.topics.map((t, idx) => (
                    <span key={idx} className="text-2xs font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                      {t}
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                <span className="text-2xs text-slate-400 font-medium">Camera Disabled</span>
                <Link
                  to={`/student/practice/${dom.id}`}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs rounded-xl flex items-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Start Practice <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
