import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, PlusCircle, Building2, MapPin, Calendar, BookOpen, AlertCircle } from 'lucide-react';
import { tcApi } from '../services/api';
import { Course, TrainingCentreProfile } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

export const CreateBatchPage: React.FC = () => {
  const navigate = useNavigate();

  const [courses, setCourses] = useState<Course[]>([]);
  const [profile, setProfile] = useState<TrainingCentreProfile | null>(null);
  const [loadingMetadata, setLoadingMetadata] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [serverError, setServerError] = useState<string | null>(null);

  // Form Fields
  const [courseId, setCourseId] = useState<string>('');
  const [name, setName] = useState<string>('');
  const [batchNumber, setBatchNumber] = useState<string>('');
  const [branchId, setBranchId] = useState<string>('');
  const [branches, setBranches] = useState<any[]>([]);
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [description, setDescription] = useState<string>('');

  // Field Validation Errors
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    Promise.all([tcApi.getCourses(), tcApi.getProfile(), tcApi.getBranches()])
      .then(([coursesData, profileData, branchesData]) => {
        setCourses(coursesData);
        setProfile(profileData);
        setBranches(branchesData || []);
        if (coursesData.length > 0) {
          setCourseId(coursesData[0].id);
        }
        setLoadingMetadata(false);
      })
      .catch((err) => {
        setServerError('Failed to load courses or centre profile: ' + err.message);
        setLoadingMetadata(false);
      });
  }, []);

  // Auto-generate batch code suggestion when course or centre changes
  const handleCourseChange = (id: string) => {
    setCourseId(id);
    const selectedCourse = courses.find((c) => c.id === id);
    if (selectedCourse && profile && !batchNumber) {
      const year = new Date().getFullYear();
      setBatchNumber(`${profile.trainingCentre.code}-${selectedCourse.code.replace(/[^a-zA-Z0-9]/g, '')}-${year}-B1`);
    }
  };

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};

    if (!courseId) errs.courseId = 'Please select a registered course.';
    if (!name.trim()) errs.name = 'Batch name is required.';
    if (!batchNumber.trim()) errs.batchNumber = 'Unique Batch Code is required.';
    if (!startDate) errs.startDate = 'Start date is required.';
    if (!endDate) errs.endDate = 'End date is required.';

    if (startDate && endDate) {
      const start = new Date(startDate);
      const end = new Date(endDate);
      if (end <= start) {
        errs.endDate = 'End date must be strictly after the start date.';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setServerError(null);

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const created = await tcApi.createBatch({
        name: name.trim(),
        batchNumber: batchNumber.trim().toUpperCase(),
        courseId,
        branchId: branchId || undefined,
        startDate,
        endDate,
        description: description.trim() || undefined,
      });

      // Redirect directly to upload candidates for this new batch
      navigate(`/tc/batches/upload?batchId=${created.id}`);
    } catch (err: any) {
      setServerError(err.message);
      setSubmitting(false);
    }
  };

  if (loadingMetadata) {
    return <LoadingSpinner message="Loading course curricula and centre details..." size="lg" />;
  }

  const selectedCourse = courses.find((c) => c.id === courseId);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Top Header */}
      <div className="flex items-center gap-3">
        <Link
          to="/tc/batches"
          className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">Create Training Batch</h1>
          <p className="text-xs text-slate-400">Initialize a new training cohort before uploading candidate assessments.</p>
        </div>
      </div>

      {serverError && (
        <div className="p-4 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300 flex items-center gap-3">
          <AlertCircle className="w-5 h-5 text-rose-400 flex-shrink-0" />
          <span>{serverError}</span>
        </div>
      )}

      {/* Main Form Card */}
      <form onSubmit={handleSubmit} className="p-6 rounded-xl bg-slate-900/60 border border-slate-800 space-y-6">
        {/* Section 1: Affiliated Centre & District (Readonly verified info) */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-slate-950/60 border border-slate-800/80">
          <div>
            <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5 mb-1">
              <Building2 className="w-3.5 h-3.5 text-indigo-400" />
              <span>Training Centre</span>
            </label>
            <div className="text-xs font-semibold text-white truncate">
              {profile?.trainingCentre.name}
            </div>
            <div className="text-[10px] font-mono text-indigo-400">{profile?.trainingCentre.code}</div>
          </div>

          <div>
            <label className="text-[11px] font-semibold text-slate-400 flex items-center gap-1.5 mb-1">
              <MapPin className="w-3.5 h-3.5 text-emerald-400" />
              <span>Assigned District</span>
            </label>
            <div className="text-xs font-semibold text-white">
              {profile?.trainingCentre.district}
            </div>
            <div className="text-[10px] font-mono text-slate-400">Accreditation: {profile?.trainingCentre.accreditationNo}</div>
          </div>
        </div>

        {/* Section 2: Course Selection */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Registered Course Curriculum <span className="text-rose-400">*</span>
          </label>
          <div className="relative">
            <select
              value={courseId}
              onChange={(e) => handleCourseChange(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            >
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} - {c.title} ({c.durationHours} Hours)
                </option>
              ))}
            </select>
          </div>
          {errors.courseId && <p className="text-[11px] text-rose-400 mt-1">{errors.courseId}</p>}

          {/* Course Details Pill Info */}
          {selectedCourse && (
            <div className="mt-2.5 p-3 rounded-lg bg-indigo-950/20 border border-indigo-800/30 text-[11px] text-indigo-200/90 flex flex-wrap gap-x-6 gap-y-1">
              <span><strong>Duration:</strong> {selectedCourse.durationHours} Hours</span>
              <span><strong>Min. Attendance:</strong> {selectedCourse.minAttendancePct}%</span>
              <span><strong>Min. Passing Marks:</strong> {selectedCourse.minPassingMarks}</span>
              <span><strong>Practical Exam:</strong> {selectedCourse.hasPractical ? 'Yes' : 'No'}</span>
            </div>
          )}
        </div>

        {/* Section 2B: Training Centre Branch */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center justify-between">
            <span>Branch Location (Optional)</span>
            <span className="text-[11px] text-indigo-400 font-normal">
              {branches.length > 0 ? `${branches.length} branch(es) available` : 'Main Campus'}
            </span>
          </label>
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          >
            <option value="">Main Campus (Default)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code}) {b.city ? `- ${b.city}` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Section 3: Batch Identity */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Batch Name <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. Morning Web Dev Batch 2026-A"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            {errors.name && <p className="text-[11px] text-rose-400 mt-1">{errors.name}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              Batch Code (Unique Identifier) <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              placeholder="e.g. TC101-FSWD-2026-B1"
              value={batchNumber}
              onChange={(e) => setBatchNumber(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700/80 text-xs font-mono text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 uppercase"
            />
            {errors.batchNumber && <p className="text-[11px] text-rose-400 mt-1">{errors.batchNumber}</p>}
          </div>
        </div>

        {/* Section 4: Schedule */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Cohort Start Date</span> <span className="text-rose-400">*</span>
            </label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            {errors.startDate && <p className="text-[11px] text-rose-400 mt-1">{errors.startDate}</p>}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <span>Cohort End Date</span> <span className="text-rose-400">*</span>
            </label>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
            {errors.endDate && <p className="text-[11px] text-rose-400 mt-1">{errors.endDate}</p>}
          </div>
        </div>

        {/* Section 5: Description / Notes */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1.5">
            Cohort Notes / Description (Optional)
          </label>
          <textarea
            rows={3}
            placeholder="Provide any context about batch timings, lab equipment, or special requirements..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3.5 py-2 rounded-lg bg-slate-950 border border-slate-700/80 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
          />
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-slate-800 flex items-center justify-end gap-3">
          <Link
            to="/tc/batches"
            className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white shadow-sm shadow-indigo-600/30 transition-colors"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{submitting ? 'Creating Batch...' : 'Create Batch & Proceed to Upload'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
