import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { 
  AlertTriangle, 
  Activity, 
  GitCommit, 
  Server, 
  Zap, 
  CheckCircle,
  Clock,
  Code,
  Radio,
  Send,
  User,
  Bot,
  Shield,
  Database,
  TrendingUp,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Layers,
  BarChart3,
  DollarSign,
  Link2,
  FileCode,
  GitBranch
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

function App() {
  const [logInput, setLogInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [incidentData, setIncidentData] = useState(null);
  
  // Chatbot State
  const [chatHistory, setChatHistory] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [loadingExplanation, setLoadingExplanation] = useState(false);
  
  const [liveMode, setLiveMode] = useState(false);
  const [backendStatus, setBackendStatus] = useState('Checking...');
  const [lastSync, setLastSync] = useState(null);
  const [analysisPhase, setAnalysisPhase] = useState(null);
  const latestIncidentRef = useRef(null);
  const chatEndRef = useRef(null);

  // Expandable sections
  const [showAllCandidates, setShowAllCandidates] = useState(false);
  const [showDatadog, setShowDatadog] = useState(false);

  // Fake chart data to make the dashboard look alive
  // Check Backend Health
  useEffect(() => {
    const checkHealth = async () => {
      try {
        const res = await axios.get('http://localhost:8000/');
        setBackendStatus(res.data.status === 'online' ? 'Healthy' : 'Error');
        setLastSync(new Date().toLocaleTimeString());
      } catch (err) {
        setBackendStatus('Offline');
      }
    };
    checkHealth();
    const id = setInterval(checkHealth, 5000);
    return () => clearInterval(id);
  }, []);

  const chartData = [
    { time: '10:00', errors: 12 },
    { time: '10:10', errors: 24 },
    { time: '10:20', errors: 80 },
    { time: '10:30', errors: 240 },
    { time: '10:40', errors: 400 },
    { time: '10:50', errors: 380 },
  ];

  const handleParseLog = async (textToParse = null) => {
    // If textToParse is an object (from poll), extract the raw text for persistence
    const text = (textToParse && typeof textToParse === 'object') ? textToParse.raw_text : (textToParse || logInput);
    if (!text) return;
    
    setLoading(true);
    if (!textToParse) {
      setIncidentData(null);
      setChatHistory([]); 
    }

    try {
      // 1. Get Prepared Parse Data (skip network call if we already have it from poll)
      let parsed;
      if (typeof textToParse === 'object' && textToParse.file) {
        parsed = textToParse;
      } else {
        const parseRes = await axios.post('http://localhost:8000/parse-log', { log_text: text });
        parsed = parseRes.data;
      }

      setAnalysisPhase('github');

      // 2. Fetch Github Commits
      let commits = [];
      try {
        const commitRes = await axios.get('http://localhost:8000/github-commits');
        commits = commitRes.data.commits || [];
      } catch (err) {
        console.warn('Failed to fetch commits', err);
      }

      setAnalysisPhase('metrics');

      // 3. ML Blame Engine Calculation
      let blamed_commit = null;
      let impact = null;
      let all_candidates = [];
      let datadog_metrics = null;
      let enterprise_features = null;

      setAnalysisPhase('ml');

      try {
        const blameRes = await axios.post('http://localhost:8000/calculate-blame', {
          parsed: parsed,
          commits: commits,
          raw_log: parsed.raw_text || text
        });
        
        blamed_commit = blameRes.data.blamed_commit;
        all_candidates = blameRes.data.all_candidates || [];
        datadog_metrics = blameRes.data.datadog_metrics || null;
        enterprise_features = blameRes.data.enterprise_features || null;
        impact = blameRes.data.impact;
      } catch (err) {
        console.error('Failed to calculate blame', err);
        blamed_commit = { sha: "N/A", message: "Engine calculation failed.", author: "N/A", score: 0 };
        impact = { users_affected: 0, error_rate: 0, failed_requests: 0, revenue_risk: 0 };
      }

      // Construct final structured object for the UI
      setIncidentData({
        parsed,
        commits,
        blamed_commit,
        impact,
        all_candidates,
        datadog_metrics,
        enterprise_features
      });

      // 4. Save to Enterprise Incident DB
      try {
         await axios.post('http://localhost:8000/save-incident', {
            parsed: parsed,
            blamed_commit: blamed_commit,
            raw_text: text,
            impact: impact
         });
      } catch (dbErr) {
         console.warn("Could not save to Incident Knowledge Base", dbErr);
      }

    } catch (error) {
      console.error(error);
      alert('Error connecting to backend!');
    }
    setLoading(false);
    setAnalysisPhase(null);
  };

  const explainIncident = async (customMessage = null) => {
    if (!incidentData) return;
    
    const messageToSend = customMessage || chatInput;
    if (!messageToSend.trim()) return;

    // Add user message to UI immediately
    const newUserMsg = { role: 'user', content: messageToSend };
    setChatHistory(prev => [...prev, newUserMsg]);
    setChatInput('');
    setLoadingExplanation(true);
    
    try {
      const res = await axios.post('http://localhost:8000/chat-incident', {
        error_type: incidentData.parsed.error_type,
        file: incidentData.parsed.file,
        service: incidentData.parsed.service,
        blamed_commit_message: incidentData.blamed_commit?.message || "",
        history: chatHistory,
        question: messageToSend,
        impact: incidentData.impact,
        metrics: incidentData.datadog_metrics
      });
      
      const newBotMsg = { role: 'model', content: res.data.reply };
      setChatHistory(prev => [...prev, newBotMsg]);
    } catch (err) {
       const errorMsg = { role: 'model', content: "**System Error**: Failed to reach AI service." };
       setChatHistory(prev => [...prev, errorMsg]);
    }
    setLoadingExplanation(false);
  };

  // Auto-scroll chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatHistory]);

  // Live polling mechanic: Robust synchronization with backend
  useEffect(() => {
    let intervalId;
    if (liveMode) {
      // Don't initialize latestIncidentRef here, let the first interval run 
      // so if there's an existing one, we pick it up immediately.

      intervalId = setInterval(async () => {
        try {
          const res = await axios.get('http://localhost:8000/latest-incident');
          if (res.data && res.data.incident) {
            const inc = res.data.incident;
            const incidentId = inc.incident_id || inc.raw_text;
            
            if (incidentId !== latestIncidentRef.current) {
              latestIncidentRef.current = incidentId;
              setLogInput(inc.raw_text);
              setChatHistory([]);
              // Pass the full object to avoid re-parsing and loop
              handleParseLog(inc); 
            }
          }
        } catch (err) {
          console.error('Polling failure:', err);
        }
      }, 2500);
    }
    return () => clearInterval(intervalId);
  }, [liveMode]);


  // Helper: severity color
  const getScoreColor = (score) => {
    if (score >= 70) return 'text-red-400';
    if (score >= 40) return 'text-amber-400';
    return 'text-emerald-400';
  };

  const getScoreBg = (score) => {
    if (score >= 70) return 'bg-red-500/10 border-red-500/30';
    if (score >= 40) return 'bg-amber-500/10 border-amber-500/30';
    return 'bg-emerald-500/10 border-emerald-500/30';
  };

  return (
    <div className="min-h-screen p-6 lg:p-12 relative overflow-hidden bg-slate-950 text-slate-200 antialiased font-sans">
      {/* 🚀 NEW: Enterprise Neural Analysis Overlay */}
      {loading && liveMode && (
        <div className="fixed inset-0 z-[100] backdrop-blur-md bg-slate-950/60 flex flex-col items-center justify-center animate-in fade-in duration-500">
           <div className="w-96 text-center space-y-6">
              <div className="relative">
                 <div className="w-24 h-24 border-b-4 border-indigo-500 rounded-full animate-spin mx-auto opacity-80"></div>
                 <div className="absolute inset-0 flex items-center justify-center">
                    <Activity className="text-white animate-pulse" size={32} />
                 </div>
              </div>
              <div>
                 <h2 className="text-2xl font-black text-white tracking-widest uppercase mb-2">Analyzing Incident</h2>
                 <p className="text-indigo-400 font-mono text-xs animate-pulse">Running ITRP Hybrid ML Engine...</p>
                 <div className="mt-6 w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 h-full animate-progress-fast"></div>
                 </div>
              </div>
              <div className="grid grid-cols-3 gap-2 opacity-60">
                 <div className={`p-2 rounded border border-slate-700 bg-slate-900/40 transition-colors ${analysisPhase === 'github' ? 'border-indigo-500 bg-indigo-500/10' : ''}`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-indigo-400 mx-auto mb-1"></div>
                    <span className="text-[8px] uppercase font-bold text-slate-400">GitHub</span>
                 </div>
                 <div className={`p-2 rounded border border-slate-700 bg-slate-900/40 transition-colors ${analysisPhase === 'metrics' ? 'border-purple-500 bg-purple-500/10' : ''}`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-purple-400 mx-auto mb-1"></div>
                    <span className="text-[8px] uppercase font-bold text-slate-400">Datadog</span>
                 </div>
                 <div className={`p-2 rounded border border-slate-700 bg-slate-900/40 transition-colors ${analysisPhase === 'ml' ? 'border-pink-500 bg-pink-500/10' : ''}`}>
                    <div className="w-1.5 h-1.5 rounded-full bg-pink-400 mx-auto mb-1"></div>
                    <span className="text-[8px] uppercase font-bold text-slate-400">ML Blame</span>
                 </div>
              </div>
           </div>
        </div>
      )}

      {/* Background Decorators */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-600/20 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-pink-600/20 blur-[120px] rounded-full pointer-events-none"></div>
      
      {/* Header Section */}
      <div className="flex justify-between items-center mb-10 pt-4 z-10 relative max-w-7xl mx-auto w-full">
        <div>
          <h1 className="text-5xl font-extrabold tracking-tight text-white mb-2 font-outfit">
            Incident <span className="text-blue-500">Traceability</span>
          </h1>
          <p className="text-blue-200/60 font-medium">Enterprise Incident Correlation & ML Blame Probability Engine</p>
        </div>
        
        <div className="flex flex-col items-end gap-3">
          <div className={`flex items-center gap-2 px-4 py-2 rounded-full border ${
            backendStatus === 'Healthy' ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-red-500/10 border-red-500/20 text-red-100'
          }`}>
            <div className={`w-2 h-2 rounded-full animate-pulse ${backendStatus === 'Healthy' ? 'bg-emerald-400' : 'bg-red-400'}`} />
            <span className="text-xs font-bold uppercase tracking-widest">
              API: {backendStatus} {lastSync && `(${lastSync})`}
            </span>
          </div>
          
          <div className="flex items-center gap-4 bg-slate-800/50 p-1.5 rounded-xl border border-slate-700/50">
            <span className="text-xs font-bold text-slate-400 ml-3 uppercase tracking-wider">Live Polling</span>
            <button
              onClick={() => setLiveMode(!liveMode)}
              className={`flex items-center gap-2 px-5 py-2 rounded-lg font-bold transition-all duration-300 ${
                liveMode 
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/40 translate-y-[-1px]' 
                  : 'bg-slate-700 text-slate-300 hover:bg-slate-600'
              }`}
            >
              {liveMode ? 'ACTIVE' : 'STOP'}
              {liveMode && <div className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 z-10 relative">
        
        {/* Left Column: Data Ingestion (Layer 1) */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-6">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-4 text-white">
               <Activity className="text-indigo-400" /> Layer 1: Data Ingestion
            </h2>
            <textarea
              className="w-full bg-slate-950/50 border border-slate-700/50 rounded-lg p-4 font-mono text-sm text-slate-300 focus:outline-none focus:border-indigo-500 transition-colors h-52 resize-none"
              placeholder={`Paste logs here...\n\nExample:\nERROR TypeError: Cannot read property 'user' of undefined\nat auth/login.js:42\nservice: checkout-api\ntimestamp: 2026-03-07T10:32:11`}
              value={logInput}
              onChange={(e) => setLogInput(e.target.value)}
              disabled={liveMode}
            ></textarea>

            <div className="mt-4 flex flex-col md:flex-row gap-3">
              <button 
                onClick={() => handleParseLog()}
                disabled={loading || !logInput || liveMode}
                className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 px-4 rounded-lg shadow-[0_0_20px_rgba(79,70,229,0.4)] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
              >
                {loading && !liveMode ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <><Zap size={18} /> Analyze Log</>
                )}
              </button>
              
              <button 
                onClick={() => {
                  const nextMode = !liveMode;
                  setLiveMode(nextMode);
                  if (nextMode) {
                    setLogInput('');
                    setIncidentData(null);
                    setChatHistory([]);
                  }
                }}
                className={`flex-1 font-semibold py-3 px-4 rounded-lg transition-all flex justify-center items-center gap-2 ${
                  liveMode 
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/50 shadow-[0_0_20px_rgba(244,63,94,0.4)]' 
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 border border-slate-700'
                }`}
              >
                {liveMode ? (
                  <><Radio size={18} className="animate-pulse" /> Live Mode ON</>
                ) : (
                  <><Radio size={18} /> Enable Live Mode</>
                )}
              </button>
            </div>
          </div>

          {/* Parsed Output Display */}
          {incidentData && (
             <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
               <h3 className="text-lg font-bold flex items-center gap-2 mb-4 text-emerald-400">
                 <CheckCircle size={18} /> Parsed Successfully
               </h3>
               <div className="space-y-3 font-mono text-xs">
                 <div className="flex justify-between border-b pb-2 border-slate-700/50">
                    <span className="text-slate-500">Error Type</span>
                    <span className="text-red-400 font-semibold">{incidentData.parsed.error_type}</span>
                 </div>
                 <div className="flex justify-between border-b pb-2 border-slate-700/50">
                    <span className="text-slate-500">Service</span>
                    <span className="text-blue-400">{incidentData.parsed.service}</span>
                 </div>
                 <div className="flex justify-between border-b pb-2 border-slate-700/50">
                    <span className="text-slate-500">File broken</span>
                    <span className="text-amber-400">{incidentData.parsed.file}:{incidentData.parsed.line}</span>
                 </div>
               </div>
             </div>
          )}

          {/* Datadog APM Metrics */}
          {incidentData?.datadogMetrics && (
            <div className="bg-slate-900/40 backdrop-blur-xl border border-purple-500/30 rounded-2xl shadow-2xl p-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
              <button 
                onClick={() => setShowDatadog(!showDatadog)} 
                className="w-full text-left flex items-center justify-between text-purple-300 font-bold text-sm"
              >
                <span className="flex items-center gap-2 text-white">
                  <BarChart3 size={16} className="text-purple-400" /> Datadog APM <span className="text-[10px] bg-emerald-500/20 text-emerald-400 px-1.5 py-0.5 rounded-full flex items-center gap-1"><span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse"></span> LIVE</span>
                </span>
                {showDatadog ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
              </button>
              {showDatadog && (
                <div className="mt-4 space-y-3 font-mono text-xs animate-in fade-in duration-300">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                      <p className="text-red-300 text-[10px] uppercase font-bold">Error Rate</p>
                      <p className="text-red-400 text-lg font-black">{incidentData.datadog_metrics.metrics?.error_rate_percent}%</p>
                    </div>
                    <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3">
                      <p className="text-amber-300 text-[10px] uppercase font-bold">Latency P99</p>
                      <p className="text-amber-400 text-lg font-black">{incidentData.datadog_metrics.metrics?.latency_p99_ms}ms</p>
                    </div>
                    <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3">
                      <p className="text-blue-300 text-[10px] uppercase font-bold">CPU Usage</p>
                      <p className="text-blue-400 text-lg font-black">{incidentData.datadog_metrics.metrics?.cpu_usage_percent}%</p>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg p-3">
                      <p className="text-emerald-300 text-[10px] uppercase font-bold">Requests/hr</p>
                      <p className="text-emerald-400 text-lg font-black">{incidentData.datadog_metrics.metrics?.request_count_1h?.toLocaleString()}</p>
                    </div>
                  </div>
                  {incidentData.datadog_metrics.alerts?.triggered_alerts?.length > 0 && (
                    <div className="bg-red-500/5 border border-red-500/20 rounded-lg p-3">
                      <p className="text-red-300 text-[10px] uppercase font-bold mb-1">🚨 Active Alerts</p>
                      {incidentData.datadog_metrics.alerts.triggered_alerts.map((a, i) => (
                        <p key={i} className="text-red-400 text-xs">• {a}</p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Layer 2 & 3 (Correlation & Insights) */}
        <div className="lg:col-span-2 space-y-6">
          {incidentData ? (
             <>
                {/* Impact Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-in zoom-in duration-500 delay-100 mb-6">
                  <div className="bg-slate-900/60 backdrop-blur-xl border-2 border-red-500/40 rounded-2xl shadow-[0_0_30px_rgba(239,68,68,0.2)] p-5 relative overflow-hidden group hover:border-red-500/70 transition-all cursor-crosshair">
                     <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/20 rounded-full blur-[40px] group-hover:bg-red-500/40 transition-all animate-pulse"></div>
                     <p className="text-red-300 text-[10px] font-bold tracking-widest uppercase mb-1 flex items-center gap-1"><AlertTriangle size={12} className="text-red-400 animate-bounce"/> Severity</p>
                     <p className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-red-400 to-rose-600">CRITICAL</p>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-5 relative overflow-hidden group hover:border-indigo-500/50 transition-all">
                     <p className="text-slate-400 text-[10px] font-bold tracking-widest uppercase mb-1">Users Affected</p>
                     <p className="text-2xl font-black text-white">{incidentData.impact.users_affected?.toLocaleString()}</p>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-5 relative overflow-hidden group hover:border-orange-500/50 transition-all">
                     <p className="text-slate-400 text-[10px] font-bold tracking-widest uppercase mb-1">Failed Requests</p>
                     <p className="text-2xl font-black text-white">{incidentData.impact.failed_requests?.toLocaleString()}</p>
                  </div>
                  <div className="bg-slate-900/60 backdrop-blur-xl border border-emerald-500/30 rounded-2xl shadow-2xl p-5 relative overflow-hidden group hover:border-emerald-500/50 transition-all">
                     <p className="text-emerald-300 text-[10px] font-bold tracking-widest uppercase mb-1 flex items-center gap-1"><DollarSign size={12}/> Revenue Risk</p>
                     <p className="text-2xl font-black text-emerald-400">${incidentData.impact.revenue_risk?.toLocaleString()}</p>
                  </div>
                </div>

                {/* Main Dashboard Panel */}
                <div className="bg-slate-900/60 backdrop-blur-2xl border border-slate-700/50 rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.5)] p-8 animate-in fade-in slide-in-from-right-8 duration-500 delay-200">
                   <div className="flex flex-col md:flex-row gap-8">
                      <div className="flex-1 space-y-6">
                        <h2 className="text-2xl font-black tracking-tight flex items-center gap-2 text-white">
                          <GitCommit className="text-pink-500" strokeWidth={3} /> ML Blame Probability Engine
                        </h2>
                        
                        {/* Top Blamed Commit Card */}
                        <div className="bg-slate-950/80 rounded-xl p-6 border border-red-500/40 shadow-[inset_0_0_40px_rgba(220,38,38,0.15)] relative overflow-hidden hover:border-red-400/60 transition-all group">
                           <div className="absolute left-0 top-0 bottom-0 w-2 bg-gradient-to-b from-red-500 via-rose-500 to-red-900 group-hover:w-3 transition-all"></div>
                           <h4 className="text-xs tracking-widest uppercase text-red-300 font-bold mb-2">Highest Probability Commit</h4>
                           
                           <div className="flex justify-between items-end mb-4 relative z-10">
                              <p className="text-3xl font-black font-mono text-white tracking-widest">{incidentData.blamed_commit?.sha || "UNAVAILABLE"}</p>
                              <div className="flex items-baseline gap-1 bg-red-950/50 px-3 py-1 rounded-lg border border-red-800/50">
                                 <span className="text-4xl font-black text-red-500">{incidentData.blamed_commit?.score}%</span>
                                 <span className="text-sm font-bold text-red-400 tracking-wider uppercase">Match</span>
                              </div>
                           </div>
                           <p className="text-slate-200 mb-4 text-lg font-medium leading-snug border-l-2 border-slate-700 pl-4 py-1 italic">&quot;{incidentData.blamed_commit?.message || "No relevant commit."}&quot;</p>
                           
                           <div className="flex flex-wrap gap-3 text-sm font-mono mb-3 bg-slate-900 p-3 rounded-lg border border-slate-800">
                             <span className="flex items-center gap-2 text-indigo-300"><Code size={14}/> Files: <strong className="text-white">{incidentData.blamed_commit?.files_changed?.length || 0}</strong></span>
                             <span className="flex items-center gap-2 text-emerald-300"><User size={14}/> <strong className="text-white">{incidentData.blamed_commit?.author || "N/A"}</strong></span>
                             {incidentData.blamed_commit?.analysis?.code_churn > 0 && (
                               <span className="flex items-center gap-2 text-amber-300"><TrendingUp size={14}/> Churn: <strong className="text-white">{incidentData.blamed_commit.analysis.code_churn}</strong></span>
                             )}
                           </div>

                           {/* 🚀 NEW: Enterprise Deployment Risk Score */}
                           {incidentData.enterprise_features?.deployment_risk && (
                             <div className={`mb-4 p-4 rounded-xl border-2 flex items-center justify-between transition-all hover:scale-[1.02] ${
                               incidentData.enterprise_features.deployment_risk.level === 'CRITICAL' ? 'bg-red-500/10 border-red-500/40 text-red-200' :
                               incidentData.enterprise_features.deployment_risk.level === 'HIGH' ? 'bg-orange-500/10 border-orange-500/40 text-orange-200' :
                               'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                             }`}>
                               <div>
                                 <p className="text-[10px] font-black uppercase tracking-[0.2em] opacity-60">Deployment Risk Level</p>
                                 <h4 className="text-xl font-black">{incidentData.enterprise_features.deployment_risk.level}</h4>
                                 <div className="flex flex-wrap gap-1 mt-1">
                                    {incidentData.enterprise_features.deployment_risk.factors?.map((f, i) => (
                                      <span key={i} className="text-[9px] bg-black/30 px-1.5 py-0.5 rounded border border-white/10">{f}</span>
                                    ))}
                                 </div>
                               </div>
                               <div className="text-right">
                                 <p className="text-[10px] font-bold opacity-60">Risk Score</p>
                                 <p className="text-3xl font-black">{incidentData.enterprise_features.deployment_risk.score}%</p>
                               </div>
                             </div>
                           )}

                           {/* 🚀 NEW: Automated Notification Dispatch */}
                           {incidentData.enterprise_features?.automated_notifications && (
                             <div className="mb-4 bg-indigo-500/10 border border-indigo-500/30 rounded-xl p-4 flex items-start gap-4 shadow-lg shadow-indigo-500/5">
                               <div className="bg-indigo-600 p-2 rounded-lg shadow-lg">
                                 <Send size={20} className="text-white" />
                               </div>
                               <div className="flex-1">
                                 <p className="text-[10px] font-black uppercase tracking-widest text-indigo-300">Automated Alert Dispatched</p>
                                 <div className="mt-1 flex flex-col gap-1">
                                   <p className="text-sm font-bold text-white">Target: <span className="text-indigo-400">@{incidentData.enterprise_features.automated_notifications.primary_responder}</span></p>
                                   <p className="text-xs text-slate-400 italic">Squad: {incidentData.enterprise_features.automated_notifications.escalation_team}</p>
                                 </div>
                                 <div className="flex gap-2 mt-2">
                                   {incidentData.enterprise_features.automated_notifications.channels.slice(0, 2).map((c, i) => (
                                     <span key={i} className="text-[9px] font-bold bg-indigo-900/40 px-2 py-0.5 rounded-full border border-indigo-700/50">{c.split(':')[0]}</span>
                                   ))}
                                 </div>
                               </div>
                             </div>
                           )}

                           {/* Dependency Chain Badge */}
                           {incidentData.blamed_commit?.analysis?.dependency_chain?.is_dependency_touch && (
                             <div className="bg-purple-500/10 border border-purple-500/30 rounded-lg p-3 mb-3">
                               <p className="text-purple-300 text-xs font-bold flex items-center gap-1 mb-1">
                                 <Layers size={12}/> Dependency Chain Detected (Depth: {incidentData.blamed_commit.analysis.dependency_chain.depth})
                               </p>
                               <p className="text-purple-200 text-xs">
                                 Affected dependencies: {incidentData.blamed_commit.analysis.dependency_chain.affected_deps?.join(', ') || 'None'}
                               </p>
                               <p className="text-purple-400 text-xs font-mono mt-1">
                                 Dependency blame score: <strong>{(incidentData.blamed_commit.analysis.dependency_chain.blame_score * 100).toFixed(0)}%</strong>
                               </p>
                             </div>
                           )}

                            {/* Jira Ticket Badge */}
                            {incidentData.blamed_commit?.jira && (
                              <div className="flex flex-col gap-2">
                                <p className="text-[10px] font-black text-slate-500 uppercase tracking-widest">Linked Jira Task</p>
                                <div className="inline-flex items-center gap-3 bg-blue-600/15 text-blue-300 border border-blue-500/30 font-bold px-4 py-3 rounded-xl text-sm tracking-wide shadow-[0_0_20px_rgba(59,130,246,0.1)] group/jira">
                                  <div className="bg-blue-600 p-1.5 rounded-lg text-white">
                                    <Link2 size={16}/>
                                  </div>
                                  <div className="flex flex-col">
                                    <span className="text-white text-base">{incidentData.blamed_commit.jira.ticket_id}</span>
                                    <div className="flex gap-2 mt-1">
                                      <span className={`text-[10px] px-2 py-0.5 rounded-md font-black uppercase ${
                                        incidentData.blamed_commit.jira.priority === 'Critical' ? 'bg-red-500 text-white' :
                                        incidentData.blamed_commit.jira.priority === 'High' ? 'bg-orange-500 text-white' :
                                        'bg-slate-700 text-slate-300'
                                      }`}>
                                        {incidentData.blamed_commit.jira.priority}
                                      </span>
                                      <span className="text-[10px] bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-2 py-0.5 rounded-md font-black uppercase">
                                        {incidentData.blamed_commit.jira.type}
                                      </span>
                                    </div>
                                  </div>
                                  <ExternalLink size={14} className="ml-auto opacity-0 group-hover/jira:opacity-100 transition-opacity text-slate-500"/>
                                </div>
                              </div>
                            )}
                             
                             {/* 🧬 NEW: Neural Confidence Matrix Breakdown */}
                             {incidentData.blamed_commit?.analysis?.breakdown && (
                               <div className="mt-6 grid grid-cols-2 gap-3 bg-black/40 p-4 rounded-xl border border-slate-800 animate-in zoom-in duration-300">
                                 <div className="space-y-1.5">
                                   <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">NLP Correlation</p>
                                   <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                                     <div className="h-full bg-pink-500 shadow-[0_0_8px_#ec4899]" style={{width: `${incidentData.blamed_commit.analysis.breakdown.nlp_match}%`}}></div>
                                   </div>
                                 </div>
                                 <div className="space-y-1.5">
                                   <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Dependency Risk</p>
                                   <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                                     <div className="h-full bg-purple-500 shadow-[0_0_8px_#a855f7]" style={{width: `${incidentData.blamed_commit.analysis.breakdown.dependency_risk}%`}}></div>
                                   </div>
                                 </div>
                                 <div className="space-y-1.5">
                                   <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Pattern Recognition</p>
                                   <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                                     <div className="h-full bg-blue-500 shadow-[0_0_8px_#3b82f6]" style={{width: `${incidentData.blamed_commit.analysis.breakdown.pattern_recognition}%`}}></div>
                                   </div>
                                 </div>
                                 <div className="space-y-1.5">
                                   <p className="text-[9px] font-black text-slate-500 uppercase tracking-widest">Infra Signal</p>
                                   <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                                     <div className="h-full bg-emerald-500 shadow-[0_0_8px_#10b981]" style={{width: `${incidentData.blamed_commit.analysis.breakdown.infrastructure_signal}%`}}></div>
                                   </div>
                                 </div>
                               </div>
                             )}
                        </div>

                        {/* All Candidates — Ranked Commit List */}
                        {incidentData.all_candidates?.length > 1 && (
                          <div className="bg-slate-950/40 rounded-xl border border-slate-800/50">
                            <button 
                              onClick={() => setShowAllCandidates(!showAllCandidates)}
                              className="w-full text-left flex items-center justify-between p-4 text-slate-300 font-bold text-sm hover:text-white transition-colors"
                            >
                              <span className="flex items-center gap-2">
                                <GitBranch size={16} className="text-pink-400"/> All Suspect Commits ({incidentData.all_candidates.length})
                              </span>
                              {showAllCandidates ? <ChevronUp size={16}/> : <ChevronDown size={16}/>}
                            </button>
                            {showAllCandidates && (
                              <div className="px-4 pb-4 space-y-2 animate-in fade-in duration-300">
                                {incidentData.all_candidates.map((c, i) => (
                                  <div key={i} className={`flex items-center gap-3 p-3 rounded-lg border ${i === 0 ? 'bg-red-500/5 border-red-500/30' : 'bg-slate-900/40 border-slate-800/50'} font-mono text-xs`}>
                                    <span className="text-slate-500 font-bold w-5">#{i+1}</span>
                                    <span className="text-indigo-300 font-bold w-16">{c.sha?.slice(0,7)}</span>
                                    <span className="flex-1 text-slate-300 truncate">{c.message}</span>
                                    <span className="text-slate-500 text-[10px]">{c.author}</span>
                                    <span className={`font-black text-sm ${getScoreColor(c.score)} px-2 py-0.5 rounded ${getScoreBg(c.score)} border`}>{c.score}%</span>
                                    {c.analysis?.dependency_chain?.is_dependency_touch && (
                                      <span className="text-purple-400 text-[10px] font-bold bg-purple-500/10 px-1.5 py-0.5 rounded" title="Dependency chain detected">DEP</span>
                                    )}
                                    {c.jira && (
                                      <span className="text-blue-400 text-[10px] font-bold bg-blue-500/10 px-1.5 py-0.5 rounded">{c.jira.ticket_id}</span>
                                    )}
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Error Volatility Chart */}
                        <div className="h-48 w-full mt-4 bg-slate-950/40 p-4 rounded-xl border border-slate-800/50 relative">
                          <p className="absolute top-2 left-4 text-xs font-bold tracking-widest text-slate-500 uppercase z-10">Live Error Volatility</p>
                          <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={chartData}>
                              <defs>
                                <linearGradient id="colorErrors" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="5%" stopColor="#ef4444" stopOpacity={0.5}/>
                                  <stop offset="95%" stopColor="#ef4444" stopOpacity={0}/>
                                </linearGradient>
                              </defs>
                              <XAxis dataKey="time" stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
                              <YAxis stroke="#475569" fontSize={10} tickLine={false} axisLine={false} />
                              <Tooltip 
                                contentStyle={{ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderRadius: '8px' }}
                                itemStyle={{ color: '#ef4444' }}
                              />
                              <Area type="monotone" dataKey="errors" stroke="#ef4444" strokeWidth={2} fillOpacity={1} fill="url(#colorErrors)" />
                            </AreaChart>
                          </ResponsiveContainer>
                        </div>
                      </div>

                      {/* AI Chatbot Area */}
                      <div className="md:w-1/3 flex flex-col space-y-4">
                        <div className="h-[550px] bg-indigo-950/20 rounded-2xl border border-indigo-900/30 p-5 flex flex-col backdrop-blur-sm relative overflow-hidden">
                           <h2 className="text-lg font-bold flex items-center gap-2 mb-3 text-indigo-300 pb-2 border-b border-indigo-900/40">
                             <Bot size={18} /> DevOps Copilot 
                           </h2>
                           
                           {/* Chat History View */}
                           <div className="flex-1 overflow-y-auto pr-2 flex flex-col gap-3 pb-2 custom-scrollbar">
                              {chatHistory.length === 0 ? (
                                <div className="flex-1 flex flex-col justify-center items-center text-center px-4">
                                  <div className="w-12 h-12 bg-indigo-900/40 rounded-full flex items-center justify-center mb-3 text-indigo-400 border border-indigo-800/50 shadow-[0_0_15px_rgba(79,70,229,0.2)]">
                                    <Bot size={24} />
                                  </div>
                                  <p className="text-slate-300 font-semibold mb-2 text-sm">Incident Identified.</p>
                                  <p className="text-slate-400 text-xs leading-relaxed">I am your Gemini-powered Copilot. Ask me how to fix this bug or to explain the suspected commit.</p>
                                  
                                  <button 
                                    onClick={() => explainIncident("Why did this incident happen and how do I fix it?")}
                                    className="mt-6 bg-indigo-600/20 hover:bg-indigo-600/40 border border-indigo-500/50 text-indigo-300 font-medium py-2 px-4 rounded-lg transition-all w-full flex justify-center items-center gap-2 text-sm"
                                  >
                                    <Zap size={14} /> Auto-Analyze Root Cause
                                  </button>
                                </div>
                              ) : (
                                chatHistory.map((msg, i) => (
                                  <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2`}>
                                     <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                                        msg.role === 'user' 
                                          ? 'bg-indigo-600 text-white rounded-tr-sm shadow-[0_0_15px_rgba(79,70,229,0.3)]' 
                                          : 'bg-slate-800/80 text-slate-200 rounded-tl-sm border border-slate-700/50'
                                     }`}>
                                       <div className="flex items-center gap-1 mb-1 opacity-70">
                                         {msg.role === 'user' ? <User size={12}/> : <Bot size={12}/>}
                                         <span className="text-[10px] uppercase font-bold tracking-wider">{msg.role === 'user' ? 'You' : 'Copilot'}</span>
                                       </div>
                                       <div className="leading-relaxed whitespace-pre-wrap">{msg.content.replace(/\*\*/g, '')}</div>
                                     </div>
                                  </div>
                                ))
                              )}
                              {loadingExplanation && (
                                <div className="flex justify-start animate-in fade-in">
                                  <div className="bg-slate-800/80 rounded-2xl rounded-tl-sm px-4 py-3 text-sm border border-slate-700/50 flex items-center gap-2">
                                    <div className="w-4 h-4 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
                                    <span className="text-slate-400 text-xs blink">Gemini is thinking...</span>
                                  </div>
                                </div>
                              )}
                              <div ref={chatEndRef} />
                           </div>

                           {/* Chat Input Field */}
                           <div className="pt-3 border-t border-indigo-900/40 mt-auto relative">
                              <input 
                                type="text" 
                                value={chatInput}
                                onChange={(e) => setChatInput(e.target.value)}
                                onKeyDown={(e) => {
                                  if(e.key === 'Enter') {
                                    explainIncident();
                                  }
                                }}
                                disabled={loadingExplanation}
                                placeholder="Ask a question..."
                                className="w-full bg-slate-900/80 border border-slate-700 rounded-full py-2 pl-4 pr-12 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-50"
                              />
                              <button 
                                onClick={() => explainIncident()}
                                disabled={!chatInput.trim() || loadingExplanation}
                                className="absolute right-2 top-4 p-1.5 bg-indigo-600 hover:bg-indigo-500 rounded-full text-white transition-colors disabled:opacity-50"
                              >
                                <Send size={14} />
                              </button>
                           </div>
                        </div>
                      </div>
                   </div>
                </div>
             </>
          ) : (
             <div className="h-full w-full border-2 border-dashed border-slate-800 rounded-2xl flex flex-col items-center justify-center text-slate-500 p-12">
                <Activity size={48} className="mb-4 text-slate-700 opacity-50" />
                <h3 className="text-lg font-medium mb-1">Awaiting Data Ingestion</h3>
                <p className="text-sm text-center max-w-sm">Paste an error log and click &quot;Analyze Log&quot; to generate correlations and AI insights.</p>
             </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
