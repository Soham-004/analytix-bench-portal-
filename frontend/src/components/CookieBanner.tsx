import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Cookie, X } from 'lucide-react';

export const CookieBanner: React.FC = () => {
  const [accepted, setAccepted] = useState(true);

  useEffect(() => {
    const consent = localStorage.getItem('dataspace_cookie_consent');
    if (!consent) {
      setAccepted(false);
    }
  }, []);

  const handleAccept = () => {
    localStorage.setItem('dataspace_cookie_consent', 'true');
    setAccepted(true);
  };

  if (accepted) return null;

  return (
    <aside 
      aria-label="Cookie consent banner"
      className="fixed bottom-4 left-4 right-4 md:left-auto md:right-6 md:max-w-md z-50 bg-slate-900 text-slate-100 p-4 rounded-xl shadow-2xl border border-slate-800 transition-all animate-in fade-in slide-in-from-bottom-5"
    >
      <div className="flex items-start gap-3">
        <div className="p-2 bg-indigo-500/20 text-indigo-400 rounded-lg shrink-0 mt-0.5">
          <Cookie className="w-5 h-5" />
        </div>
        <div className="flex-1 text-xs leading-relaxed">
          <p className="font-semibold text-sm text-white mb-1 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" /> Essential Storage Only
          </p>
          <p className="text-slate-300">
            We use strictly necessary session cookies and local storage to preserve your examination state and secure authentication. We do not use third-party tracking or advertising cookies.
          </p>
          <div className="mt-3 flex items-center gap-3">
            <button
              onClick={handleAccept}
              className="px-3.5 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-medium rounded-lg text-xs transition cursor-pointer"
            >
              Accept Essential Cookies
            </button>
            <Link
              to="/cookies"
              className="text-slate-400 hover:text-white underline text-xs"
            >
              Cookie Policy
            </Link>
          </div>
        </div>
        <button
          onClick={handleAccept}
          className="text-slate-500 hover:text-slate-300 transition"
          aria-label="Dismiss cookie notice"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </aside>
  );
};
