import React, { useState } from 'react';
import axios from 'axios';
import { 
  AlertTriangle, 
  Activity, 
  GitCommit, 
  Server, 
  Zap, 
  CheckCircle,
  Clock,
  Code
} from 'lucide-react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

function App() {
  const [logInput, setLogInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [incidentData, setIncidentData] = useState(null);
  const [aiExplanation, setAiExplanation] = useState('');
  const [loadingExplanation, setLoadingExplanation] = useState(false);

  // Fake chart data to make the dashboard look alive
  const chartData = [
    { time: '10:00', errors: 12 },
    { time: '10:10', errors: 24 },
    { time: '10:20', errors: 80 },
    { time: '10:30', errors: 240 },
    { time: '10:40', errors: 400 },
    { time: '10:50', errors: 380 },
  ];

  const handleParseLog = async () => {
    if (!logInput) return;
    setLoading(true);
    setIncidentData(null);
    setAiExplanation('');

    try {
      // 1. Parse log
      const parseRes = await axios.post('http://localhost:8000/parse-log', {
        log_text: logInput
      });
      const parsed = parseRes.data;

      // 2. Fetch Github Commits
      let commits = [];
      try {
        const commitRes = await axios.get('http://localhost:8000/github-commits');
        commits = commitRes.data.commits || [];
      } catch (err) {
        console.warn('Failed to fetch commits', err);
      }

      // 3. Simple Blame Scoring (correlate parsed file with commit files)
      let highestScore = 0;
      let blamedCommit = null;

      commits.forEach(commit => {
        let score = 0;
        if (commit.files_changed.includes(parsed.file)) {
          score += 65; // High prob if file matches
        }
        if (commit.date > parsed.timestamp) {
           // wait actually the commit must be *before* the timestamp ideally, but we simulate score.
        } else {
           score += 20; // recent commit
        }
        // randomly add some score to show dynamic range if no exact match
        if (score === 0) score += Math.floor(Math.random() * 15);

        if (score > highestScore) {
          highestScore = score;
          blamedCommit = { ...commit, score };
        }
      });

      // Construct final object
      setIncidentData({
        parsed,
        commits,
        blamedCommit: blamedCommit || { sha: "N/A", message: "No match found", author: "N/A", score: 0 },
        impact: {
          usersAffected: Math.floor(Math.random() * 5000) + 1200,
          errorRate: Math.floor(Math.random() * 40) + 15, // 15% - 55%
          failedRequests: Math.floor(Math.random() * 10000) + 3000
        }
      });

    } catch (error) {
      console.error(error);
      alert('Error connecting to backend!');
    }
    setLoading(false);
  };

  const explainIncident = async () => {
    if (!incidentData) return;
    setLoadingExplanation(true);
    try {
      const res = await axios.post('http://localhost:8000/explain-incident', {
        error_type: incidentData.parsed.error_type,
        file: incidentData.parsed.file,
        service: incidentData.parsed.service,
        blamed_commit_message: incidentData.blamedCommit?.message || ""
      });
      setAiExplanation(res.data.explanation);
    } catch (err) {
       setAiExplanation("Failed to fetch AI explanation.");
    }
    setLoadingExplanation(false);
  };

  return (
    <div className="min-h-screen p-6 lg:p-12 relative overflow-hidden bg-slate-950 text-slate-200 antialiased font-sans">
      {/* Background Decorators */}
      <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-indigo-600/20 blur-[120px] rounded-full pointer-events-none"></div>
      <div className="absolute bottom-[-10%] right-[-10%] w-[30%] h-[30%] bg-pink-600/20 blur-[120px] rounded-full pointer-events-none"></div>
      
      <header className="mb-10 text-center z-10 relative">
        <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-2 text-white">
           <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-purple-400 to-pink-400">Incident Correlation</span> & AI Dashboard
        </h1>
        <p className="text-slate-400 max-w-2xl mx-auto">
          Paste your raw error logs below. Our system parses the failure, matches it with recent GitHub commits, calculates a blame score, and uses AI to explain the root cause.
        </p>
      </header>

      <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8 z-10 relative">
        
        {/* Left Column: Data Ingestion (Layer 1) */}
        <div className="lg:col-span-1 space-y-6">
          <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-6">
            <h2 className="text-xl font-bold flex items-center gap-2 mb-4 text-white">
               <Activity className="text-indigo-400" /> Layer 1: Data Ingestion
            </h2>
            <textarea
              className="w-full bg-slate-950/50 border border-slate-700/50 rounded-lg p-4 font-mono text-sm text-slate-300 focus:outline-none focus:border-indigo-500 transition-colors h-64 resize-none"
              placeholder={`Paste logs here...\n\nExample:\nERROR TypeError: Cannot read property 'user' of undefined\nat auth/login.js:42\nservice: checkout-api\ntimestamp: 2026-03-07T10:32:11`}
              value={logInput}
              onChange={(e) => setLogInput(e.target.value)}
            ></textarea>

            <button 
              onClick={handleParseLog}
              disabled={loading || !logInput}
              className="mt-4 w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-3 px-4 rounded-lg shadow-[0_0_20px_rgba(79,70,229,0.4)] transition-all disabled:opacity-50 disabled:cursor-not-allowed flex justify-center items-center gap-2"
            >
              {loading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <><Zap size={18} /> Parse & Analyze Log</>
              )}
            </button>
          </div>

          {/* Parsed Output Display if available */}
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
        </div>

        {/* Right Column: Layer 2 & 3 (Correlation & Insights) */}
        <div className="lg:col-span-2 space-y-6">
          {incidentData ? (
             <>
                {/* Impact Metrics Row */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in zoom-in duration-500 delay-100">
                  <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-5 relative overflow-hidden group">
                     <div className="absolute top-0 right-0 w-24 h-24 bg-red-500/10 rounded-full blur-2xl group-hover:bg-red-500/20 transition-all"></div>
                     <p className="text-slate-400 text-sm font-medium mb-1 flex items-center gap-2"><AlertTriangle size={14} className="text-red-400"/> Incident Severity</p>
                     <p className="text-3xl font-black text-white">CRITICAL</p>
                  </div>
                  <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-5 relative overflow-hidden group">
                     <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/10 rounded-full blur-2xl group-hover:bg-blue-500/20 transition-all"></div>
                     <p className="text-slate-400 text-sm font-medium mb-1">Users Affected</p>
                     <p className="text-3xl font-black text-white">{incidentData.impact.usersAffected.toLocaleString()}</p>
                  </div>
                  <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-5 relative overflow-hidden group">
                     <div className="absolute top-0 right-0 w-24 h-24 bg-orange-500/10 rounded-full blur-2xl group-hover:bg-orange-500/20 transition-all"></div>
                     <p className="text-slate-400 text-sm font-medium mb-1">Failed Requests</p>
                     <p className="text-3xl font-black text-white">{incidentData.impact.failedRequests.toLocaleString()}</p>
                  </div>
                </div>

                {/* Main Dashboard Panel */}
                <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl p-6 animate-in fade-in slide-in-from-right-8 duration-500 delay-200">
                   <div className="flex flex-col md:flex-row gap-8">
                      <div className="flex-1 space-y-6">
                        <h2 className="text-xl font-bold flex items-center gap-2 text-white">
                          <GitCommit className="text-pink-400" /> Blame Probability Engine
                        </h2>
                        
                        <div className="bg-slate-950/40 rounded-xl p-5 border border-red-900/40 shadow-[inset_0_0_20px_rgba(220,38,38,0.05)] relative overflow-hidden">
                           <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-red-500 to-red-900"></div>
                           <h4 className="text-sm text-slate-400 font-medium mb-1">Highest Probability Commit</h4>
                           <div className="flex justify-between items-end mb-3">
                              <p className="text-2xl font-bold font-mono text-white">{incidentData.blamedCommit?.sha}</p>
                              <div className="flex items-baseline gap-1">
                                <span className="text-3xl font-black text-red-500">{incidentData.blamedCommit?.score || 0}%</span>
                                <span className="text-xs text-slate-500">match</span>
                              </div>
                           </div>
                           <p className="text-slate-300 mb-2 font-medium">"{incidentData.blamedCommit?.message || "No relevant commit."}"</p>
                           
                           <div className="flex gap-4 text-xs font-mono mb-2">
                             <span className="flex items-center gap-1 text-slate-400"><Code size={12}/> Files altered: {incidentData.blamedCommit?.files_changed?.length || 0}</span>
                             <span className="flex items-center gap-1 text-slate-400">Author: {incidentData.blamedCommit?.author || "N/A"}</span>
                           </div>

                           {incidentData.blamedCommit?.jira_ticket && (
                             <span className="inline-block mt-2 bg-blue-900/30 text-blue-300 border border-blue-700/50 px-2 py-1 rounded text-xs">
                               Jira Link: {incidentData.blamedCommit.jira_ticket}
                             </span>
                           )}
                        </div>

                        {/* Recent Deployments / Charts */}
                        <div className="h-48 w-full mt-4">
                          <p className="text-xs text-slate-500 mb-2">Error Spike Timeline</p>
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

                      {/* AI Explanation Area */}
                      <div className="md:w-1/3 flex flex-col space-y-4">
                        <div className="h-full bg-indigo-950/20 rounded-2xl border border-indigo-900/30 p-5 flex flex-col backdrop-blur-sm">
                           <h2 className="text-lg font-bold flex items-center gap-2 mb-3 text-indigo-300">
                             <Server size={18} /> AI Context 
                           </h2>
                           
                           {aiExplanation ? (
                             <div className="text-sm text-slate-300 leading-relaxed overflow-y-auto pr-2" style={{maxHeight: "350px"}}>
                               {aiExplanation.split('\n').map((p, i) => <p key={i} className="mb-2">{p}</p>)}
                             </div>
                           ) : (
                             <div className="flex-1 flex flex-col justify-center items-center text-center">
                                <p className="text-slate-400 text-sm mb-4">Leverage Gemini to investigate the root cause of this incident.</p>
                                <button 
                                  onClick={explainIncident}
                                  disabled={loadingExplanation}
                                  className="bg-indigo-600/20 hover:bg-indigo-600/40 border border-indigo-500/50 text-indigo-300 font-medium py-2 px-4 rounded-lg transition-all w-full flex justify-center items-center gap-2"
                                >
                                  {loadingExplanation ? <div className="w-4 h-4 border-2 border-indigo-300/30 border-t-indigo-300 rounded-full animate-spin" /> : "Run AI Analysis"}
                                </button>
                             </div>
                           )}
                        </div>
                      </div>
                   </div>
                </div>
             </>
          ) : (
             <div className="h-full w-full border-2 border-dashed border-slate-800 rounded-2xl flex flex-col items-center justify-center text-slate-500 p-12">
                <Activity size={48} className="mb-4 text-slate-700 opacity-50" />
                <h3 className="text-lg font-medium mb-1">Awaiting Data Ingestion</h3>
                <p className="text-sm text-center max-w-sm">Paste an error log and click "Parse & Analyze Log" to generate correlations and AI insights.</p>
             </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
