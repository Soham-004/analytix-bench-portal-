import React, { useState } from 'react';
import { 
  FileText, TrendingUp, BarChart2, PieChart, Users, CheckCircle, 
  Calendar, Download, Star, Sparkles, Layers, Settings, CreditCard, 
  Bell, Search, Share2, Sliders, Database, ArrowUpRight, Lock, 
  Megaphone, AlertTriangle, ChevronRight, Check, RefreshCw
} from 'lucide-react';
import { useSession } from '../context/SessionContext';

import { UserRole } from '../types';

interface PicOneDarkViewProps {
  onActionClick?: () => void;
  actionLabel?: string;
  role: UserRole;
}

export const PicOneDarkView: React.FC<PicOneDarkViewProps> = ({
  onActionClick,
  actionLabel,
  role,
}) => {
  const { currentUser: signedInUser } = useSession();
  const currentUser = signedInUser!;
  const [activeCategoryFilter, setActiveCategoryFilter] = useState('All');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiGeneratedSuccess, setAiGeneratedSuccess] = useState(false);
  const [scheduledToggles, setScheduledToggles] = useState<Record<string, boolean>>({
    'daily-exec': true,
    'weekly-growth': true,
    'marketing-perf': true,
    'monthly-board': true,
    'quarterly-review': false,
  });

  const toggleScheduled = (id: string) => {
    setScheduledToggles(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const handleGenerateAiReport = (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiGeneratedSuccess(true);
    setTimeout(() => setAiGeneratedSuccess(false), 4000);
  };

  const reportLibraryItems = [
    {
      id: 'rep-1',
      title: 'Revenue Summary',
      category: 'Revenue',
      description: 'Overview of revenue performance, student enrollments, and cohort velocity.',
      iconBg: 'bg-indigo-600',
      iconText: '$',
      formats: ['PDF', 'XLSX'],
      lastRun: '2h ago',
      starred: true,
    },
    {
      id: 'rep-2',
      title: 'Customer Retention',
      category: 'Customer',
      description: 'Analyze learner retention, module completion rates, and active engagement metrics.',
      iconBg: 'bg-blue-500',
      iconText: '👤',
      formats: ['PDF', 'XLSX'],
      lastRun: '52 min ago',
      starred: true,
    },
    {
      id: 'rep-3',
      title: 'Acquisition Analysis',
      category: 'Marketing',
      description: 'Detailed breakdown of learner acquisition channels and candidate signups.',
      iconBg: 'bg-emerald-500',
      iconText: '📈',
      formats: ['PDF', 'XLSX'],
      lastRun: '52 min ago',
      starred: false,
    },
    {
      id: 'rep-4',
      title: 'Campaign Performance',
      category: 'Marketing',
      description: 'Performance insights for assessment campaigns and diagnostic evaluations.',
      iconBg: 'bg-emerald-600',
      iconText: '📢',
      formats: ['PDF', 'XLSX'],
      lastRun: '1d ago',
      starred: false,
    },
    {
      id: 'rep-5',
      title: 'Account Health Report',
      category: 'Operations',
      description: 'Health scores and infrastructure usage overview across database and storage.',
      iconBg: 'bg-amber-500',
      iconText: '⚠️',
      formats: ['PDF', 'XLSX'],
      lastRun: '3d ago',
      starred: true,
    },
    {
      id: 'rep-6',
      title: 'Executive Overview',
      category: 'Operations',
      description: 'High level KPI summary for academic directors, pass turnouts, and quotas.',
      iconBg: 'bg-purple-600',
      iconText: '🔒',
      formats: ['PDF', 'XLSX'],
      lastRun: '3d ago',
      starred: false,
    },
  ];

  const filteredReports = activeCategoryFilter === 'All' 
    ? reportLibraryItems 
    : reportLibraryItems.filter(r => r.category.toLowerCase() === activeCategoryFilter.toLowerCase());

  return (
    <div className="space-y-6 text-slate-100">
      {/* Page Title & Subtitle Matching Pic 1 */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
          Reports
        </h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1">
          Create, schedule, and manage your business reports.
        </p>
      </div>

      {/* Row 1: Report Distribution & 3 KPI Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Report Distribution Card (4 colorful blocks) */}
        <div className="lg:col-span-5 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-white mb-4">
            Report Distribution
          </h2>
          <div className="grid grid-cols-2 gap-3.5">
            {/* Purple: Revenue Reports */}
            <div className="bg-[#5B50E6] p-4 rounded-xl flex flex-col justify-between h-28 text-white shadow-md">
              <div className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
                $
              </div>
              <div>
                <p className="text-2xs font-medium text-white/80 leading-tight">Revenue Reports</p>
                <p className="text-xl font-extrabold mt-0.5">42%</p>
              </div>
            </div>

            {/* Blue: Customer Reports */}
            <div className="bg-[#38BDF8] p-4 rounded-xl flex flex-col justify-between h-28 text-white shadow-md">
              <div className="w-6 h-6 rounded-lg bg-white/20 flex items-center justify-center font-bold text-xs">
                👤
              </div>
              <div>
                <p className="text-2xs font-medium text-white/90 leading-tight">Customer Reports</p>
                <p className="text-xl font-extrabold mt-0.5">28%</p>
              </div>
            </div>

            {/* Emerald: Marketing Reports */}
            <div className="bg-[#10B981] p-3 rounded-xl flex flex-col justify-between h-20 text-white shadow-md">
              <div className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-xs">
                📢
              </div>
              <div>
                <p className="text-3xs font-medium text-white/90 leading-none">Marketing Reports</p>
                <p className="text-base font-bold mt-0.5">17%</p>
              </div>
            </div>

            {/* Orange: Operations Reports */}
            <div className="bg-[#F97316] p-3 rounded-xl flex flex-col justify-between h-20 text-white shadow-md">
              <div className="w-5 h-5 rounded-md bg-white/20 flex items-center justify-center text-xs">
                ⚙️
              </div>
              <div>
                <p className="text-3xs font-medium text-white/90 leading-none">Operations Reports</p>
                <p className="text-base font-bold mt-0.5">13%</p>
              </div>
            </div>
          </div>
        </div>

        {/* Reports Generated KPI Card with spark bars */}
        <div className="lg:col-span-2.5 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-300">Reports Generated</p>
            <div className="flex items-baseline justify-between mt-1">
              <p className="text-2xl font-bold text-white">156</p>
              {/* Sparkline mini bars */}
              <div className="flex items-end gap-1 h-7">
                {[40, 65, 55, 80, 70, 95, 100].map((h, i) => (
                  <div 
                    key={i} 
                    className="w-1.5 bg-indigo-500 rounded-xs"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
            <p className="text-2xs text-emerald-400 font-medium mt-1 flex items-center gap-1">
              <span>↑ 18.2%</span> <span className="text-slate-500 font-normal">vs Apr 1 - Apr 30</span>
            </p>
          </div>

          <div className="pt-4 border-t border-white/5 space-y-1.5 text-2xs">
            <div className="flex justify-between text-slate-400">
              <span>Scheduled</span>
              <span className="font-semibold text-slate-200">48</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>On-demand</span>
              <span className="font-semibold text-slate-200">92</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Shared</span>
              <span className="font-semibold text-slate-200">16</span>
            </div>
          </div>
        </div>

        {/* Reports Viewed KPI Card with spark bars */}
        <div className="lg:col-span-2.5 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-300">Reports Viewed</p>
            <div className="flex items-baseline justify-between mt-1">
              <p className="text-2xl font-bold text-white">2,540</p>
              {/* Sparkline mini bars */}
              <div className="flex items-end gap-1 h-7">
                {[30, 50, 45, 70, 85, 75, 95].map((h, i) => (
                  <div 
                    key={i} 
                    className="w-1.5 bg-emerald-500 rounded-xs"
                    style={{ height: `${h}%` }}
                  />
                ))}
              </div>
            </div>
            <p className="text-2xs text-emerald-400 font-medium mt-1 flex items-center gap-1">
              <span>↑ 22.6%</span> <span className="text-slate-500 font-normal">vs Apr 1 - Apr 30</span>
            </p>
          </div>

          <div className="pt-4 border-t border-white/5 space-y-1.5 text-2xs">
            <div className="flex justify-between text-slate-400">
              <span>By you</span>
              <span className="font-semibold text-slate-200">1,128</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>By team</span>
              <span className="font-semibold text-slate-200">1,152</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>External</span>
              <span className="font-semibold text-slate-200">260</span>
            </div>
          </div>
        </div>

        {/* Data Sources Card */}
        <div className="lg:col-span-2 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <p className="text-xs font-semibold text-slate-300">Data Sources</p>
            <p className="text-2xl font-bold text-white mt-1">12</p>
            <p className="text-2xs text-slate-400 mt-0.5">Active integrations</p>

            {/* Integration Logos / Icons */}
            <div className="flex items-center gap-1.5 mt-4">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs border border-emerald-500/30">
                S
              </div>
              <div className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center font-bold text-xs border border-white/10">
                🐙
              </div>
              <div className="w-7 h-7 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs border border-purple-500/30">
                #
              </div>
              <div className="w-7 h-7 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs border border-blue-500/30">
                🐦
              </div>
              <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center font-bold text-xs border border-white/10">
                🗄️
              </div>
              <div className="w-6 h-6 rounded-lg bg-white/5 text-slate-400 flex items-center justify-center text-3xs border border-white/5 font-mono">
                +7
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-white/5">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-400 text-3xs font-semibold border border-emerald-500/20">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              All sources connected
            </span>
          </div>
        </div>
      </div>

      {/* Row 2: Report Library, Scheduled Reports, AI Report Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Report Library (6 cards in 2x3 grid) */}
        <div className="lg:col-span-5 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-white">Report Library</h2>
            <div className="flex items-center gap-2">
              <span className="text-2xs text-slate-400 hover:text-white cursor-pointer transition">View all</span>
              <Search className="w-3.5 h-3.5 text-slate-400 hover:text-white cursor-pointer" />
            </div>
          </div>

          {/* Filters Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto scrollbar-none pb-3 border-b border-white/5">
            {['All', 'Favorites', 'Revenue', 'Customer', 'Marketing', 'Operations'].map((filter) => (
              <button
                key={filter}
                onClick={() => setActiveCategoryFilter(filter)}
                className={`px-2.5 py-1 rounded-lg text-2xs font-medium transition cursor-pointer shrink-0 ${
                  activeCategoryFilter === filter
                    ? 'bg-indigo-600/30 text-indigo-300 border border-indigo-500/40'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>

          {/* 6 Report Cards Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3.5">
            {filteredReports.map((item) => (
              <div 
                key={item.id} 
                className="p-3 rounded-xl bg-white/[0.03] border border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.05] transition flex flex-col justify-between group"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className={`w-7 h-7 rounded-lg ${item.iconBg} text-white flex items-center justify-center font-bold text-xs shadow-sm`}>
                    {item.iconText}
                  </div>
                  <Star className={`w-3.5 h-3.5 ${item.starred ? 'text-amber-400 fill-amber-400' : 'text-slate-600 group-hover:text-slate-400'} cursor-pointer`} />
                </div>
                <div className="mt-2.5">
                  <p className="text-xs font-semibold text-white truncate">{item.title}</p>
                  <p className="text-3xs text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">{item.description}</p>
                </div>
                <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-between text-3xs text-slate-400">
                  <span>Last run: {item.lastRun}</span>
                  <div className="flex items-center gap-1">
                    {item.formats.map((fmt) => (
                      <span key={fmt} className="px-1 py-0.5 rounded-xs bg-white/5 border border-white/10 text-3xs font-mono text-slate-300">
                        {fmt}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Scheduled Reports Card */}
        <div className="lg:col-span-4 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">Scheduled Reports</h2>
              <span className="text-2xs text-slate-400 hover:text-white cursor-pointer transition">View all</span>
            </div>

            <div className="space-y-3.5">
              {[
                { id: 'daily-exec', title: 'Daily Executive Report', schedule: 'Every day at 08:00 AM', formats: ['PDF'], avatar: 'AM' },
                { id: 'weekly-growth', title: 'Weekly Growth Report', schedule: 'Every Monday at 09:00 AM', formats: ['PDF', 'XLSX'], avatar: 'AM' },
                { id: 'marketing-perf', title: 'Marketing Performance', schedule: 'Every Friday at 10:30 AM', formats: ['PDF', 'XLSX'], avatar: 'JS' },
                { id: 'monthly-board', title: 'Monthly Board Report', schedule: '1st of every month at 08:00 AM', formats: ['PPT', 'XLSX'], avatar: 'AM' },
                { id: 'quarterly-review', title: 'Quarterly Business Review', schedule: 'Every quarter on 1st at 09:00 AM', formats: ['PPT', 'XLSX'], avatar: 'AM' },
              ].map((sch) => (
                <div key={sch.id} className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0">
                      <Calendar className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <p className="text-xs font-semibold text-white truncate">{sch.title}</p>
                      <p className="text-3xs text-slate-400 truncate">{sch.schedule}</p>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="w-4 h-4 rounded-full bg-indigo-600/30 text-indigo-300 text-3xs font-bold flex items-center justify-center">
                          {sch.avatar}
                        </span>
                        {sch.formats.map((fmt) => (
                          <span key={fmt} className="text-3xs text-slate-400 font-mono">
                            {fmt}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Toggle switch */}
                  <button
                    onClick={() => toggleScheduled(sch.id)}
                    className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer shrink-0 ${
                      scheduledToggles[sch.id] ? 'bg-indigo-600' : 'bg-slate-700'
                    }`}
                  >
                    <span 
                      className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-transform ${
                        scheduledToggles[sch.id] ? 'right-0.5' : 'left-0.5'
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* AI Report Builder Beta Card */}
        <div className="lg:col-span-3 bg-gradient-to-b from-[#1E1B4B]/80 to-[#121826]/90 border border-indigo-500/20 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-400" />
                <h2 className="text-sm font-semibold text-white">AI Report Builder</h2>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 text-3xs font-semibold border border-indigo-500/30">
                Beta
              </span>
            </div>

            <p className="text-2xs text-slate-300 mb-3 leading-relaxed">
              Describe what you need and AI will generate a custom report.
            </p>

            <form onSubmit={handleGenerateAiReport} className="space-y-3">
              <textarea
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="e.g. Show churn analysis by channel for the last 90 days"
                rows={3}
                className="w-full text-xs p-3 rounded-xl bg-white/5 border border-white/10 text-white placeholder:text-slate-500 focus:outline-hidden focus:border-indigo-500 transition resize-none"
              />

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 cursor-pointer active:scale-95"
              >
                <span>Generate Report</span>
                <Sparkles className="w-3.5 h-3.5" />
              </button>
            </form>

            {aiGeneratedSuccess && (
              <div className="mt-2 p-2 rounded-lg bg-emerald-500/20 border border-emerald-500/30 text-emerald-300 text-2xs flex items-center gap-1.5 animate-in fade-in">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>AI report queued for generation!</span>
              </div>
            )}

            {/* Suggested Reports */}
            <div className="mt-4 pt-4 border-t border-white/5 space-y-2">
              <p className="text-3xs uppercase font-bold text-slate-400 tracking-wider">Suggested Reports</p>
              <ul className="space-y-1.5 text-2xs text-slate-300">
                {[
                  'Churn Analysis by Channel',
                  'Revenue Forecast (Next 90 Days)',
                  'Cohort Performance Analysis',
                  'Customer Lifetime Value (LTV)',
                  'Top Products by Revenue Growth',
                ].map((sugg, i) => (
                  <li 
                    key={i}
                    onClick={() => setAiPrompt(sugg)}
                    className="flex items-center gap-2 text-slate-400 hover:text-indigo-300 cursor-pointer transition py-0.5"
                  >
                    <ArrowUpRight className="w-3 h-3 text-indigo-400 shrink-0" />
                    <span className="truncate">{sugg}</span>
                  </li>
                ))}
              </ul>
              <div className="pt-2">
                <span className="text-3xs text-indigo-400 hover:underline cursor-pointer flex items-center gap-1">
                  View all suggestions →
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Row 3: Report Usage Matrix, Recent Exports, Share & Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Report Usage (Heatmap Matrix) */}
        <div className="lg:col-span-5 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-white">Report Usage</h2>
              <p className="text-3xs text-slate-400">Views count by report category</p>
            </div>
            <div className="px-2 py-1 rounded-md bg-white/5 border border-white/10 text-3xs text-slate-300 font-medium">
              This Year ▾
            </div>
          </div>

          {/* Matrix table */}
          <div className="overflow-x-auto scrollbar-none">
            <table className="w-full text-3xs text-slate-400">
              <thead>
                <tr>
                  <th className="text-left font-normal py-1 pr-2 text-slate-500">Category</th>
                  {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m) => (
                    <th key={m} className="font-normal py-1 px-1 text-center text-slate-500">{m}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="space-y-1">
                {[
                  { name: 'Revenue Reports', pattern: [3, 4, 3, 4, 4, 3, 4, 4, 3, 2, 4, 4] },
                  { name: 'Customer Reports', pattern: [2, 3, 2, 3, 4, 3, 3, 4, 2, 3, 3, 4] },
                  { name: 'Marketing Reports', pattern: [1, 2, 1, 2, 3, 2, 3, 2, 1, 2, 3, 2] },
                  { name: 'Operations Reports', pattern: [2, 2, 3, 2, 2, 1, 2, 2, 3, 2, 2, 3] },
                  { name: 'Other Reports', pattern: [1, 1, 1, 2, 2, 1, 1, 2, 1, 1, 2, 1] },
                ].map((row, rIdx) => (
                  <tr key={rIdx} className="h-6">
                    <td className="pr-2 whitespace-nowrap text-slate-300 font-medium">{row.name}</td>
                    {row.pattern.map((val, cIdx) => {
                      const bgClasses = [
                        'bg-white/5',
                        'bg-indigo-950/60 border border-indigo-900/40',
                        'bg-indigo-800/70 border border-indigo-700/50',
                        'bg-indigo-600 border border-indigo-500/60',
                        'bg-indigo-400 border border-indigo-300/80',
                      ];
                      return (
                        <td key={cIdx} className="p-0.5 text-center">
                          <div 
                            className={`w-4 h-4 rounded-xs mx-auto transition-transform hover:scale-125 cursor-pointer ${bgClasses[val]}`}
                            title={`${row.name} views: Level ${val}`}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Heatmap Legend */}
          <div className="flex items-center justify-end gap-1.5 mt-4 text-3xs text-slate-500">
            <span>Less</span>
            <div className="w-2.5 h-2.5 rounded-xs bg-white/5" />
            <div className="w-2.5 h-2.5 rounded-xs bg-indigo-950 border border-indigo-900" />
            <div className="w-2.5 h-2.5 rounded-xs bg-indigo-800" />
            <div className="w-2.5 h-2.5 rounded-xs bg-indigo-600" />
            <div className="w-2.5 h-2.5 rounded-xs bg-indigo-400" />
            <span>More</span>
          </div>
        </div>

        {/* Recent Exports Card */}
        <div className="lg:col-span-4 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md">
          <h2 className="text-sm font-semibold text-white mb-3">Recent Exports</h2>
          
          <div className="space-y-3">
            {[
              { title: 'Revenue Summary', fmt: 'PDF Export', time: '2 mins ago', author: 'Alex Morgan', iconColor: 'text-rose-400', iconBg: 'bg-rose-500/10' },
              { title: 'Customer Analytics', fmt: 'CSV Export', time: '16 mins ago', author: 'John Smith', iconColor: 'text-emerald-400', iconBg: 'bg-emerald-500/10' },
              { title: 'Board Report - May', fmt: 'PPTX Export', time: '1 hour ago', author: 'Alex Morgan', iconColor: 'text-amber-400', iconBg: 'bg-amber-500/10' },
              { title: 'Acquisition Report', fmt: 'PDF Export', time: '3 hours ago', author: 'Sophie Lee', iconColor: 'text-rose-400', iconBg: 'bg-rose-500/10' },
              { title: 'Marketing Performance', fmt: 'CSV Export', time: '5 hours ago', author: 'John Smith', iconColor: 'text-emerald-400', iconBg: 'bg-emerald-500/10' },
            ].map((exp, idx) => (
              <div key={idx} className="flex items-center justify-between gap-3 p-2 rounded-xl bg-white/[0.02] border border-white/5 hover:bg-white/[0.04] transition">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className={`w-8 h-8 rounded-lg ${exp.iconBg} ${exp.iconColor} flex items-center justify-center font-bold text-xs shrink-0 border border-white/5`}>
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="truncate">
                    <p className="text-xs font-semibold text-white truncate">{exp.title}</p>
                    <p className="text-3xs text-slate-400">{exp.fmt} • {exp.time} by {exp.author}</p>
                  </div>
                </div>
                <button 
                  title="Download exported file"
                  className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition cursor-pointer active:scale-95"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Share & Distribution Card (Donut Chart) */}
        <div className="lg:col-span-3 bg-[#121826]/90 border border-white/5 rounded-2xl p-5 shadow-xl backdrop-blur-md flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-white mb-3">Share & Distribution</h2>

            <div className="space-y-2.5 text-2xs mb-4">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Email Deliveries</span>
                <span className="font-semibold text-white">77 <span className="text-emerald-400 text-3xs font-normal">↑ 14%</span></span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">External Views</span>
                <span className="font-semibold text-white">32 <span className="text-emerald-400 text-3xs font-normal">↑ 22%</span></span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Shared Reports</span>
                <span className="font-semibold text-white">19 <span className="text-emerald-400 text-3xs font-normal">↑ 15%</span></span>
              </div>
            </div>

            {/* Donut Chart Simulation */}
            <div className="relative w-32 h-32 mx-auto my-2 flex items-center justify-center">
              <svg viewBox="0 0 36 36" className="w-full h-full transform -rotate-90">
                {/* Email: 60% */}
                <circle
                  cx="18"
                  cy="18"
                  r="15.91549430918954"
                  fill="transparent"
                  stroke="#6366F1"
                  strokeWidth="3.8"
                  strokeDasharray="60 40"
                  strokeDashoffset="0"
                />
                {/* Download Link: 25% */}
                <circle
                  cx="18"
                  cy="18"
                  r="15.91549430918954"
                  fill="transparent"
                  stroke="#38BDF8"
                  strokeWidth="3.8"
                  strokeDasharray="25 75"
                  strokeDashoffset="-60"
                />
                {/* Shared Dashboard: 15% */}
                <circle
                  cx="18"
                  cy="18"
                  r="15.91549430918954"
                  fill="transparent"
                  stroke="#A855F7"
                  strokeWidth="3.8"
                  strokeDasharray="15 85"
                  strokeDashoffset="-85"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <p className="text-base font-bold text-white">128</p>
                <p className="text-3xs text-slate-400 leading-none">Total Deliveries</p>
              </div>
            </div>

            {/* Legend */}
            <div className="mt-4 pt-3 border-t border-white/5 space-y-1.5 text-3xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  Email
                </span>
                <span className="font-semibold text-slate-200">60%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-sky-400" />
                  Download Link
                </span>
                <span className="font-semibold text-slate-200">25%</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-300">
                  <span className="w-2 h-2 rounded-full bg-purple-500" />
                  Shared Dashboard
                </span>
                <span className="font-semibold text-slate-200">15%</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
