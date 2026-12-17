import { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  FileText,
  MessageSquare,
  CalendarCheck2,
  Globe,
  Sparkles,
  CheckCircle2,
  XCircle,
  Plus,
  Send,
  Trash2,
  ExternalLink,
  Loader2,
  Award,
  Star,
  LayoutGrid,
} from 'lucide-react';
import RecruiterLayout from '../../layouts/RecruiterLayout';
import applicationApi from '../../api/applicationApi';
import interviewApi from '../../api/interviewApi';
import offerApi from '../../api/offerApi';
import RecruiterResumeViewerModal from '../../components/recruiter/RecruiterResumeViewerModal';
import RejectionReasonModal from '../../components/recruiter/RejectionReasonModal';
import { useToast } from '../../context/ToastContext';
import { resolvePhotoUrl } from '../../utils/imageUrl';
import MarkdownContent from '../../components/common/MarkdownContent';

const LinkedinIcon = (props) => (
  <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
    <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 8.76a1.53 1.53 0 1 0 0-3.05 1.53 1.53 0 0 0 0 3.05m1.39 9.74v-8.37H5.07v8.37h2.78z" />
  </svg>
);

export default function RecruiterApplicationDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [application, setApplication] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('experience'); // 'experience' | 'education' | 'materials' | 'feedback'
  const [appInterviews, setAppInterviews] = useState([]);
  const [offer, setOffer] = useState(null);

  // Modals
  const [resumeModalOpen, setResumeModalOpen] = useState(false);
  const [rejectionModalOpen, setRejectionModalOpen] = useState(false);

  // Notes state
  const [newNoteText, setNewNoteText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);

  useEffect(() => {
    fetchApplicationDossier();
    fetchAppInterviews();
    fetchApplicationOffer();
  }, [id]);

  const fetchApplicationOffer = async () => {
    try {
      const res = await offerApi.getRecruiterApplicationOffer(id);
      setOffer(res.data?.offer || null);
    } catch {
      // Non-fatal
    }
  };

  const fetchAppInterviews = async () => {
    try {
      const res = await interviewApi.getRecruiterInterviews({ application_id: id });
      setAppInterviews(res.data?.interviews || []);
    } catch {
      // Non-fatal
    }
  };

  const fetchApplicationDossier = async () => {
    setLoading(true);
    try {
      const res = await applicationApi.getRecruiterApplicationDetail(id);
      setApplication(res.data);
    } catch {
      showToast('Application dossier not found.', 'error');
      navigate('/recruiter/applicants');
    } finally {
      setLoading(false);
    }
  };

  const handleStageMove = async (targetStageId) => {
    try {
      await applicationApi.moveApplicationStage(id, { target_stage_id: targetStageId });
      showToast('Pipeline stage updated.', 'success');
      fetchApplicationDossier();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to update stage.', 'error');
    }
  };

  const handleShortlist = async () => {
    try {
      await applicationApi.shortlistApplication(id);
      showToast('Candidate shortlisted!', 'success');
      fetchApplicationDossier();
    } catch {
      showToast('Failed to shortlist.', 'error');
    }
  };

  const handleHire = async () => {
    try {
      await applicationApi.hireApplication(id);
      showToast('Candidate marked as hired!', 'success');
      fetchApplicationDossier();
    } catch {
      showToast('Failed to mark as hired.', 'error');
    }
  };

  const handleReject = async (reason) => {
    try {
      await applicationApi.rejectApplication(id, { rejection_reason: reason });
      showToast('Application rejected.', 'info');
      fetchApplicationDossier();
    } catch {
      showToast('Failed to reject application.', 'error');
    }
  };

  const handleAddNote = async (e) => {
    e?.preventDefault();
    if (!newNoteText.trim()) return;

    setSubmittingNote(true);
    try {
      await applicationApi.addApplicationNote(id, { note: newNoteText.trim() });
      showToast('Note added.', 'success');
      setNewNoteText('');
      fetchApplicationDossier();
    } catch {
      showToast('Failed to add note.', 'error');
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      await applicationApi.deleteApplicationNote(id, noteId);
      showToast('Note removed.', 'info');
      fetchApplicationDossier();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to delete note.', 'error');
    }
  };

  if (loading) {
    return (
      <RecruiterLayout>
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-3">
          <Loader2 className="w-8 h-8 animate-spin text-[#0058be]" />
          <p className="text-xs text-[#71787e]">Loading candidate screening dossier...</p>
        </div>
      </RecruiterLayout>
    );
  }

  if (!application) return null;

  const candidate = application.candidate_profile || {};
  const job = application.job || {};
  const ats = application.ats_match || {};
  const stages = application.stages || [];
  const currentStage = application.current_stage || {};

  return (
    <RecruiterLayout>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Breadcrumb Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#71787e]">
          <div className="flex items-center gap-2">
            <Link
              to="/recruiter/applicants"
              className="hover:text-[#0058be] transition-colors flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Applicants Directory</span>
            </Link>
            <span>/</span>
            <span className="text-[#191c1e] font-bold">{candidate.full_name}</span>
          </div>
          {job?.id && (
            <Link
              to={`/recruiter/jobs/${job.id}/pipeline`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#c1c7ce] bg-white hover:bg-[#f1f4f6] text-[#191c1e] text-xs font-bold transition-colors shadow-2xs"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-[#0058be]" />
              <span>View Pipeline / Kanban</span>
            </Link>
          )}
        </div>

        {/* Top Header Section (Figma Page 7) */}
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#e0e3e5] shadow-xs space-y-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-5">
            <div>
              <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[#71787e]">
                <span>Applicant</span>
                <span>•</span>
                <span>Applied {new Date(application.applied_at).toLocaleDateString()}</span>
                {application.reviewed_at && (
                  <>
                    <span>•</span>
                    <span className="text-[#0058be]">First Reviewed</span>
                  </>
                )}
              </div>
              <h1 className="text-3xl font-black text-[#191c1e] tracking-tight mt-1">
                {candidate.full_name}
              </h1>
              <p className="text-xs text-[#71787e] mt-1">
                Applying for:{' '}
                <span className="font-bold text-[#191c1e]">{job.job_title}</span> • Req ID: #{job.id}
              </p>
            </div>

            {/* Header Action Buttons (Figma Page 7) */}
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Resume Button */}
              <button
                type="button"
                onClick={() => setResumeModalOpen(true)}
                className="px-4 py-2.5 rounded-xl border border-[#c1c7ce] text-xs font-bold text-[#41474d] hover:bg-[#f1f4f6] transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <FileText className="w-4 h-4 text-[#0058be]" />
                <span>Resume</span>
              </button>

              {/* Message */}
              <button
                type="button"
                onClick={() => navigate(`/recruiter/messages?applicationId=${id}`)}
                className="px-4 py-2.5 rounded-xl border border-[#c1c7ce] text-xs font-bold text-[#41474d] hover:bg-[#f1f4f6] transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <MessageSquare className="w-4 h-4 text-[#0058be]" />
                <span>Message</span>
              </button>

              {/* Schedule Interview */}
              <button
                type="button"
                onClick={() => navigate(`/recruiter/applications/${id}/schedule-interview`)}
                className="px-4 py-2.5 rounded-xl bg-[#0058be] hover:bg-[#004ca5] text-white text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer shadow-xs"
              >
                <CalendarCheck2 className="w-4 h-4" />
                <span>Schedule Interview</span>
              </button>

              {/* Offer Button / Status Badge */}
              {application.application_status === 'declined' || offer?.status === 'declined' ? (
                <span className="px-4 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-[#ba1a1a] text-xs font-bold flex items-center gap-2 shadow-xs">
                  <XCircle className="w-4 h-4 text-[#ba1a1a]" />
                  <span>Offer Rejected</span>
                </span>
              ) : ['offer_sent', 'accepted'].includes(application.application_status) ? (
                <button
                  type="button"
                  onClick={() => navigate(`/recruiter/applications/${id}/create-offer`)}
                  className="px-4 py-2.5 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs"
                >
                  <Award className="w-4 h-4 text-amber-600" />
                  <span>
                    {application.application_status === 'accepted' ? 'Offer Accepted' : 'Offer Extended'}
                  </span>
                </button>
              ) : !['rejected', 'withdrawn', 'accepted', 'declined'].includes(application.application_status) ? (
                <button
                  type="button"
                  onClick={() => navigate(`/recruiter/applications/${id}/create-offer`)}
                  className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white text-xs font-bold transition-all flex items-center gap-2 cursor-pointer shadow-xs hover:shadow"
                >
                  <Award className="w-4 h-4" />
                  <span>Create Formal Offer</span>
                </button>
              ) : null}

              {/* Flexible Advance Stage Dropdown */}
              {stages.length > 0 && (
                <div className="relative">
                  <select
                    value={currentStage.id || ''}
                    onChange={(e) => {
                      if (e.target.value) {
                        handleStageMove(parseInt(e.target.value, 10));
                      }
                    }}
                    className="px-3.5 py-2.5 rounded-xl border border-[#c1c7ce] bg-white text-xs font-bold text-[#191c1e] hover:border-[#0058be] outline-none cursor-pointer shadow-xs transition-colors"
                  >
                    <option value="" disabled>
                      Move to Stage...
                    </option>
                    {stages.map((st) => (
                      <option key={st.id} value={st.id}>
                        Stage {st.order}: {st.name} {currentStage.id === st.id ? '(Current)' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Status Actions */}
              <button
                type="button"
                onClick={handleShortlist}
                className="px-3 py-2.5 rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold transition-colors cursor-pointer"
              >
                Shortlist
              </button>

              <button
                type="button"
                onClick={handleHire}
                className="px-3 py-2.5 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-xs font-bold transition-colors cursor-pointer"
              >
                Direct Hire
              </button>

              {application.application_status !== 'rejected' && (
                <button
                  type="button"
                  onClick={() => setRejectionModalOpen(true)}
                  className="px-3 py-2.5 rounded-xl border border-rose-200 bg-rose-50 text-[#ba1a1a] hover:bg-rose-100 text-xs font-bold transition-colors cursor-pointer"
                >
                  Reject
                </button>
              )}
            </div>
          </div>

          {/* Candidate Profile Quick Info Strip (Figma Page 7) */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-6 p-4 rounded-2xl bg-[#f7f9fb] border border-[#e0e3e5] text-xs">
            <div className="w-14 h-14 rounded-2xl bg-[#0058be]/10 text-[#0058be] font-bold text-lg flex items-center justify-center shrink-0 overflow-hidden">
              {candidate.profile_picture_url ? (
                <img
                  src={resolvePhotoUrl(candidate.profile_picture_url)}
                  alt=""
                  className="w-full h-full object-cover"
                />
              ) : (
                candidate.full_name?.charAt(0) || 'C'
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 flex-1">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e] block">
                  Current Role
                </span>
                <span className="font-bold text-[#191c1e]">
                  {candidate.headline || 'Software Engineer'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e] block">
                  Location
                </span>
                <span className="font-bold text-[#191c1e]">
                  {candidate.location || 'Remote'}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e] block">
                  Email
                </span>
                <span className="font-bold text-[#191c1e] truncate block">
                  {candidate.email}
                </span>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e] block">
                  Links
                </span>
                <div className="flex items-center gap-3 pt-0.5">
                  {candidate.portfolio_url && (
                    <a
                      href={candidate.portfolio_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0058be] hover:underline flex items-center gap-1 font-semibold"
                    >
                      <Globe className="w-3.5 h-3.5" />
                      <span>Portfolio</span>
                    </a>
                  )}
                  {candidate.linkedin_url && (
                    <a
                      href={candidate.linkedin_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#0058be] hover:underline flex items-center gap-1 font-semibold"
                    >
                      <LinkedinIcon className="w-3.5 h-3.5" />
                      <span>LinkedIn</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Application Pipeline Stepper (Figma Page 7) */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#71787e]">
                Application Pipeline Stage
              </span>
              {application.application_status === 'declined' || offer?.status === 'declined' ? (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-rose-50 text-[#ba1a1a] border border-rose-200">
                  Current Status: Offer Rejected
                </span>
              ) : (
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-blue-50 text-[#0058be] border border-blue-200">
                  Current Status: {application.application_status?.replace('_', ' ')}
                </span>
              )}
            </div>

            <div
              className={`grid gap-3 ${
                stages.length === 1
                  ? 'grid-cols-1'
                  : stages.length === 2
                  ? 'grid-cols-2'
                  : stages.length === 3
                  ? 'grid-cols-1 sm:grid-cols-3'
                  : stages.length === 4
                  ? 'grid-cols-2 sm:grid-cols-4'
                  : stages.length === 5
                  ? 'grid-cols-2 sm:grid-cols-5'
                  : stages.length === 6
                  ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-6'
                  : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6'
              }`}
            >
              {stages.map((st) => {
                const activeOrder = currentStage.order || 1;
                const isCurrent = currentStage.id === st.id;
                const isCompleted = st.order < activeOrder;
                const _isPending = st.order > activeOrder;

                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => handleStageMove(st.id)}
                    title={`Click to move candidate to ${st.name}`}
                    className={`p-3 rounded-2xl border text-center transition-all cursor-pointer ${
                      isCurrent
                        ? 'border-[#0058be] bg-[#f0f4fd] ring-2 ring-[#0058be]/20 shadow-xs'
                        : isCompleted
                        ? 'border-emerald-200 bg-emerald-50/50 hover:border-emerald-300'
                        : 'border-[#e0e3e5] bg-[#f7f9fb] hover:border-[#c1c7ce] opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-center mx-auto mb-1.5">
                      {isCompleted ? (
                        <div className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        </div>
                      ) : isCurrent ? (
                        <div className="w-6 h-6 rounded-full bg-[#0058be] text-white text-xs font-bold flex items-center justify-center shadow-xs">
                          {st.order}
                        </div>
                      ) : (
                        <div className="w-6 h-6 rounded-full bg-[#c1c7ce] text-white text-xs font-bold flex items-center justify-center">
                          {st.order}
                        </div>
                      )}
                    </div>
                    <p className="text-xs font-bold text-[#191c1e] truncate">{st.name}</p>
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider block mt-0.5 ${
                        isCurrent
                          ? 'text-[#0058be]'
                          : isCompleted
                          ? 'text-emerald-700'
                          : 'text-[#71787e]'
                      }`}
                    >
                      {isCurrent ? 'In Progress' : isCompleted ? 'Completed' : 'Pending'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Offer Rejected Banner */}
        {(application.application_status === 'declined' || offer?.status === 'declined') && (
          <div className="p-5 rounded-2xl bg-rose-50/90 border border-rose-200 text-rose-950 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-[#ba1a1a] border border-rose-200 uppercase tracking-wider">
                  <XCircle className="w-3.5 h-3.5" />
                  Offer Rejected
                </span>
                {offer?.declined_at && (
                  <span className="text-[11px] font-medium text-rose-700">
                    Declined on {new Date(offer.declined_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                )}
              </div>
              <p className="text-xs text-rose-900 font-medium">
                {candidate.full_name || 'The candidate'} declined the formal offer
                {offer?.decline_reason ? ` — Reason: ${offer.decline_reason}` : '.'}
              </p>
              {offer?.candidate_feedback && (
                <p className="text-xs text-rose-800/90 italic">
                  &ldquo;{offer.candidate_feedback}&rdquo;
                </p>
              )}
            </div>
            {offer?.id && (
              <button
                type="button"
                onClick={() => navigate(`/recruiter/applications/${id}/create-offer`)}
                className="px-4 py-2 rounded-xl border border-rose-300 bg-white hover:bg-rose-50 text-[#ba1a1a] text-xs font-bold transition-colors shrink-0 cursor-pointer"
              >
                View Offer Details
              </button>
            )}
          </div>
        )}

        {/* 2 Columns: Candidate Deep Dossier & Screening Intelligence */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Column (2 Cols): Candidate Experience, Education, Feedback (Figma Page 7) */}
          <div className="lg:col-span-2 space-y-6">
            {/* Tabs Header */}
            <div className="flex items-center gap-2 border-b border-[#e0e3e5] pb-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setActiveTab('experience')}
                className={`px-4 py-2 rounded-xl transition-colors cursor-pointer ${
                  activeTab === 'experience'
                    ? 'bg-[#0058be] text-white shadow-xs'
                    : 'text-[#71787e] hover:bg-[#f1f4f6]'
                }`}
              >
                Experience & Summary
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('education')}
                className={`px-4 py-2 rounded-xl transition-colors cursor-pointer ${
                  activeTab === 'education'
                    ? 'bg-[#0058be] text-white shadow-xs'
                    : 'text-[#71787e] hover:bg-[#f1f4f6]'
                }`}
              >
                Education & Skills
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('materials')}
                className={`px-4 py-2 rounded-xl transition-colors cursor-pointer ${
                  activeTab === 'materials'
                    ? 'bg-[#0058be] text-white shadow-xs'
                    : 'text-[#71787e] hover:bg-[#f1f4f6]'
                }`}
              >
                Submitted Materials ({application.materials?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('feedback')}
                className={`px-4 py-2 rounded-xl transition-colors cursor-pointer ${
                  activeTab === 'feedback'
                    ? 'bg-[#0058be] text-white shadow-xs'
                    : 'text-[#71787e] hover:bg-[#f1f4f6]'
                }`}
              >
                Feedback & Scorecards ({appInterviews.reduce((acc, i) => acc + (i.feedbacks?.length || 0), 0)})
              </button>
            </div>

            {/* Tab 1: Experience & Summary */}
            {activeTab === 'experience' && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e0e3e5] shadow-xs space-y-6 animate-in fade-in">
                {candidate.bio && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                      Professional Summary
                    </h3>
                    <p className="text-xs text-[#41474d] leading-relaxed">
                      {candidate.bio}
                    </p>
                  </div>
                )}

                <div className="space-y-4 pt-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Work Experience History
                  </h3>
                  {candidate.experiences?.length > 0 ? (
                    <div className="space-y-4">
                      {candidate.experiences.map((exp) => (
                        <div key={exp.id} className="p-4 rounded-2xl bg-[#f7f9fb] border border-[#e0e3e5] space-y-1.5 text-xs">
                          <div className="flex items-baseline justify-between">
                            <h4 className="font-bold text-sm text-[#191c1e]">{exp.job_title}</h4>
                            <span className="text-[11px] text-[#71787e]">
                              {exp.start_date} – {exp.is_current ? 'Present' : exp.end_date}
                            </span>
                          </div>
                          <p className="font-semibold text-[#0058be]">{exp.company_name}</p>
                          {exp.description && (
                            <p className="text-[#41474d] whitespace-pre-line leading-relaxed pt-1">
                              {exp.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#71787e]">No employment records provided.</p>
                  )}
                </div>
              </div>
            )}

            {/* Tab 2: Education & Skills */}
            {activeTab === 'education' && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e0e3e5] shadow-xs space-y-6 animate-in fade-in">
                {/* Competencies */}
                <div className="space-y-3">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Verified Skills
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {candidate.skills?.map((sk) => (
                      <span
                        key={sk.id}
                        className="px-3 py-1 rounded-xl bg-[#f0f4fd] border border-[#d0e1fd] text-xs font-bold text-[#0058be]"
                      >
                        {sk.name}
                        {sk.proficiency_level && ` (${sk.proficiency_level})`}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Education */}
                <div className="space-y-3 pt-3 border-t border-[#f1f4f6]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Academic History
                  </h3>
                  {candidate.educations?.length > 0 ? (
                    <div className="space-y-3">
                      {candidate.educations.map((edu) => (
                        <div key={edu.id} className="p-4 rounded-2xl bg-[#f7f9fb] border border-[#e0e3e5] text-xs space-y-1">
                          <div className="flex items-baseline justify-between">
                            <h4 className="font-bold text-sm text-[#191c1e]">
                              {edu.degree} {edu.field_of_study && `in ${edu.field_of_study}`}
                            </h4>
                            <span className="text-[11px] text-[#71787e]">
                              {edu.start_date} – {edu.end_date || 'Present'}
                            </span>
                          </div>
                          <p className="text-[#71787e]">{edu.institution}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#71787e]">No education entries found.</p>
                  )}
                </div>
              </div>
            )}

            {/* Tab 3: Materials & Cover Letter */}
            {activeTab === 'materials' && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e0e3e5] shadow-xs space-y-6 animate-in fade-in">
                {/* Attached Resume */}
                <div className="space-y-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Application Resume
                  </h3>
                  <div className="flex items-center justify-between p-4 bg-[#f7f9fb] border border-[#e0e3e5] rounded-2xl text-xs">
                    <div className="flex items-center gap-3">
                      <FileText className="w-5 h-5 text-[#0058be]" />
                      <div>
                        <p className="font-bold text-[#191c1e]">{application.resume?.title}</p>
                        <p className="text-[11px] text-[#71787e]">
                          Uploaded during candidate application
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setResumeModalOpen(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#0058be] text-white font-bold text-xs"
                    >
                      Inspect Resume
                    </button>
                  </div>
                </div>

                {/* Cover Letter */}
                {application.cover_letter && (
                  <div className="space-y-2 pt-2 border-t border-[#f1f4f6]">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                      Cover Letter
                    </h3>
                    <div className="text-xs text-[#41474d] leading-relaxed bg-[#f7f9fb] p-4 rounded-2xl border border-[#e0e3e5]">
                      <MarkdownContent content={application.cover_letter} />
                    </div>
                  </div>
                )}

                {/* Additional Materials */}
                <div className="space-y-2 pt-2 border-t border-[#f1f4f6]">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#71787e]">
                    Supplemental Documents & Work Samples
                  </h3>
                  {application.materials?.length > 0 ? (
                    <div className="space-y-2">
                      {application.materials.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between p-3.5 bg-[#f7f9fb] border border-[#e0e3e5] rounded-xl text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-slate-200 text-[#191c1e] text-[10px] font-bold uppercase">
                              {m.file_type}
                            </span>
                            <span className="font-bold text-[#191c1e]">{m.file_name}</span>
                          </div>
                          <a
                            href={m.file_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs font-bold text-[#0058be] hover:underline flex items-center gap-1"
                          >
                            <span>Open</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-[#71787e]">No extra documents submitted.</p>
                  )}
                </div>
              </div>
            )}

            {/* Tab 4: Feedback & Evaluation Scorecards */}
            {activeTab === 'feedback' && (
              <div className="bg-white rounded-3xl p-6 sm:p-7 border border-[#e0e3e5] shadow-xs space-y-6 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="space-y-0.5">
                    <h3 className="text-base font-bold text-[#191c1e]">Interview Evaluations & Scorecards</h3>
                    <p className="text-xs text-[#71787e]">
                      Panelist rubric ratings, competency assessments, and debrief notes.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/recruiter/applications/${id}/schedule-interview`)}
                    className="px-3.5 py-2 rounded-xl bg-[#0058be] hover:bg-[#004ca5] text-white text-xs font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Schedule Round</span>
                  </button>
                </div>

                {appInterviews.length === 0 ? (
                  <div className="p-8 text-center border border-dashed border-gray-200 rounded-2xl space-y-2">
                    <CalendarCheck2 className="w-8 h-8 text-gray-300 mx-auto" />
                    <p className="text-xs font-bold text-gray-700">No interviews scheduled yet</p>
                    <p className="text-[11px] text-gray-400">
                      Schedule a phone screen, technical loop, or portfolio review for this candidate.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {appInterviews.map((inv) => (
                      <div
                        key={inv.id}
                        className="p-5 rounded-2xl border border-gray-200 bg-gray-50/40 space-y-4"
                      >
                        {/* Interview Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-200 pb-3">
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-sm text-gray-900">{inv.interview_type_display}</span>
                              <span className="text-xs text-gray-400">•</span>
                              <span className="text-xs text-gray-600">
                                {new Date(inv.scheduled_at).toLocaleDateString('en-US', {
                                  month: 'short',
                                  day: 'numeric',
                                  year: 'numeric',
                                })}
                              </span>
                            </div>
                            <p className="text-[11px] text-gray-500">
                              Duration: {inv.duration_minutes}m • Status: <span className="capitalize font-semibold text-gray-700">{inv.display_status}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => navigate(`/recruiter/interviews/${inv.id}/scorecard`)}
                              className="px-3 py-1.5 rounded-lg bg-[#0058be] hover:bg-[#004ca5] text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              {inv.feedback_submitted ? 'View / Edit Scorecard' : 'Fill Scorecard'}
                            </button>
                          </div>
                        </div>

                        {/* Feedbacks List */}
                        {inv.feedbacks && inv.feedbacks.length > 0 ? (
                          <div className="space-y-4">
                            {inv.feedbacks.map((fb) => (
                              <div
                                key={fb.id}
                                className="p-4 rounded-xl bg-white border border-gray-200 shadow-2xs space-y-3"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="text-xs font-bold text-gray-900">
                                        {fb.submitted_by_name}
                                      </span>
                                      {fb.on_behalf_of_name && (
                                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                                          on behalf of {fb.on_behalf_of_name}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[10px] text-gray-400">
                                      Submitted {new Date(fb.submitted_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-3">
                                    <span className="px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-50 text-[#0058be]">
                                      {fb.recommendation.replace('_', ' ')}
                                    </span>
                                    {fb.overall_score && (
                                      <div className="flex items-center gap-1 text-xs font-black text-gray-900">
                                        <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                                        <span>{fb.overall_score} / 5</span>
                                      </div>
                                    )}
                                  </div>
                                </div>

                                {/* Criteria breakdown */}
                                {fb.criteria_ratings && fb.criteria_ratings.length > 0 && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-gray-100">
                                    {fb.criteria_ratings.map((cr) => (
                                      <div
                                        key={cr.id}
                                        className="p-2.5 rounded-lg bg-gray-50 border border-gray-100 flex items-center justify-between text-xs"
                                      >
                                        <span className="font-semibold text-gray-800 truncate pr-2">
                                          {cr.criterion_label}
                                        </span>
                                        <span className="font-bold text-amber-500 shrink-0">
                                          ★ {cr.score}/5
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                {/* Qualitative comments */}
                                {fb.comments && (
                                  <div className="space-y-1 text-xs pt-1">
                                    <span className="font-bold text-gray-700">Strengths:</span>
                                    <p className="text-gray-600 leading-relaxed bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                      {fb.comments}
                                    </p>
                                  </div>
                                )}

                                {fb.growth_areas && (
                                  <div className="space-y-1 text-xs pt-1">
                                    <span className="font-bold text-amber-700">Areas for Growth:</span>
                                    <p className="text-gray-600 leading-relaxed bg-gray-50 p-2.5 rounded-lg border border-gray-100">
                                      {fb.growth_areas}
                                    </p>
                                  </div>
                                )}

                                {fb.internal_notes && (
                                  <div className="p-2.5 rounded-lg bg-amber-50/50 border border-amber-200 text-xs space-y-0.5">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
                                      Internal Hiring Team Note (Confidential)
                                    </span>
                                    <p className="text-amber-900 leading-relaxed">{fb.internal_notes}</p>
                                  </div>
                                )}

                                <div className="pt-2 flex items-center justify-end border-t border-gray-100">
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/recruiter/interviews/${inv.id}/scorecard`)}
                                    className="text-xs font-bold text-[#0058be] hover:underline flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>Open Full Scorecard</span>
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-gray-500 italic">
                            No scorecard submitted yet for this round.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right Column: ATS Resume Insights & Recruiter Notes (Figma Page 7) */}
          <div className="space-y-6">
            {/* Resume Insights Card (Figma Page 7) */}
            <div className="bg-white rounded-3xl p-6 border border-[#e0e3e5] shadow-xs space-y-5">
              <div className="flex items-center justify-between border-b border-[#f1f4f6] pb-3">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#0058be]" />
                  <h3 className="font-bold text-sm text-[#191c1e]">Resume Insights</h3>
                </div>
                <span className="text-[10px] uppercase font-bold text-[#71787e]">
                  Semantic Match
                </span>
              </div>

              {/* Match Score Display */}
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#f0f4fd] border border-[#d0e1fd]">
                <div className="text-3xl font-black text-[#0058be]">
                  {ats.match_percentage !== undefined ? `${ats.match_percentage}%` : '85%'}
                </div>
                <div>
                  <span className="text-xs font-bold text-[#191c1e] block">
                    {ats.match_label || 'Good Match'}
                  </span>
                  <p className="text-[11px] text-[#41474d] leading-tight">
                    {ats.semantic_analysis || 'Based on semantic analysis of job description and required competencies.'}
                  </p>
                </div>
              </div>

              {/* Matched Skills */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#71787e] block">
                  Key Matched Skills ({ats.matched_skills?.length || 0})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {ats.matched_skills?.map((sk, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-bold"
                    >
                      ✓ {sk}
                    </span>
                  ))}
                  {(!ats.matched_skills || ats.matched_skills.length === 0) && (
                    <span className="text-[11px] text-[#71787e]">
                      No explicit required skills matched
                    </span>
                  )}
                </div>
              </div>

              {/* Missing Skills */}
              {ats.missing_skills?.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-[#f1f4f6]">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#ba1a1a] block">
                    Missing Target Skills ({ats.missing_skills.length})
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {ats.missing_skills.map((sk, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 text-[#ba1a1a] border border-rose-200 text-[11px] font-bold"
                      >
                        ✕ {sk}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Recruiter Notes Card (Figma Page 7) */}
            <div className="bg-white rounded-3xl p-6 border border-[#e0e3e5] shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-[#f1f4f6] pb-3">
                <div className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#0058be]" />
                  <h3 className="font-bold text-sm text-[#191c1e]">Recruiter Notes</h3>
                </div>
                <span className="text-xs text-[#71787e]">
                  {application.notes?.length || 0} notes
                </span>
              </div>

              {/* Notes Stream */}
              <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
                {application.notes?.length === 0 ? (
                  <p className="text-xs text-[#71787e] py-4 text-center">
                    No internal notes yet. Add thoughts below for your hiring team.
                  </p>
                ) : (
                  application.notes?.map((n) => (
                    <div
                      key={n.id}
                      className="p-3.5 rounded-2xl bg-[#f7f9fb] border border-[#e0e3e5] text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-[#191c1e]">
                          {n.author_name}
                        </span>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-[#71787e]">
                            {new Date(n.created_at).toLocaleDateString()}
                          </span>
                          {n.is_author && (
                            <button
                              type="button"
                              onClick={() => handleDeleteNote(n.id)}
                              className="text-[#ba1a1a] hover:bg-rose-50 p-0.5 rounded transition-colors"
                              title="Delete note"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                      <p className="text-[#41474d] leading-relaxed whitespace-pre-line">
                        {n.note}
                      </p>
                    </div>
                  ))
                )}
              </div>

              {/* Add Note Input Box (Figma Page 7) */}
              <form onSubmit={handleAddNote} className="pt-2 border-t border-[#f1f4f6] flex gap-2">
                <input
                  type="text"
                  value={newNoteText}
                  onChange={(e) => setNewNoteText(e.target.value)}
                  placeholder="Add a quick note..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#c1c7ce] text-xs focus:border-[#0058be] outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingNote || !newNoteText.trim()}
                  className="p-2 rounded-xl bg-[#0058be] hover:bg-[#004ca5] disabled:opacity-50 text-white transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>

      {/* Resume Viewer Modal (Figma Page 8) */}
      <RecruiterResumeViewerModal
        isOpen={resumeModalOpen}
        onClose={() => setResumeModalOpen(false)}
        application={application}
        onAdvance={() => {
          setResumeModalOpen(false);
          const nextStage = stages.find((s) => s.order > (currentStage.order || 0));
          if (nextStage) {
            handleStageMove(nextStage.id);
          } else {
            handleShortlist();
          }
        }}
        onAddNote={() => setResumeModalOpen(false)}
      />

      {/* Rejection Modal */}
      <RejectionReasonModal
        isOpen={rejectionModalOpen}
        onClose={() => setRejectionModalOpen(false)}
        candidateName={candidate.full_name}
        onConfirm={handleReject}
      />
    </RecruiterLayout>
  );
}
