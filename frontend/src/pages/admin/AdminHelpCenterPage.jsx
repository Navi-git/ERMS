import React, { useState, useEffect, useCallback } from 'react';
import {
  HelpCircle,
  Plus,
  Search,
  Sparkles,
  CheckCircle2,
  XCircle,
  Edit3,
  Trash2,
  Loader2,
  X,
  ThumbsUp,
} from 'lucide-react';
import AdminLayout from '../../components/admin/AdminLayout';
import { moderationApi } from '../../api/moderationApi';
import { useToast } from '../../context/ToastContext';

const FAQ_CATEGORIES = [
  'Applications & Tracking',
  'Interviews & Scheduling',
  'Resume & ATS',
  'Offers & Contracts',
  'Billing & Subscription',
  'Account & Privacy',
  'Job Postings',
];

export default function AdminHelpCenterPage() {
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('questions');
  const [faqs, setFaqs] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [metrics, setMetrics] = useState({
    published_faqs: 0,
    pending_inquiries: 0,
    converted_total: 0,
    helpful_rate: 100,
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [audienceFilter, setAudienceFilter] = useState('all');

  // Modal state (shared for New FAQ, Edit FAQ, Convert Question to FAQ)
  const [modalOpen, setModalOpen] = useState(false);
  const [convertingQuestion, setConvertingQuestion] = useState(null);
  const [editingFaq, setEditingFaq] = useState(null);
  const [saving, setSaving] = useState(false);
  const [faqForm, setFaqForm] = useState({
    question: '',
    answer: '',
    category: FAQ_CATEGORIES[0],
    sort_order: 0,
    audience: 'both',
    is_published: true,
  });

  const fetchData = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    try {
      const [faqRes, qRes] = await Promise.all([
        moderationApi.getAdminFaqs({
          audience: audienceFilter,
          search: search || undefined,
        }),
        moderationApi.getAdminHelpQuestions({
          audience: audienceFilter,
          search: search || undefined,
        }),
      ]);
      setFaqs(faqRes.data.results || []);
      if (faqRes.data.metrics) setMetrics(faqRes.data.metrics);
      setQuestions(qRes.data || []);
    } catch (err) {
      if (!silent) {
        showToast(err.response?.data?.message || 'Failed to load Help Center data.', 'error');
      }
    } finally {
      if (!silent) {
        setLoading(false);
      }
    }
  }, [audienceFilter, search, showToast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handleNewQuestion = () => {
      fetchData({ silent: true });
    };
    window.addEventListener('erms:help_question.created', handleNewQuestion);
    return () => window.removeEventListener('erms:help_question.created', handleNewQuestion);
  }, [fetchData]);

  const openNewFaqModal = () => {
    setConvertingQuestion(null);
    setEditingFaq(null);
    setFaqForm({
      question: '',
      answer: '',
      category: FAQ_CATEGORIES[0],
      sort_order: 0,
      audience: 'both',
      is_published: true,
    });
    setModalOpen(true);
  };

  const openEditFaqModal = (faq) => {
    setConvertingQuestion(null);
    setEditingFaq(faq);
    setFaqForm({
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      sort_order: faq.sort_order ?? 0,
      audience: faq.audience,
      is_published: faq.is_published,
    });
    setModalOpen(true);
  };

  const openConvertModal = (inquiry) => {
    setEditingFaq(null);
    setConvertingQuestion(inquiry);
    setFaqForm({
      question: inquiry.question_text,
      answer: '',
      category: FAQ_CATEGORIES[0],
      sort_order: 0,
      audience: inquiry.audience || 'candidate',
      is_published: true,
    });
    setModalOpen(true);
  };

  const handleSaveModal = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (convertingQuestion) {
        await moderationApi.convertHelpQuestion(convertingQuestion.id, faqForm);
        showToast('Inquiry converted to Help Center FAQ.', 'success');
      } else if (editingFaq) {
        await moderationApi.updateAdminFaq(editingFaq.id, faqForm);
        showToast('FAQ updated.', 'success');
      } else {
        await moderationApi.createAdminFaq(faqForm);
        showToast('FAQ created.', 'success');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to save FAQ.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (faq) => {
    try {
      await moderationApi.updateAdminFaq(faq.id, { is_published: !faq.is_published });
      showToast(faq.is_published ? 'FAQ moved to draft.' : 'FAQ published.', 'success');
      fetchData();
    } catch {
      showToast('Failed to update publish status.', 'error');
    }
  };

  const handleDeleteFaq = async (faqId) => {
    try {
      await moderationApi.deleteAdminFaq(faqId);
      showToast('FAQ deleted.', 'success');
      fetchData();
    } catch {
      showToast('Failed to delete FAQ.', 'error');
    }
  };

  const handleDismissQuestion = async (qId) => {
    try {
      await moderationApi.dismissHelpQuestion(qId);
      showToast('Inquiry closed.', 'success');
      fetchData();
    } catch {
      showToast('Failed to close inquiry.', 'error');
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#191c1e]">Help Center Management</h1>
            <p className="text-sm text-[#717680] mt-1">
              Curate platform FAQs and convert recurring user inquiries into self-service documentation.
            </p>
          </div>
          <button
            onClick={openNewFaqModal}
            className="px-4 py-2 text-sm font-semibold bg-[#0058be] text-white hover:bg-[#004699] rounded-lg inline-flex items-center gap-2 self-start"
          >
            <Plus className="w-4 h-4" />
            New FAQ
          </button>
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
              Published FAQs
            </span>
            <p className="text-3xl font-bold text-[#191c1e] mt-2">{metrics.published_faqs}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
              Pending Inquiries
            </span>
            <p className="text-3xl font-bold text-[#191c1e] mt-2">{metrics.pending_inquiries}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
              Converted Inquiries
            </span>
            <p className="text-3xl font-bold text-[#191c1e] mt-2">{metrics.converted_total}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#717680]">
              Helpful Rating
            </span>
            <p className="text-3xl font-bold text-[#191c1e] mt-2">{metrics.helpful_rate}%</p>
          </div>
        </div>

        {/* Tabs + Search */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 pt-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setActiveTab('questions')}
                className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'questions'
                    ? 'border-[#0058be] text-[#0058be]'
                    : 'border-transparent text-[#717680] hover:text-[#191c1e]'
                }`}
              >
                Submitted Questions ({questions.length})
              </button>
              <button
                onClick={() => setActiveTab('faqs')}
                className={`px-3 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === 'faqs'
                    ? 'border-[#0058be] text-[#0058be]'
                    : 'border-transparent text-[#717680] hover:text-[#191c1e]'
                }`}
              >
                Published & Draft FAQs ({faqs.length})
              </button>
            </div>

            <div className="flex items-center gap-2 pb-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#717680] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter by keyword..."
                  className="pl-8 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
              </div>
              <select
                value={audienceFilter}
                onChange={(e) => setAudienceFilter(e.target.value)}
                className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 bg-white"
              >
                <option value="all">All Audiences</option>
                <option value="candidate">Candidates</option>
                <option value="recruiter">Recruiters</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="py-16 flex items-center justify-center text-[#717680]">
              <Loader2 className="w-6 h-6 animate-spin mr-2" />
              Loading...
            </div>
          ) : activeTab === 'questions' ? (
            questions.length === 0 ? (
              <div className="py-16 text-center text-sm text-[#717680]">
                No submitted inquiries found.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50/70 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-[#717680]">
                      <th className="py-3 px-4">Question</th>
                      <th className="py-3 px-4">Submitted By</th>
                      <th className="py-3 px-4">Date</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {questions.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/60">
                        <td className="py-3.5 px-4 max-w-md">
                          <p className="font-medium text-[#191c1e]">{q.question_text}</p>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="text-xs font-medium text-[#191c1e]">
                            {q.submitted_by?.name || 'User'}
                          </p>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 capitalize">
                            {q.audience}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#717680] whitespace-nowrap">
                          {new Date(q.created_at).toLocaleDateString()}
                        </td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`text-xs font-medium px-2.5 py-0.5 rounded-full capitalize ${
                              q.status === 'open'
                                ? 'bg-amber-50 text-amber-700'
                                : q.status === 'answered'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {q.status === 'answered' ? 'Converted' : q.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap space-x-2">
                          {q.status === 'open' ? (
                            <>
                              <button
                                onClick={() => openConvertModal(q)}
                                className="px-2.5 py-1 text-xs font-medium text-[#0058be] bg-blue-50 hover:bg-blue-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                Convert to FAQ
                              </button>
                              <button
                                onClick={() => handleDismissQuestion(q.id)}
                                className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Close
                              </button>
                            </>
                          ) : q.status === 'answered' ? (
                            (() => {
                              const linked = faqs.find((f) => f.id === q.linked_faq_id);
                              return (
                                <button
                                  onClick={() => (linked ? openEditFaqModal(linked) : setActiveTab('faqs'))}
                                  className="px-2.5 py-1 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                                  title={q.linked_faq_question || 'View linked FAQ'}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  {linked ? 'Edit Linked FAQ' : 'View FAQs'}
                                </button>
                              );
                            })()
                          ) : (
                            <button
                              onClick={() => openConvertModal(q)}
                              className="px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              Convert to FAQ
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : faqs.length === 0 ? (
            <div className="py-16 text-center text-sm text-[#717680]">
              <HelpCircle className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              No FAQs created yet. Click &ldquo;New FAQ&rdquo; to publish one.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {faqs.map((faq) => (
                <div key={faq.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/60">
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#0058be]">
                        {faq.category}
                      </span>
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-slate-100 text-slate-700 capitalize">
                        {faq.audience === 'both' ? 'Both Portals' : faq.audience}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded ${
                          faq.is_published
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-700'
                        }`}
                      >
                        {faq.is_published ? 'Published' : 'Draft'}
                      </span>
                      <span className="text-[11px] text-[#717680] inline-flex items-center gap-1">
                        <ThumbsUp className="w-3 h-3" />
                        {faq.helpful_yes_count} / {faq.helpful_yes_count + faq.helpful_no_count}
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-[#191c1e]">{faq.question}</p>
                    <p className="text-xs text-[#717680] line-clamp-2">{faq.answer}</p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleTogglePublish(faq)}
                      className="px-2.5 py-1.5 text-xs font-medium border border-slate-200 rounded-lg hover:bg-slate-100"
                    >
                      {faq.is_published ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      onClick={() => openEditFaqModal(faq)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
                      title="Edit FAQ"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDeleteFaq(faq.id)}
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-lg"
                      title="Delete FAQ"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit / Convert to FAQ Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs">
          <form
            onSubmit={handleSaveModal}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-bold text-[#191c1e]">
                  {convertingQuestion
                    ? 'Convert Inquiry to Knowledge Base FAQ'
                    : editingFaq
                    ? 'Edit FAQ'
                    : 'Create New FAQ'}
                </h3>
                {convertingQuestion && (
                  <p className="text-xs text-[#717680] mt-0.5">
                    Originally submitted by {convertingQuestion.submitted_by?.name}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#717680] hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1">
                Canonical FAQ Question *
              </label>
              <input
                type="text"
                required
                value={faqForm.question}
                onChange={(e) => setFaqForm({ ...faqForm, question: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1">
                Verified Knowledge Base Answer *
              </label>
              <textarea
                rows={4}
                required
                value={faqForm.answer}
                onChange={(e) => setFaqForm({ ...faqForm, answer: e.target.value })}
                placeholder="Write a clear, concise answer..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#191c1e] mb-1">
                  Knowledge Category
                </label>
                <select
                  value={faqForm.category}
                  onChange={(e) => setFaqForm({ ...faqForm, category: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  {FAQ_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#191c1e] mb-1">
                  Index Sorting Order
                </label>
                <input
                  type="number"
                  value={faqForm.sort_order}
                  onChange={(e) => setFaqForm({ ...faqForm, sort_order: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#191c1e] mb-1.5">
                Target Help Desk Audience
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { key: 'candidate', label: 'Candidate Portal' },
                  { key: 'recruiter', label: 'Recruiter Portal' },
                  { key: 'both', label: 'Both Portals' },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFaqForm({ ...faqForm, audience: opt.key })}
                    className={`py-2 px-3 text-xs font-medium rounded-lg border transition-colors ${
                      faqForm.audience === opt.key
                        ? 'border-[#0058be] bg-blue-50 text-[#0058be]'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <div>
                <p className="text-xs font-semibold text-[#191c1e]">Publish Immediately</p>
                <p className="text-[11px] text-[#717680]">
                  Make this FAQ visible to users right away.
                </p>
              </div>
              <input
                type="checkbox"
                checked={faqForm.is_published}
                onChange={(e) => setFaqForm({ ...faqForm, is_published: e.target.checked })}
                className="w-4 h-4 accent-[#0058be]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-semibold bg-[#0058be] text-white hover:bg-[#004699] rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                {convertingQuestion ? 'Convert & Publish FAQ' : editingFaq ? 'Save Changes' : 'Publish FAQ'}
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
