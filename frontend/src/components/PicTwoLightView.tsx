import React, { useState } from 'react';
import { 
  ArrowUpRight, ArrowDownLeft, Send, Plus, ChevronDown, 
  CreditCard, Wallet, CircleDollarSign, CheckCircle2, TrendingUp,
  User, ShieldCheck, Sparkles, MoreVertical, ArrowRight
} from 'lucide-react';
import { useSession } from '../context/SessionContext';

import { UserRole } from '../types';

interface PicTwoLightViewProps {
  onActionClick?: () => void;
  actionLabel?: string;
  role: UserRole;
}

export const PicTwoLightView: React.FC<PicTwoLightViewProps> = ({
  onActionClick,
  actionLabel,
  role,
}) => {
  const { currentUser: signedInUser } = useSession();
  const currentUser = signedInUser!;
  const [filterPeriod, setFilterPeriod] = useState('All Transaction');
  const [activeGoal, setActiveGoal] = useState<'house' | 'savings'>('house');

  const getRoleBadge = () => {
    switch (role) {
      case 'student': return 'Student Learner';
      case 'trainer': return 'Lead Instructor';
      case 'admin': return 'Platform Admin';
      default: return 'Standard Card';
    }
  };

  return (
    <div className="space-y-6 text-white font-sans">
      {/* Top Header & 3 Metric Pill Capsules */}
      <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-md">
          My Dashboard
        </h1>

        {/* 3 Top Pill Capsules in Horizontal Row (Exact Pic 2 layout) */}
        <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
          {/* Pill 1: Total Balance */}
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-black/40 hover:bg-black/50 border border-white/15 backdrop-blur-xl shadow-lg transition">
            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/90">
              <CircleDollarSign className="w-4 h-4" />
            </div>
            <div>
              <p className="text-3xs uppercase tracking-wider text-white/60 font-medium">Total Balance</p>
              <p className="text-sm font-bold text-white font-mono">$878,993.98</p>
            </div>
          </div>

          {/* Pill 2: Earnings */}
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-black/40 hover:bg-black/50 border border-white/15 backdrop-blur-xl shadow-lg transition">
            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/90">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <p className="text-3xs uppercase tracking-wider text-white/60 font-medium">Earnings</p>
              <p className="text-sm font-bold text-white font-mono">$998,859.65</p>
            </div>
          </div>

          {/* Pill 3: Expenses */}
          <div className="flex items-center gap-3 px-4 py-2.5 rounded-full bg-black/40 hover:bg-black/50 border border-white/15 backdrop-blur-xl shadow-lg transition">
            <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-white/90">
              <Send className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="text-3xs uppercase tracking-wider text-white/60 font-medium">Expenses</p>
              <p className="text-sm font-bold text-white font-mono">$56,465.89</p>
            </div>
          </div>
        </div>
      </div>

      {/* Middle Row: Statistic Wave Chart (Left) + Personal Identity & Credit Card (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Statistic Wave Telemetry Card (7 cols) */}
        <div className="lg:col-span-7 rounded-3xl bg-black/35 border border-white/15 p-6 backdrop-blur-2xl shadow-2xl flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-lg font-bold text-white tracking-wide">Statistic</h2>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-2xs text-white/90 hover:bg-white/20 transition cursor-pointer">
                <span>{filterPeriod}</span>
                <ChevronDown className="w-3 h-3 opacity-70" />
              </div>
            </div>

            <div className="flex items-baseline justify-between">
              <div>
                <p className="text-xs font-semibold text-white/90">Top Contributor</p>
                <p className="text-3xs text-white/60">Top Half-Year Earning And Expenses Source</p>
              </div>

              {/* Legend dots */}
              <div className="hidden sm:flex items-center gap-3 text-3xs text-white/70">
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-400" />
                  Groceries
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-white/60" />
                  Invest Corporate
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-600" />
                  Hobbies
                </span>
              </div>
            </div>
          </div>

          {/* Curved Wave Telemetry SVG Chart Matching Pic 2 */}
          <div className="relative my-4 w-full h-44 flex items-center justify-center">
            {/* SVG Bezier Curves */}
            <svg viewBox="0 0 500 150" className="w-full h-full overflow-visible">
              <defs>
                <linearGradient id="waveOrangeGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#EA580C" />
                  <stop offset="50%" stopColor="#F97316" />
                  <stop offset="100%" stopColor="#FB923C" />
                </linearGradient>
                <linearGradient id="waveFillGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F97316" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#F97316" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Subtle Background White/Grey Secondary Wave */}
              <path
                d="M 20 120 C 100 130, 180 50, 270 90 C 360 130, 420 80, 480 110"
                fill="none"
                stroke="rgba(255, 255, 255, 0.4)"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Primary Glowing Orange Wave */}
              <path
                d="M 20 115 C 90 100, 140 60, 200 65 C 260 70, 320 125, 380 115 C 430 105, 460 70, 480 85"
                fill="none"
                stroke="url(#waveOrangeGrad)"
                strokeWidth="4"
                strokeLinecap="round"
                filter="drop-shadow(0 4px 12px rgba(249, 115, 22, 0.6))"
              />

              {/* Node indicator with coordinates at high curve point */}
              <circle cx="200" cy="65" r="5" fill="#FFFFFF" stroke="#EA580C" strokeWidth="3" />
            </svg>

            {/* Glowing coordinate tooltip node */}
            <div className="absolute top-4 left-[38%] -translate-x-1/2 px-2.5 py-1 rounded-md bg-black/70 border border-white/20 text-3xs font-mono text-white shadow-xl backdrop-blur-md">
              $55.42
            </div>
          </div>

          {/* X-Axis Month Markers */}
          <div className="flex items-center justify-between text-3xs text-white/50 px-2 pt-2 border-t border-white/10">
            <span>Jan</span>
            <span>Feb</span>
            <span>Mar</span>
            <span>Apr</span>
            <span>May</span>
            <span>Jun</span>
          </div>
        </div>

        {/* Right: Personal Identity & Credit Card Module (5 cols) */}
        <div className="lg:col-span-5 rounded-3xl bg-black/35 border border-white/15 p-6 backdrop-blur-2xl shadow-2xl flex flex-col justify-between space-y-5">
          {/* Top User Snippet */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-full overflow-hidden border-2 border-amber-400/80 shadow-md">
                {currentUser.avatarUrl ? (
                  <img src={currentUser.avatarUrl} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-gradient-to-tr from-amber-600 to-orange-500 flex items-center justify-center font-bold text-sm text-white">
                    {currentUser.displayName.charAt(0)}
                  </div>
                )}
              </div>
              <div>
                <p className="text-sm font-bold text-white leading-tight">
                  {currentUser.displayName || 'Avnik Italiya'}
                </p>
                <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full bg-white/10 border border-white/15 text-3xs font-mono text-white/80">
                  {getRoleBadge()}
                </span>
              </div>
            </div>

            <button className="p-1.5 rounded-full hover:bg-white/10 text-white/70 hover:text-white transition">
              <MoreVertical className="w-4 h-4" />
            </button>
          </div>

          {/* 4 Quick Action Circular Buttons (Transfer, Receive, Send, Top-up) */}
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { label: 'Transfer', icon: ArrowUpRight },
              { label: 'Receive', icon: ArrowDownLeft },
              { label: 'Send', icon: Send },
              { label: 'Top-up', icon: Plus },
            ].map((action, i) => {
              const Icon = action.icon;
              return (
                <button
                  key={i}
                  className="flex flex-col items-center gap-1.5 p-2 rounded-2xl bg-white/5 hover:bg-white/15 border border-white/10 transition active:scale-95 group cursor-pointer"
                >
                  <div className="w-8 h-8 rounded-full bg-white/10 group-hover:bg-orange-500/30 flex items-center justify-center text-white/90 group-hover:text-white transition">
                    <Icon className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-3xs font-medium text-white/80">{action.label}</span>
                </button>
              );
            })}
          </div>

          {/* Credit Card / Member Pass Graphic */}
          <div 
            className="rounded-2xl p-4 relative overflow-hidden border border-white/20 shadow-xl"
            style={{
              background: 'linear-gradient(135deg, #1C2E3D 0%, #0F1A24 100%)',
            }}
          >
            {/* Subtle card grid texture */}
            <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />

            <div className="relative z-10 flex flex-col justify-between h-28 text-white">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black italic tracking-wider text-white/90">VISA</span>
                {/* Gold Chip */}
                <div className="w-7 h-5 rounded-md bg-amber-400/80 border border-amber-300 shadow-inner flex items-center justify-center">
                  <div className="w-4 h-3 border border-amber-600/60 rounded-xs opacity-75" />
                </div>
              </div>

              <div>
                <p className="text-3xs uppercase tracking-wider text-white/50">Total Balance</p>
                <p className="text-base font-bold font-mono tracking-tight">$654,987.23</p>
              </div>

              <div className="flex items-center justify-between text-3xs font-mono text-white/60 pt-1">
                <span>**** **** **** 8824</span>
                <span>01/28</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: Goals (Left) + Other Savings (Middle) + Last Transaction (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Goals Section (5 cols) */}
        <div className="lg:col-span-5 rounded-3xl bg-black/35 border border-white/15 p-6 backdrop-blur-2xl shadow-2xl flex flex-col justify-between">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-white tracking-wide">Goals</h2>
            <button className="text-2xs font-semibold text-orange-400 hover:text-orange-300 transition cursor-pointer flex items-center gap-1">
              Add Goals +
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            {/* Goal 1: 78% */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <p className="text-2xl font-black text-white font-mono">78%</p>
                <div className="w-full bg-white/10 rounded-full h-1.5 mt-2.5 overflow-hidden">
                  <div className="bg-gradient-to-r from-orange-500 to-amber-400 h-full rounded-full" style={{ width: '78%' }} />
                </div>
              </div>
              <p className="text-xs font-medium text-white/80 mt-3">Build a house</p>
            </div>

            {/* Goal 2: 97% */}
            <div className="p-4 rounded-2xl bg-white/5 border border-white/10 flex flex-col justify-between">
              <div>
                <p className="text-2xl font-black text-white font-mono">97%</p>
                <div className="w-full bg-white/10 rounded-full h-1.5 mt-2.5 overflow-hidden">
                  <div className="bg-gradient-to-r from-orange-500 to-amber-400 h-full rounded-full" style={{ width: '97%' }} />
                </div>
              </div>
              <p className="text-xs font-medium text-white/80 mt-3">House Savings</p>
            </div>
          </div>
        </div>

        {/* Other Savings (3 cols) */}
        <div className="lg:col-span-3 rounded-3xl bg-black/35 border border-white/15 p-6 backdrop-blur-2xl shadow-2xl flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-wide">Other Savings</h2>
            <div className="mt-3">
              <p className="text-3xs uppercase tracking-wider text-white/60 font-medium">Business Savings</p>
              <p className="text-xl font-bold font-mono text-white mt-0.5">$439,456.23</p>
            </div>
          </div>

          <div className="flex items-end justify-between pt-4 border-t border-white/10">
            <span className="px-2 py-1 rounded-md bg-cyan-500/20 text-cyan-300 text-3xs font-semibold border border-cyan-500/30">
              1.23%
            </span>

            {/* Mini orange bar graph */}
            <div className="flex items-end gap-1.5 h-10">
              <div className="w-2 bg-orange-500/60 rounded-xs h-[40%]" />
              <div className="w-2 bg-orange-500/80 rounded-xs h-[65%]" />
              <div className="w-2 bg-orange-500 rounded-xs h-[85%]" />
              <div className="w-2 bg-amber-400 rounded-xs h-[100%]" />
            </div>
          </div>
        </div>

        {/* Last Transaction / Feed (4 cols) */}
        <div className="lg:col-span-4 rounded-3xl bg-black/35 border border-white/15 p-6 backdrop-blur-2xl shadow-2xl flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-wide mb-3">Last Transaction</h2>

            <div className="space-y-3">
              <div className="flex items-center justify-between p-2.5 rounded-2xl bg-white/5 border border-white/10">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-slate-700 overflow-hidden flex items-center justify-center font-bold text-xs text-white">
                    DA
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">Dogo Ackerman</p>
                    <p className="text-3xs text-white/50">03-09-2022 10:00AM</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs font-mono font-bold text-white">+$250.00</p>
                  <p className="text-3xs text-emerald-400 font-medium">Bonus Salary</p>
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/10 flex items-center justify-between">
            <button className="text-2xs text-white/70 hover:text-white transition flex items-center gap-1 cursor-pointer">
              <span>See all Transaction</span>
              <ArrowRight className="w-3 h-3 text-orange-400" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
