import React, { useState, useEffect } from 'react';

// Custom clean SVG Icons (avoiding external libraries and forbidden icons)
const Icons = {
  Dashboard: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  Practice: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <polygon points="10 11 15 14 10 17 10 11" />
    </svg>
  ),
  Exams: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  Results: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.45 1-1 1H7c-.55 0-1-.45-1-1v-2.34" />
      <path d="M14 14.66V17c0 .55.45 1 1 1h2c.55 0 1-.45 1-1v-2.34" />
      <path d="M18 4H6v7a6 6 0 0 0 12 0V4z" />
    </svg>
  ),
  Search: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  ),
  Bell: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  ),
  CheckCircle: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0ea5e9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  Camera: () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  ),
  Shield: () => (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  ),
  Refresh: () => (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10" />
      <polyline points="1 20 1 14 7 14" />
      <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
    </svg>
  )
};

export default function App() {
  // Navigation State
  const [currentScreen, setCurrentScreen] = useState('dashboard'); // 'dashboard', 'practice', 'preflight', 'exam-player', 'results'
  const [isLoading, setIsLoading] = useState(false);

  // Practice state
  const [practiceSubject, setPracticeSubject] = useState('SQL');
  const [practiceAnswer, setPracticeAnswer] = useState('');
  const [showFeedback, setShowFeedback] = useState(false);

  // Exam Player State
  const [timerSeconds, setTimerSeconds] = useState(2700); // 45 min
  const [activeQuestion, setActiveQuestion] = useState(1);
  const [answers, setAnswers] = useState({ 1: 'SELECT * FROM students WHERE grade > 80;', 2: '' });
  const [autosaveStatus, setAutosaveStatus] = useState('Saved');
  const [showSubmitModal, setShowSubmitModal] = useState(false);

  // Preflight Checklist
  const [cameraPermission, setCameraPermission] = useState(true);
  const [micPermission, setMicPermission] = useState(true);
  const [browserCheck, setBrowserCheck] = useState(true);

  // Trigger loading screen on tab switch to satisfy realistic state loader rule
  const handleNavigate = (screen) => {
    setIsLoading(true);
    setTimeout(() => {
      setCurrentScreen(screen);
      setIsLoading(false);
    }, 250);
  };

  // Timer effect for exam player
  useEffect(() => {
    let interval = null;
    if (currentScreen === 'exam-player' && timerSeconds > 0) {
      interval = setInterval(() => {
        setTimerSeconds((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [currentScreen, timerSeconds]);

  // Debounced Autosave simulation
  const handleAnswerChange = (qId, val) => {
    setAnswers((prev) => ({ ...prev, [qId]: val }));
    setAutosaveStatus('Saving...');
    setTimeout(() => {
      setAutosaveStatus('Autosaved 2s ago');
    }, 800);
  };

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="min-h-screen bg-[#0a111e] text-[#f1f5f9] font-sans antialiased flex flex-col justify-between selection:bg-[#0284c7] selection:text-white">
      {/* Top Header Bar */}
      <header className="h-16 border-b border-[#1e293b] bg-[#0f172a] px-6 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded bg-[#0284c7] flex items-center justify-center font-bold text-white text-sm">
            XR
          </div>
          <div>
            <div className="font-semibold text-sm leading-none text-[#f1f5f9]">Code XR</div>
            <div className="text-[11px] text-[#94a3b8]">Student Assessment Platform</div>
          </div>
        </div>

        {/* Search Bar */}
        <div className="hidden md:flex items-center bg-[#162032] border border-[#1e293b] rounded-lg px-3 py-1.5 w-80 text-xs">
          <Icons.Search />
          <input
            type="text"
            placeholder="Search subjects, assessments, results..."
            className="bg-transparent border-none outline-none px-2.5 text-[#f1f5f9] w-full placeholder-[#94a3b8]"
            readOnly
          />
          <span className="text-[10px] bg-[#1e293b] text-[#94a3b8] px-1.5 py-0.5 rounded font-mono">
            Ctrl+K
          </span>
        </div>

        {/* User Info & Actions */}
        <div className="flex items-center gap-4">
          <button className="p-2 text-[#94a3b8] border border-[#1e293b] bg-[#162032] rounded-lg">
            <Icons.Bell />
          </button>
          <div className="flex items-center gap-3 border-l border-[#1e293b] pl-4">
            <div className="w-8 h-8 rounded-lg bg-[#1e293b] border border-[#0284c7] flex items-center justify-center font-semibold text-xs text-[#0ea5e9]">
              AM
            </div>
            <div className="text-left text-xs hidden sm:block">
              <div className="font-medium text-[#f1f5f9]">Andriy Melnyk</div>
              <div className="text-[11px] text-[#94a3b8]">Student ID: #8842</div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Body with Floating Vertical Sidebar */}
      <div className="flex-1 flex max-w-[1600px] w-full mx-auto relative px-4 sm:px-6 py-6 gap-6">
        
        {/* Floating Left Vertical Navigation Bar */}
        <nav className="fixed left-6 top-1/2 -translate-y-1/2 z-30 w-[76px] h-[420px] bg-[#0f172a] border border-[#1e293b] rounded-2xl flex flex-col justify-between items-center py-6 shadow-none">
          <div className="text-[10px] font-mono text-[#0ea5e9] tracking-wider uppercase font-semibold">
            NAV
          </div>

          <div className="flex flex-col gap-5 w-full items-center">
            {/* Nav Item 1: Dashboard */}
            <button
              onClick={() => handleNavigate('dashboard')}
              className={`flex flex-col items-center justify-center w-12 h-12 rounded-xl transition-none ${
                currentScreen === 'dashboard'
                  ? 'bg-[#0284c7] text-white border border-[#38bdf8]'
                  : 'text-[#94a3b8] border border-transparent'
              }`}
              title="Dashboard"
            >
              <Icons.Dashboard />
              <span className="text-[9px] font-medium mt-1">Home</span>
            </button>

            {/* Nav Item 2: Practice */}
            <button
              onClick={() => handleNavigate('practice')}
              className={`flex flex-col items-center justify-center w-12 h-12 rounded-xl transition-none ${
                currentScreen === 'practice'
                  ? 'bg-[#0284c7] text-white border border-[#38bdf8]'
                  : 'text-[#94a3b8] border border-transparent'
              }`}
              title="Practice"
            >
              <Icons.Practice />
              <span className="text-[9px] font-medium mt-1">Practice</span>
            </button>

            {/* Nav Item 3: Exams */}
            <button
              onClick={() => handleNavigate('preflight')}
              className={`flex flex-col items-center justify-center w-12 h-12 rounded-xl transition-none ${
                currentScreen === 'preflight' || currentScreen === 'exam-player'
                  ? 'bg-[#0284c7] text-white border border-[#38bdf8]'
                  : 'text-[#94a3b8] border border-transparent'
              }`}
              title="Exams"
            >
              <Icons.Exams />
              <span className="text-[9px] font-medium mt-1">Exams</span>
            </button>

            {/* Nav Item 4: Results */}
            <button
              onClick={() => handleNavigate('results')}
              className={`flex flex-col items-center justify-center w-12 h-12 rounded-xl transition-none ${
                currentScreen === 'results'
                  ? 'bg-[#0284c7] text-white border border-[#38bdf8]'
                  : 'text-[#94a3b8] border border-transparent'
              }`}
              title="Results"
            >
              <Icons.Results />
              <span className="text-[9px] font-medium mt-1">Results</span>
            </button>
          </div>

          <div className="w-2 h-2 rounded-full bg-[#0ea5e9]"></div>
        </nav>

        {/* Content Container (Offset to accommodate floating left sidebar) */}
        <main className="flex-1 ml-[88px] min-h-[calc(100vh-140px)]">
          {isLoading ? (
            /* Skeleton Loading State */
            <div className="space-y-4 animate-pulse">
              <div className="h-8 bg-[#162032] border border-[#1e293b] rounded-lg w-1/4"></div>
              <div className="h-32 bg-[#162032] border border-[#1e293b] rounded-lg w-full"></div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-48 bg-[#162032] border border-[#1e293b] rounded-lg"></div>
                <div className="h-48 bg-[#162032] border border-[#1e293b] rounded-lg"></div>
              </div>
            </div>
          ) : (
            <>
              {/* SCREEN 1: STUDENT DASHBOARD */}
              {currentScreen === 'dashboard' && (
                <div className="space-y-6">
                  {/* Dashboard Header Banner */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-[#f1f5f9]">
                        Good afternoon, Andriy
                      </h1>
                      <p className="text-xs text-[#94a3b8] mt-1">
                        Wednesday, November 4 · 2 pending graded assessments require attention.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <button 
                        onClick={() => handleNavigate('practice')}
                        className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold rounded-lg text-[#f1f5f9]"
                      >
                        Start Practice
                      </button>
                      <button 
                        onClick={() => handleNavigate('preflight')}
                        className="px-4 py-2 bg-[#0284c7] text-xs font-semibold rounded-lg text-white"
                      >
                        Enter Assessment
                      </button>
                    </div>
                  </div>

                  {/* Practice Subjects Grid */}
                  <div>
                    <h2 className="text-sm font-semibold text-[#f1f5f9] mb-3 uppercase tracking-wider text-xs">
                      Practice Subjects (Ungraded Preparation)
                    </h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {[
                        { title: 'Excel Advanced', questions: '42 Questions', level: 'Intermediate', lang: 'Excel' },
                        { title: 'SQL & Relational DBs', questions: '38 Questions', level: 'Advanced', lang: 'SQL' },
                        { title: 'Power BI Analytics', questions: '25 Questions', level: 'Intermediate', lang: 'Power BI' },
                        { title: 'Python for Data', questions: '50 Questions', level: 'Beginner', lang: 'Python' }
                      ].map((sub, idx) => (
                        <div key={idx} className="bg-[#162032] border border-[#1e293b] rounded-xl p-4 flex flex-col justify-between">
                          <div>
                            <span className="text-[10px] font-mono bg-[#1e293b] text-[#0ea5e9] px-2 py-0.5 rounded font-semibold">
                              {sub.lang}
                            </span>
                            <h3 className="text-sm font-bold text-[#f1f5f9] mt-2">{sub.title}</h3>
                            <p className="text-xs text-[#94a3b8] mt-1">{sub.questions} · {sub.level}</p>
                          </div>
                          <button
                            onClick={() => {
                              setPracticeSubject(sub.lang);
                              handleNavigate('practice');
                            }}
                            className="mt-4 w-full py-1.5 border border-[#1e293b] bg-[#0f172a] text-xs text-[#f1f5f9] font-medium rounded-lg"
                          >
                            Practice Now
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Assigned Graded Assessments Section */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                    <div className="lg:col-span-2 bg-[#162032] border border-[#1e293b] rounded-xl p-5">
                      <div className="flex justify-between items-center mb-4">
                        <h2 className="text-sm font-semibold text-[#f1f5f9]">Assigned Graded Assessments</h2>
                        <span className="text-xs text-[#94a3b8]">2 Mandatory Exams</span>
                      </div>
                      <div className="space-y-3">
                        <div className="p-4 border border-[#1e293b] bg-[#0f172a] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#f1f5f9]">Database Systems Midterm</span>
                              <span className="text-[10px] bg-[#0284c7]/20 border border-[#0284c7] text-[#38bdf8] px-2 py-0.5 rounded">
                                Official Graded
                              </span>
                            </div>
                            <p className="text-xs text-[#94a3b8] mt-1">Due: Nov 10, 2026 · 45 Mins · Single Attempt</p>
                          </div>
                          <button
                            onClick={() => handleNavigate('preflight')}
                            className="px-3 py-1.5 bg-[#0284c7] text-xs font-semibold text-white rounded-lg self-start sm:self-auto"
                          >
                            Start Preflight
                          </button>
                        </div>

                        <div className="p-4 border border-[#1e293b] bg-[#0f172a] rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-bold text-[#f1f5f9]">Data Analytics Capstone Evaluation</span>
                              <span className="text-[10px] bg-[#1e293b] text-[#94a3b8] px-2 py-0.5 rounded">
                                Upcoming
                              </span>
                            </div>
                            <p className="text-xs text-[#94a3b8] mt-1">Due: Nov 18, 2026 · 90 Mins · Single Attempt</p>
                          </div>
                          <button disabled className="px-3 py-1.5 bg-[#1e293b] text-xs text-[#94a3b8] rounded-lg cursor-not-allowed">
                            Locked
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Released Results & Overall Progress Widget */}
                    <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5 flex flex-col justify-between">
                      <div>
                        <h2 className="text-sm font-semibold text-[#f1f5f9] mb-4">Released Results & Progress</h2>
                        <div className="space-y-3">
                          <div className="p-3 border border-[#1e293b] bg-[#0f172a] rounded-lg">
                            <div className="flex justify-between text-xs">
                              <span className="text-[#f1f5f9] font-medium">SQL Logic Exam</span>
                              <span className="text-[#0ea5e9] font-bold">84%</span>
                            </div>
                            <div className="text-[11px] text-[#94a3b8] mt-1">Passed · 42/50 Marks</div>
                          </div>

                          <div className="p-3 border border-[#1e293b] bg-[#0f172a] rounded-lg">
                            <div className="flex justify-between text-xs">
                              <span className="text-[#f1f5f9] font-medium">Excel Fundamentals</span>
                              <span className="text-[#0ea5e9] font-bold">92%</span>
                            </div>
                            <div className="text-[11px] text-[#94a3b8] mt-1">Passed · 46/50 Marks</div>
                          </div>
                        </div>
                      </div>

                      <button
                        onClick={() => handleNavigate('results')}
                        className="mt-4 w-full py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg"
                      >
                        View Detailed Transcripts
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* SCREEN 2: PRACTICE SESSION */}
              {currentScreen === 'practice' && (
                <div className="space-y-6">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#1e293b] pb-4 gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-[#f1f5f9]">Practice Environment</h1>
                      <p className="text-xs text-[#94a3b8] mt-1">
                        Ungraded learning space. Practice without affecting official GPA records.
                      </p>
                    </div>
                    {/* Subject Filter Switcher */}
                    <div className="flex items-center bg-[#162032] border border-[#1e293b] p-1 rounded-lg">
                      {['Excel', 'SQL', 'Power BI', 'Python'].map((sub) => (
                        <button
                          key={sub}
                          onClick={() => {
                            setPracticeSubject(sub);
                            setShowFeedback(false);
                            setPracticeAnswer('');
                          }}
                          className={`px-3 py-1 text-xs font-medium rounded-md transition-none ${
                            practiceSubject === sub
                              ? 'bg-[#0284c7] text-white'
                              : 'text-[#94a3b8]'
                          }`}
                        >
                          {sub}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Question Card */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-6 space-y-4">
                    <div className="flex items-center justify-between text-xs text-[#94a3b8]">
                      <span>Topic: {practiceSubject} Queries</span>
                      <span className="bg-[#0f172a] border border-[#1e293b] px-2.5 py-1 rounded">Question 3 of 10</span>
                    </div>

                    <div className="text-sm font-semibold text-[#f1f5f9]">
                      {practiceSubject === 'SQL' && 'Write a query to select all students with a grade above 80 from the "students" table.'}
                      {practiceSubject === 'Excel' && 'Which formula correctly calculates the average of cells A1 through A10 ignoring blank rows?'}
                      {practiceSubject === 'Power BI' && 'Define the DAX formula to compute Year-To-Date (YTD) Sales metric.'}
                      {practiceSubject === 'Python' && 'Write a Python snippet using pandas to read a CSV file named "data.csv" into a DataFrame.'}
                    </div>

                    {/* Answer Input */}
                    <div className="space-y-2">
                      <label className="text-xs text-[#94a3b8]">Your Input Code / Formula:</label>
                      <textarea
                        rows={4}
                        value={practiceAnswer}
                        onChange={(e) => setPracticeAnswer(e.target.value)}
                        placeholder="Type your solution here..."
                        className="w-full bg-[#0f172a] border border-[#1e293b] rounded-lg p-3 text-xs font-mono text-[#f1f5f9] outline-none focus:border-[#0284c7]"
                      />
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-3">
                      <button
                        onClick={() => setShowFeedback(true)}
                        className="px-4 py-2 bg-[#0284c7] text-xs font-semibold text-white rounded-lg"
                      >
                        Submit Practice Answer
                      </button>
                      <button
                        onClick={() => {
                          setPracticeAnswer('');
                          setShowFeedback(false);
                        }}
                        className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg flex items-center gap-2"
                      >
                        <Icons.Refresh /> Retry Question
                      </button>
                    </div>

                    {/* Immediate Feedback (Explicitly separated from grades) */}
                    {showFeedback && (
                      <div className="mt-4 p-4 border border-[#0284c7] bg-[#0f172a] rounded-lg space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#0ea5e9]">
                          <Icons.CheckCircle /> Immediate Automated Feedback (Ungraded)
                        </div>
                        <p className="text-xs text-[#94a3b8]">
                          Solution concept validated. Using standard syntax ensures optimal execution plan on relational tables.
                        </p>
                        <div className="bg-[#162032] p-2.5 rounded border border-[#1e293b] text-[11px] font-mono text-[#f1f5f9]">
                          Sample Model Answer: SELECT * FROM students WHERE grade &gt; 80;
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* SCREEN 3: EXAM PREFLIGHT */}
              {currentScreen === 'preflight' && (
                <div className="space-y-6 max-w-3xl mx-auto">
                  <div className="border-b border-[#1e293b] pb-4">
                    <h1 className="text-xl font-bold text-[#f1f5f9]">Exam Preflight Checklist</h1>
                    <p className="text-xs text-[#94a3b8] mt-1">
                      Verification steps before starting Database Systems Midterm.
                    </p>
                  </div>

                  {/* Guidelines & Rules */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5 space-y-3">
                    <h2 className="text-xs font-bold text-[#f1f5f9] uppercase tracking-wider">Exam Rules & Guidelines</h2>
                    <ul className="text-xs text-[#94a3b8] space-y-2 list-disc pl-4">
                      <li>Authoritative countdown timer begins immediately upon entering the exam environment.</li>
                      <li>Camera monitoring must remain active throughout the duration of the test.</li>
                      <li>Answers are autosaved continuously to server storage every 10 seconds.</li>
                      <li>Submitting final answers makes your attempt immutable and final.</li>
                    </ul>
                  </div>

                  {/* Device & Camera Check */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5 space-y-4">
                    <h2 className="text-xs font-bold text-[#f1f5f9] uppercase tracking-wider">Device & Monitoring Verification</h2>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Video Stream Placeholder */}
                      <div className="h-40 bg-[#0f172a] border border-[#1e293b] rounded-lg flex flex-col items-center justify-center p-4 relative">
                        <Icons.Camera />
                        <span className="text-xs text-[#f1f5f9] font-medium mt-2">Live Camera Feed Preview</span>
                        <span className="text-[10px] text-[#0ea5e9] bg-[#0284c7]/20 border border-[#0284c7] px-2 py-0.5 rounded mt-1">
                          getUserMedia Active
                        </span>
                      </div>

                      {/* Check Status List */}
                      <div className="space-y-3 flex flex-col justify-center">
                        <div className="flex items-center justify-between text-xs p-2.5 bg-[#0f172a] border border-[#1e293b] rounded-lg">
                          <span className="text-[#f1f5f9]">Camera Permission</span>
                          <span className="text-[#0ea5e9] font-bold">Verified</span>
                        </div>
                        <div className="flex items-center justify-between text-xs p-2.5 bg-[#0f172a] border border-[#1e293b] rounded-lg">
                          <span className="text-[#f1f5f9]">Microphone Permission</span>
                          <span className="text-[#0ea5e9] font-bold">Verified</span>
                        </div>
                        <div className="flex items-center justify-between text-xs p-2.5 bg-[#0f172a] border border-[#1e293b] rounded-lg">
                          <span className="text-[#f1f5f9]">Browser Integrity Check</span>
                          <span className="text-[#0ea5e9] font-bold">Passed</span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 text-[11px] text-[#94a3b8] flex items-center gap-2">
                      <Icons.Shield /> Approved alternative accommodation routes available via proctor support if needed.
                    </div>
                  </div>

                  {/* CTA */}
                  <div className="flex justify-end gap-3">
                    <button
                      onClick={() => handleNavigate('dashboard')}
                      className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs text-[#f1f5f9] font-semibold rounded-lg"
                    >
                      Cancel & Return
                    </button>
                    <button
                      onClick={() => handleNavigate('exam-player')}
                      className="px-5 py-2 bg-[#0284c7] text-xs text-white font-semibold rounded-lg"
                    >
                      Enter Secure Exam Player
                    </button>
                  </div>
                </div>
              )}

              {/* SCREEN 4: EXAM PLAYER */}
              {currentScreen === 'exam-player' && (
                <div className="space-y-6">
                  {/* Exam Sticky Status Bar */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#0ea5e9]"></span>
                      <div>
                        <div className="text-sm font-bold text-[#f1f5f9]">Database Systems Midterm</div>
                        <div className="text-[11px] text-[#94a3b8]">{autosaveStatus}</div>
                      </div>
                    </div>

                    {/* Authoritative Server Countdown Timer */}
                    <div className="flex items-center gap-4">
                      <div className="bg-[#0f172a] border border-[#1e293b] px-3 py-1.5 rounded-lg text-center">
                        <div className="text-[10px] text-[#94a3b8] uppercase font-mono">Server Time Remaining</div>
                        <div className="text-base font-mono font-bold text-[#0ea5e9]">{formatTime(timerSeconds)}</div>
                      </div>

                      {/* Camera Indicator */}
                      <div className="flex items-center gap-1.5 text-xs bg-[#0f172a] border border-[#1e293b] px-3 py-2 rounded-lg text-[#0ea5e9]">
                        <span className="w-2 h-2 rounded-full bg-[#0ea5e9]"></span> Camera Active
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
                    {/* Question Content Area */}
                    <div className="lg:col-span-3 bg-[#162032] border border-[#1e293b] rounded-xl p-6 space-y-4">
                      <div className="flex justify-between items-center text-xs text-[#94a3b8] border-b border-[#1e293b] pb-3">
                        <span>Question {activeQuestion} of 10</span>
                        <span>Weight: 5 Marks</span>
                      </div>

                      <div className="text-sm font-semibold text-[#f1f5f9]">
                        {activeQuestion === 1
                          ? 'Construct an optimized SQL query to select student records with a score higher than 80, ordered by submission timestamp.'
                          : `Demonstrate relational table normalization up to 3NF for Question #${activeQuestion}.`}
                      </div>

                      <div className="space-y-2">
                        <label className="text-xs text-[#94a3b8]">Answer Console:</label>
                        <textarea
                          rows={8}
                          value={answers[activeQuestion] || ''}
                          onChange={(e) => handleAnswerChange(activeQuestion, e.target.value)}
                          placeholder="Write your response code/text..."
                          className="w-full bg-[#0f172a] border border-[#1e293b] rounded-lg p-3 text-xs font-mono text-[#f1f5f9] outline-none focus:border-[#0284c7]"
                        />
                      </div>

                      <div className="flex justify-between items-center pt-2">
                        <button
                          onClick={() => setActiveQuestion((prev) => Math.max(1, prev - 1))}
                          disabled={activeQuestion === 1}
                          className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg disabled:opacity-50"
                        >
                          Previous
                        </button>
                        <button
                          onClick={() => setActiveQuestion((prev) => Math.min(10, prev + 1))}
                          disabled={activeQuestion === 10}
                          className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg disabled:opacity-50"
                        >
                          Next Question
                        </button>
                      </div>
                    </div>

                    {/* Question Palette Grid */}
                    <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5 space-y-4 flex flex-col justify-between">
                      <div>
                        <h3 className="text-xs font-bold text-[#f1f5f9] uppercase tracking-wider mb-3">
                          Question Navigation Grid
                        </h3>
                        <div className="grid grid-cols-5 gap-2">
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((num) => {
                            const isAnswered = Boolean(answers[num]);
                            const isActive = activeQuestion === num;
                            return (
                              <button
                                key={num}
                                onClick={() => setActiveQuestion(num)}
                                className={`h-9 rounded-lg text-xs font-bold font-mono border ${
                                  isActive
                                    ? 'border-[#0ea5e9] bg-[#0284c7] text-white'
                                    : isAnswered
                                    ? 'border-[#1e293b] bg-[#0f172a] text-[#0ea5e9]'
                                    : 'border-[#1e293b] bg-[#0f172a] text-[#94a3b8]'
                                }`}
                              >
                                {num}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <button
                        onClick={() => setShowSubmitModal(true)}
                        className="w-full py-2.5 bg-[#0284c7] text-xs font-bold text-white rounded-lg mt-4"
                      >
                        Final Submit Exam
                      </button>
                    </div>
                  </div>

                  {/* Submission Modal */}
                  {showSubmitModal && (
                    <div className="fixed inset-0 bg-[#0a111e]/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                      <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-6 max-w-md w-full space-y-4">
                        <h3 className="text-base font-bold text-[#f1f5f9]">Confirm Final Submission</h3>
                        <p className="text-xs text-[#94a3b8]">
                          Are you sure you want to finalize your submission? Once submitted, your answers will become immutable and graded.
                        </p>
                        <div className="flex justify-end gap-3 pt-2">
                          <button
                            onClick={() => setShowSubmitModal(false)}
                            className="px-4 py-2 bg-[#1e293b] text-xs font-semibold text-[#f1f5f9] rounded-lg"
                          >
                            Back to Exam
                          </button>
                          <button
                            onClick={() => {
                              setShowSubmitModal(false);
                              handleNavigate('results');
                            }}
                            className="px-4 py-2 bg-[#0284c7] text-xs font-semibold text-white rounded-lg"
                          >
                            Confirm & Submit
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* SCREEN 5: RESULT DETAIL */}
              {currentScreen === 'results' && (
                <div className="space-y-6">
                  <div className="border-b border-[#1e293b] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h1 className="text-xl font-bold text-[#f1f5f9]">Assessment Result Details</h1>
                      <p className="text-xs text-[#94a3b8] mt-1">
                        Exam Code: SQL-EXAM-101 · Submitted Nov 2, 2026
                      </p>
                    </div>
                    <button className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg">
                      Download PDF Transcript
                    </button>
                  </div>

                  {/* Score Breakdown Cards */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5">
                      <div className="text-xs text-[#94a3b8]">Raw Score Earned</div>
                      <div className="text-2xl font-bold text-[#f1f5f9] mt-1">42 / 50</div>
                      <div className="text-[11px] text-[#0ea5e9] mt-1">Raw Marks Total</div>
                    </div>
                    <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5">
                      <div className="text-xs text-[#94a3b8]">Calculated Percentage</div>
                      <div className="text-2xl font-bold text-[#0ea5e9] mt-1">84%</div>
                      <div className="text-[11px] text-[#0ea5e9] mt-1">Grade Status: Passed</div>
                    </div>
                    <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5">
                      <div className="text-xs text-[#94a3b8]">Review Status</div>
                      <div className="text-base font-bold text-[#f1f5f9] mt-2">Verified by Evaluator</div>
                      <div className="text-[11px] text-[#94a3b8] mt-1">No pending automated flags</div>
                    </div>
                  </div>

                  {/* Detailed Topic Breakdown */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-6 space-y-4">
                    <h2 className="text-sm font-semibold text-[#f1f5f9]">Topic Level Performance Breakdown</h2>
                    <div className="space-y-3">
                      {[
                        { topic: 'Basic SELECT & Filtering', score: '10 / 10', pct: '100%' },
                        { topic: 'JOIN Operations & Aggregations', score: '16 / 20', pct: '80%' },
                        { topic: 'Subqueries & CTEs', score: '16 / 20', pct: '80%' }
                      ].map((item, i) => (
                        <div key={i} className="p-3 bg-[#0f172a] border border-[#1e293b] rounded-lg flex items-center justify-between">
                          <div>
                            <div className="text-xs font-semibold text-[#f1f5f9]">{item.topic}</div>
                            <div className="text-[11px] text-[#94a3b8] mt-0.5">Score: {item.score}</div>
                          </div>
                          <span className="text-xs font-bold text-[#0ea5e9] bg-[#162032] border border-[#1e293b] px-3 py-1 rounded">
                            {item.pct}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Review & Appeals Option */}
                  <div className="bg-[#162032] border border-[#1e293b] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h3 className="text-xs font-bold text-[#f1f5f9]">Discrepancy or Grade Appeal Request</h3>
                      <p className="text-xs text-[#94a3b8] mt-0.5">
                        Students can file an official grade review appeal within 7 days of result release.
                      </p>
                    </div>
                    <button
                      onClick={() => alert("Appeal Request Received. A trainer will review your submission.")}
                      className="px-4 py-2 bg-[#1e293b] border border-[#334155] text-xs font-semibold text-[#f1f5f9] rounded-lg whitespace-nowrap"
                    >
                      Request Score Appeal
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Footer Container with mandatory TOS & Privacy links */}
      <footer className="border-t border-[#1e293b] bg-[#0f172a] py-4 px-6 text-xs text-[#94a3b8] flex flex-col sm:flex-row items-center justify-between gap-2 mt-auto">
        <div>© 2026 Code XR Assessment Platform. All rights reserved.</div>
        <div className="flex items-center gap-4">
          <a href="#terms" className="text-[#94a3b8] hover:text-[#f1f5f9] transition-none">Terms of Service</a>
          <a href="#privacy" className="text-[#94a3b8] hover:text-[#f1f5f9] transition-none">Privacy Policy</a>
          <a href="#support" className="text-[#94a3b8] hover:text-[#f1f5f9] transition-none">Student Support</a>
        </div>
      </footer>
    </div>
  );
}