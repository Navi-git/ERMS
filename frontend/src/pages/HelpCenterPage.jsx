import React, { useState, useEffect, useCallback } from 'react';
import {
  Search,
  ChevronDown,
  ChevronUp,
  ThumbsUp,
  ThumbsDown,
  Send,
  Loader2,
  BookOpen,
  MessageCircleQuestion,
  CheckCircle2,
  Clock,
} from 'lucide-react';
import CandidateLayout from '../layouts/CandidateLayout';
import RecruiterLayout from '../layouts/RecruiterLayout';
import { moderationApi } from '../api/moderationApi';
import { useToast } from '../context/ToastContext';

export default function HelpCenterPage({ audience = 'candidate' }) {
  const { showToast } = useToast();
  const Layout = audience === 'recruiter' ? RecruiterLayout : CandidateLayout;

  const [faqs, setFaqs] = useState([]);
  const [categories, setCategories] = useState([]);
  const [myQuestions, setMyQuestions] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('');
  const [search, setSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState(null);
  const [votedIds, setVotedIds] = useState({});
  const [loading, setLoading] = useState(true);

  const [questionText, setQuestionText] = useState('');
  const [submittingQuestion, setSubmittingQuestion] = useState(false);

  const fetchHelp = useCallback(async () => {
    setLoading(true);
    try {
      const [faqRes, myQRes] = await Promise.all([
        moderationApi.getPublicFaqs({
          audience,
          category: selectedCategory || undefined,
          search: search || undefined,
        }),
        moderationApi.getMyHelpQuestions(),
      ]);
      const list = faqRes.data.results || [];
      setFaqs(list);
      setCategories(faqRes.data.categories || []);
      setMyQuestions(myQRes.data || []);
      if (list.length > 0 && openFaqId === null) {
        setOpenFaqId(list[0].id);
      }
    } catch {
      showToast('Failed to load Help Center.', 'error');
    } finally {
      setLoading(false);
    }
  }, [audience, selectedCategory, search, showToast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    fetchHelp();
  }, [fetchHelp]);

  const handleVote = async (faqId, vote) => {
    if (votedIds[faqId]) return;
    try {
      const res = await moderationApi.voteFaq(faqId, vote);
      setVotedIds((prev) => ({ ...prev, [faqId]: vote }));
      setFaqs((prev) => prev.map((f) => (f.id === faqId ? res.data : f)));
    } catch {
      showToast('Could not record your feedback.', 'error');
    }
  };

  const handleSubmitQuestion = async (e) => {
    e.preventDefault();
    if (!questionText.trim()) return;
    setSubmittingQuestion(true);
    try {
      await moderationApi.submitHelpQuestion({
        audience,
        question_text: questionText.trim(),
      });
      setQuestionText('');
      showToast('Your question has been submitted for our team to review.', 'success');
      fetchHelp();
    } catch (err) {
      showToast(err.response?.data?.message || 'Failed to submit question.', 'error');
    } finally {
      setSubmittingQuestion(false);
    }
  };

  return (
    <Layout>
      <div className="max-w-5xl mx-auto space-y-8 pb-12">
        {/* Hero Banner */}
        <div className="rounded-2xl bg-gradient-to-br from-[#0a192f] via-[#0d2444] to-[#0058be] text-white p-8 sm:p-10 shadow-lg">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-widest text-blue-200 bg-white/10 px-3 py-1 rounded-full">
            {audience === 'recruiter' ? 'Recruiter Support & Knowledge Base' : 'Candidate Support & FAQs'}
          </span>
          <h1 className="text-2xl sm:text-3xl font-bold mt-3">
            {audience === 'recruiter' ? 'How can we help you today?' : 'How can we help you succeed?'}
          </h1>
          <p className="text-sm text-blue-100 mt-1.5 max-w-2xl">
            {audience === 'recruiter'
              ? 'Explore documentation, recruiter guides, interview management FAQs, and billing answers.'
              : 'Search our self-service guides, application pipelines, and interview preparation resources.'}
          </p>

          <div className="mt-6 relative max-w-xl">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ask a question or search topics..."
              className="w-full pl-10 pr-4 py-3 text-sm bg-white text-[#191c1e] rounded-xl shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
            />
          </div>
        </div>

        {/* Explore Help Categories */}
        {categories.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#191c1e] uppercase tracking-wider">
                Browse by Category
              </h2>
              {selectedCategory && (
                <button
                  onClick={() => setSelectedCategory('')}
                  className="text-xs font-medium text-[#0058be] hover:underline"
                >
                  Clear filter
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {categories.map((cat) => {
                const active = selectedCategory === cat.category;
                return (
                  <button
                    key={cat.category}
                    onClick={() =>
                      setSelectedCategory(active ? '' : cat.category)
                    }
                    className={`text-left p-4 rounded-xl border transition-all ${
                      active
                        ? 'border-[#0058be] bg-blue-50/70 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <BookOpen className={`w-4 h-4 ${active ? 'text-[#0058be]' : 'text-slate-500'}`} />
                      <span className="text-[11px] font-medium text-[#717680]">
                        {cat.count} {cat.count === 1 ? 'article' : 'articles'}
                      </span>
                    </div>
                    <p className="font-semibold text-sm text-[#191c1e] mt-2">{cat.category}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* FAQ Accordion */}
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-[#191c1e]">
            Frequently Asked {audience === 'recruiter' ? 'Recruiter' : 'Candidate'} Questions
          </h2>

          {loading ? (
            <div className="py-12 flex items-center justify-center text-[#717680]">
              <Loader2 className="w-5 h-5 animate-spin mr-2" />
              Loading FAQs...
            </div>
          ) : faqs.length === 0 ? (
            <div className="bg-white rounded-xl border border-slate-200 p-8 text-center text-sm text-[#717680]">
              No matching FAQs found. Submit your question below and our team will review it.
            </div>
          ) : (
            <div className="space-y-2.5">
              {faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                const userVote = votedIds[faq.id];
                return (
                  <div
                    key={faq.id}
                    className="bg-white rounded-xl border border-slate-200 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                      className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left hover:bg-slate-50/60"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-[#0058be] shrink-0">
                          {faq.category}
                        </span>
                        <span className="font-semibold text-sm text-[#191c1e] truncate">
                          {faq.question}
                        </span>
                      </div>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-[#717680] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[#717680] shrink-0" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="px-5 pb-4 pt-1 border-t border-slate-100 space-y-3">
                        <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                          {faq.answer}
                        </p>
                        <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-[#717680]">
                          <span>Was this article helpful?</span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={Boolean(userVote)}
                              onClick={() => handleVote(faq.id, 'yes')}
                              className={`px-2.5 py-1 rounded-md border inline-flex items-center gap-1 transition-colors ${
                                userVote === 'yes'
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
                                  : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              Yes ({faq.helpful_yes_count})
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(userVote)}
                              onClick={() => handleVote(faq.id, 'no')}
                              className={`px-2.5 py-1 rounded-md border inline-flex items-center gap-1 transition-colors ${
                                userVote === 'no'
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 font-semibold'
                                  : 'border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              No ({faq.helpful_no_count})
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* One-Way Inquiry Form */}
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <MessageCircleQuestion className="w-5 h-5 text-[#0058be]" />
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded">
              One-Way Inquiry
            </span>
          </div>
          <div>
            <h3 className="text-base font-bold text-[#191c1e]">Didn&apos;t find what you&apos;re looking for?</h3>
            <p className="text-xs text-[#717680] mt-0.5">
              Submit a question for our documentation team. Super Admins review inquiries to expand our public FAQs.
            </p>
          </div>
          <form onSubmit={handleSubmitQuestion} className="space-y-3">
            <textarea
              rows={3}
              required
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder="Ask your question..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0058be]/20"
            />
            <button
              type="submit"
              disabled={submittingQuestion || !questionText.trim()}
              className="px-4 py-2 text-sm font-semibold bg-[#0058be] text-white hover:bg-[#004699] rounded-lg inline-flex items-center gap-2 disabled:opacity-50"
            >
              {submittingQuestion ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              Submit Question
            </button>
          </form>

          {myQuestions.length > 0 && (
            <div className="pt-4 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-[#717680] uppercase tracking-wider">
                Your Submitted Questions
              </p>
              <div className="space-y-2">
                {myQuestions.map((q) => (
                  <div key={q.id} className="p-3 rounded-lg bg-slate-50 flex items-center justify-between gap-3 text-xs">
                    <span className="text-[#191c1e] font-medium">{q.question_text}</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-slate-200 text-[#717680] capitalize shrink-0">
                      {q.status === 'answered' ? (
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <Clock className="w-3 h-3 text-amber-600" />
                      )}
                      {q.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
