import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Plus,
  ChevronDown,
  ChevronUp,
  X,
  CheckCircle2,
  AlertTriangle,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import { adminApi } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { ErrorMessage } from '../components/common/ErrorMessage';

function RuleVersionBadge({ isActive }: { isActive: boolean }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold ${isActive ? 'bg-emerald-900/40 text-emerald-300 border border-emerald-500/20' : 'bg-slate-700 text-slate-400'}`}>
      {isActive ? 'ACTIVE' : 'INACTIVE'}
    </span>
  );
}

export const AdminCourseRulesPage: React.FC = () => {
  const [courses, setCourses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [toggleLoading, setToggleLoading] = useState<string | null>(null);

  // Create course modal
  const [createCourseOpen, setCreateCourseOpen] = useState(false);
  const [courseForm, setCourseForm] = useState({
    title: '', code: '', description: '',
    minAttendancePct: '', minPassingMarks: '', durationHours: '',
    minTheoryMarks: '', minPracticalMarks: '', maxTheoryMarks: '', maxPracticalMarks: '', maxMarks: '',
    hasPractical: false, passingGrade: '',
  });
  const [courseLoading, setCourseLoading] = useState(false);
  const [courseError, setCourseError] = useState('');
  const [courseSuccess, setCourseSuccess] = useState(false);

  // Add rule version modal
  const [ruleTarget, setRuleTarget] = useState<any>(null);
  const [ruleForm, setRuleForm] = useState({
    minAttendancePercent: '', minTheoryMarks: '', minPracticalMarks: '', minTotalMarks: '',
    totalTheoryMarks: '', totalPracticalMarks: '', passingGrade: '',
  });
  const [ruleLoading, setRuleLoading] = useState(false);
  const [ruleError, setRuleError] = useState('');
  const [ruleSuccess, setRuleSuccess] = useState(false);

  const fetchCourses = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getCourses();
      setCourses(res.data || res || []);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCourses(); }, []);

  const handleCreateCourse = async () => {
    if (!courseForm.name.trim() || !courseForm.code.trim()) {
      setCourseError('Course name and code are required.');
      return;
    }
    setCourseLoading(true);
    setCourseError('');
    try {
      const payload = {
        ...courseForm,
        minAttendancePercent: courseForm.minAttendancePercent ? parseFloat(courseForm.minAttendancePercent) : undefined,
        minTheoryMarks: courseForm.minTheoryMarks ? parseFloat(courseForm.minTheoryMarks) : undefined,
        minPracticalMarks: courseForm.minPracticalMarks ? parseFloat(courseForm.minPracticalMarks) : undefined,
        minTotalMarks: courseForm.minTotalMarks ? parseFloat(courseForm.minTotalMarks) : undefined,
        totalTheoryMarks: courseForm.totalTheoryMarks ? parseFloat(courseForm.totalTheoryMarks) : undefined,
        totalPracticalMarks: courseForm.totalPracticalMarks ? parseFloat(courseForm.totalPracticalMarks) : undefined,
        durationHours: courseForm.durationHours ? parseInt(courseForm.durationHours) : undefined,
      };
      await adminApi.createCourse(payload);
      setCourseSuccess(true);
      setTimeout(() => { setCreateCourseOpen(false); setCourseSuccess(false); setCourseForm({ name: '', code: '', description: '', minAttendancePercent: '', minTheoryMarks: '', minPracticalMarks: '', minTotalMarks: '', totalTheoryMarks: '', totalPracticalMarks: '', passingGrade: '', durationHours: '' }); fetchCourses(); }, 1500);
    } catch (e: any) {
      setCourseError(e.message);
    } finally {
      setCourseLoading(false);
    }
  };

  const handleAddRuleVersion = async () => {
    setRuleLoading(true);
    setRuleError('');
    try {
      const payload = {
        minAttendancePercent: ruleForm.minAttendancePercent ? parseFloat(ruleForm.minAttendancePercent) : undefined,
        minTheoryMarks: ruleForm.minTheoryMarks ? parseFloat(ruleForm.minTheoryMarks) : undefined,
        minPracticalMarks: ruleForm.minPracticalMarks ? parseFloat(ruleForm.minPracticalMarks) : undefined,
        minTotalMarks: ruleForm.minTotalMarks ? parseFloat(ruleForm.minTotalMarks) : undefined,
        totalTheoryMarks: ruleForm.totalTheoryMarks ? parseFloat(ruleForm.totalTheoryMarks) : undefined,
        totalPracticalMarks: ruleForm.totalPracticalMarks ? parseFloat(ruleForm.totalPracticalMarks) : undefined,
        passingGrade: ruleForm.passingGrade || undefined,
      };
      await adminApi.createCourseRuleVersion(ruleTarget.id, payload);
      setRuleSuccess(true);
      setTimeout(() => { setRuleTarget(null); setRuleSuccess(false); fetchCourses(); }, 1500);
    } catch (e: any) {
      setRuleError(e.message);
    } finally {
      setRuleLoading(false);
    }
  };

  const handleToggleRule = async (ruleId: string, isActive: boolean) => {
    setToggleLoading(ruleId);
    try {
      await adminApi.toggleCourseRuleStatus(ruleId, !isActive);
      fetchCourses();
    } catch (e: any) {
      alert('Failed: ' + e.message);
    } finally {
      setToggleLoading(null);
    }
  };

  const numericField = (key: string, label: string, form: any, setForm: any) => (
    <div key={key}>
      <label className="block text-xs font-semibold text-slate-400 mb-1">{label}</label>
      <input
        type="number"
        step="any"
        value={form[key]}
        onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500"
      />
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-purple-400" /> Course Rules
          </h1>
          <p className="text-sm text-slate-400 mt-1">Manage courses and their versioned eligibility rules. Rule versions are immutable once created.</p>
        </div>
        <button
          onClick={() => { setCourseError(''); setCourseSuccess(false); setCreateCourseOpen(true); }}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-sm font-semibold transition-colors"
        >
          <Plus className="w-4 h-4" /> New Course
        </button>
      </div>

      {error && <ErrorMessage message={error} />}
      {loading ? (
        <div className="flex items-center justify-center py-20"><LoadingSpinner /></div>
      ) : courses.length === 0 ? (
        <div className="text-center py-16 text-slate-500 text-sm">No courses found.</div>
      ) : (
        <div className="space-y-3">
          {courses.map((c) => (
            <div key={c.id} className="bg-slate-900 rounded-2xl border border-slate-800 overflow-hidden">
              {/* Course header */}
              <div
                className="flex items-center justify-between px-5 py-4 cursor-pointer hover:bg-slate-800/40 transition-colors"
                onClick={() => setExpanded(expanded === c.id ? null : c.id)}
              >
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-purple-500/15 border border-purple-500/20 flex items-center justify-center">
                    <BookOpen className="w-4 h-4 text-purple-400" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">{c.name}</p>
                    <p className="text-[10px] text-slate-500 font-mono">{c.code} · {c.rules?.length || 0} rule version(s)</p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={(e) => { e.stopPropagation(); setRuleTarget(c); setRuleForm({ minAttendancePercent: '', minTheoryMarks: '', minPracticalMarks: '', minTotalMarks: '', totalTheoryMarks: '', totalPracticalMarks: '', passingGrade: '' }); setRuleError(''); setRuleSuccess(false); }}
                    className="px-3 py-1.5 rounded-xl bg-purple-500/10 hover:bg-purple-500/20 text-purple-400 text-xs font-semibold border border-purple-500/20 transition-colors"
                  >
                    + New Version
                  </button>
                  {expanded === c.id ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                </div>
              </div>

              {/* Rule versions accordion */}
              {expanded === c.id && (
                <div className="border-t border-slate-800 px-5 py-4 space-y-3">
                  {!c.rules || c.rules.length === 0 ? (
                    <p className="text-xs text-slate-500">No rule versions. Create the first one.</p>
                  ) : (
                    c.rules.map((r: any) => (
                      <div key={r.id} className="bg-slate-800 rounded-xl p-4 border border-slate-700 flex items-start gap-4">
                        <div className="flex-1 grid grid-cols-3 gap-x-6 gap-y-2">
                          <div>
                            <p className="text-[10px] text-slate-500">Version</p>
                            <p className="text-xs font-bold text-white">v{r.version}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Min Attendance</p>
                            <p className="text-xs text-slate-300">{r.minAttendancePercent != null ? `${r.minAttendancePercent}%` : '—'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Min Theory</p>
                            <p className="text-xs text-slate-300">{r.minTheoryMarks ?? '—'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Min Practical</p>
                            <p className="text-xs text-slate-300">{r.minPracticalMarks ?? '—'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Min Total</p>
                            <p className="text-xs text-slate-300">{r.minTotalMarks ?? '—'}</p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Passing Grade</p>
                            <p className="text-xs text-slate-300">{r.passingGrade || '—'}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3 flex-shrink-0">
                          <RuleVersionBadge isActive={r.isActive} />
                          <button
                            onClick={() => handleToggleRule(r.id, r.isActive)}
                            disabled={toggleLoading === r.id}
                            className={`p-1.5 rounded-lg transition-colors ${r.isActive ? 'text-emerald-400 hover:bg-emerald-500/10' : 'text-slate-400 hover:bg-slate-700'}`}
                            title={r.isActive ? 'Deactivate' : 'Activate'}
                          >
                            {toggleLoading === r.id ? <LoadingSpinner /> : r.isActive ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                  <div className="p-3 rounded-xl bg-amber-900/15 border border-amber-500/20 flex items-start gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <p className="text-[10px] text-amber-300">Rule versions are immutable. Existing batches retain their snapshot. Toggle active/inactive to control which version applies to new batches.</p>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Create Course Modal */}
      {createCourseOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 flex-shrink-0">
              <h2 className="text-base font-bold text-white">Create New Course</h2>
              <button onClick={() => setCreateCourseOpen(false)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 flex-1">
              {courseSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-semibold">Course created successfully.</span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Course Name <span className="text-red-400">*</span></label>
                      <input type="text" value={courseForm.name} onChange={(e) => setCourseForm({ ...courseForm, name: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500" />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Course Code <span className="text-red-400">*</span></label>
                      <input type="text" value={courseForm.code} onChange={(e) => setCourseForm({ ...courseForm, code: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500" />
                    </div>
                    {numericField('minAttendancePercent', 'Min Attendance %', courseForm, setCourseForm)}
                    {numericField('minTheoryMarks', 'Min Theory Marks', courseForm, setCourseForm)}
                    {numericField('minPracticalMarks', 'Min Practical Marks', courseForm, setCourseForm)}
                    {numericField('minTotalMarks', 'Min Total Marks', courseForm, setCourseForm)}
                    {numericField('totalTheoryMarks', 'Total Theory Marks', courseForm, setCourseForm)}
                    {numericField('totalPracticalMarks', 'Total Practical Marks', courseForm, setCourseForm)}
                    {numericField('durationHours', 'Duration (Hours)', courseForm, setCourseForm)}
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Passing Grade</label>
                      <input type="text" value={courseForm.passingGrade} onChange={(e) => setCourseForm({ ...courseForm, passingGrade: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500" />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Description</label>
                    <textarea rows={2} value={courseForm.description} onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500 resize-none" />
                  </div>
                  {courseError && <p className="text-xs text-red-400">{courseError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setCreateCourseOpen(false)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                    <button onClick={handleCreateCourse} disabled={courseLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                      {courseLoading ? <LoadingSpinner /> : <><Plus className="w-4 h-4" /> Create Course</>}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Rule Version Modal */}
      {ruleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md shadow-2xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800">
              <h2 className="text-base font-bold text-white">New Rule Version — {ruleTarget.name}</h2>
              <button onClick={() => setRuleTarget(null)} className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400"><X className="w-4 h-4" /></button>
            </div>
            <div className="p-6 space-y-4">
              {ruleSuccess ? (
                <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-900/20 border border-emerald-500/20 text-emerald-300">
                  <CheckCircle2 className="w-5 h-5" />
                  <span className="text-sm font-semibold">New rule version created. Previous version deactivated.</span>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    {numericField('minAttendancePercent', 'Min Attendance %', ruleForm, setRuleForm)}
                    {numericField('minTheoryMarks', 'Min Theory Marks', ruleForm, setRuleForm)}
                    {numericField('minPracticalMarks', 'Min Practical Marks', ruleForm, setRuleForm)}
                    {numericField('minTotalMarks', 'Min Total Marks', ruleForm, setRuleForm)}
                    {numericField('totalTheoryMarks', 'Total Theory Marks', ruleForm, setRuleForm)}
                    {numericField('totalPracticalMarks', 'Total Practical Marks', ruleForm, setRuleForm)}
                    <div>
                      <label className="block text-xs font-semibold text-slate-400 mb-1">Passing Grade</label>
                      <input type="text" value={ruleForm.passingGrade} onChange={(e) => setRuleForm({ ...ruleForm, passingGrade: e.target.value })} className="w-full px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-sm text-white focus:outline-none focus:border-purple-500" />
                    </div>
                  </div>
                  {ruleError && <p className="text-xs text-red-400">{ruleError}</p>}
                  <div className="flex gap-3">
                    <button onClick={() => setRuleTarget(null)} className="flex-1 py-2 rounded-xl bg-slate-700 hover:bg-slate-600 text-white text-sm font-semibold transition-colors">Cancel</button>
                    <button onClick={handleAddRuleVersion} disabled={ruleLoading} className="flex-1 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white text-sm font-semibold transition-colors flex items-center justify-center gap-2">
                      {ruleLoading ? <LoadingSpinner /> : <><Plus className="w-4 h-4" /> Add Version</>}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
