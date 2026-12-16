import { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AdminRoute from './components/admin/AdminRoute';
import ProtectedRoute from './components/routes/ProtectedRoute';
import GuestRoute from './components/routes/GuestRoute';
import { ToastProvider } from './context/ToastContext';
import { NotificationProvider } from './context/NotificationContext';
import { ChatProvider } from './context/ChatContext';

const LandingPage = lazy(() => import('./pages/LandingPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const VerifyOtpPage = lazy(() => import('./pages/VerifyOtpPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const HelpCenterPage = lazy(() => import('./pages/HelpCenterPage'));

const CandidateProfilePage = lazy(() => import('./pages/candidate/CandidateProfilePage'));
const ResumeManagementPage = lazy(() => import('./pages/candidate/ResumeManagementPage'));
const CandidateApplicationsPage = lazy(() => import('./pages/candidate/CandidateApplicationsPage'));
const CandidateApplicationDetailPage = lazy(() => import('./pages/candidate/CandidateApplicationDetailPage'));
const BrowseCompaniesPage = lazy(() => import('./pages/candidate/BrowseCompaniesPage'));
const PublicCompanyProfilePage = lazy(() => import('./pages/candidate/PublicCompanyProfilePage'));
const BrowseJobsPage = lazy(() => import('./pages/candidate/BrowseJobsPage'));
const JobDetailPage = lazy(() => import('./pages/candidate/JobDetailPage'));
const SavedJobsPage = lazy(() => import('./pages/candidate/SavedJobsPage'));
const CandidateNotificationsPage = lazy(() => import('./pages/candidate/CandidateNotificationsPage'));
const CandidateInterviewCenterPage = lazy(() => import('./pages/candidate/CandidateInterviewCenterPage'));
const CandidateOfferPage = lazy(() => import('./pages/candidate/CandidateOfferPage'));
const CandidateMessagesPage = lazy(() => import('./pages/candidate/CandidateMessagesPage'));

const RecruiterAnalyticsPage = lazy(() => import('./pages/recruiter/RecruiterAnalyticsPage'));
const RecruiterTimelinePage = lazy(() => import('./pages/recruiter/RecruiterTimelinePage'));
const RecruiterCompanyProfilePage = lazy(() => import('./pages/recruiter/RecruiterCompanyProfilePage'));
const EditCompanyProfilePage = lazy(() => import('./pages/recruiter/EditCompanyProfilePage'));
const CompanyVerificationPage = lazy(() => import('./pages/recruiter/CompanyVerificationPage'));
const RecruiterJobPostingsPage = lazy(() => import('./pages/recruiter/RecruiterJobPostingsPage'));
const RecruiterCreateJobPage = lazy(() => import('./pages/recruiter/RecruiterCreateJobPage'));
const RecruiterEditJobPage = lazy(() => import('./pages/recruiter/RecruiterEditJobPage'));
const RecruiterJobOverviewPage = lazy(() => import('./pages/recruiter/RecruiterJobOverviewPage'));
const RecruiterJobPipelinePage = lazy(() => import('./pages/recruiter/RecruiterJobPipelinePage'));
const RecruiterAllApplicantsPage = lazy(() => import('./pages/recruiter/RecruiterAllApplicantsPage'));
const RecruiterApplicationDetailPage = lazy(() => import('./pages/recruiter/RecruiterApplicationDetailPage'));
const RecruiterNotificationsPage = lazy(() => import('./pages/recruiter/RecruiterNotificationsPage'));
const RecruiterInterviewsDashboardPage = lazy(() => import('./pages/recruiter/RecruiterInterviewsDashboardPage'));
const RecruiterScheduleInterviewPage = lazy(() => import('./pages/recruiter/RecruiterScheduleInterviewPage'));
const RecruiterScorecardPage = lazy(() => import('./pages/recruiter/RecruiterScorecardPage'));
const RecruiterCreateOfferPage = lazy(() => import('./pages/recruiter/RecruiterCreateOfferPage'));
const RecruiterMessagesPage = lazy(() => import('./pages/recruiter/RecruiterMessagesPage'));
const RecruiterSubscriptionPage = lazy(() => import('./pages/recruiter/RecruiterSubscriptionPage'));

const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminUserManagementPage = lazy(() => import('./pages/admin/AdminUserManagementPage'));
const AdminUserDetailPage = lazy(() => import('./pages/admin/AdminUserDetailPage'));
const AdminMasterDataPage = lazy(() => import('./pages/admin/AdminMasterDataPage'));
const AdminCompanyVerificationQueuePage = lazy(() => import('./pages/admin/AdminCompanyVerificationQueuePage'));
const AdminCompanyVerificationDetailPage = lazy(() => import('./pages/admin/AdminCompanyVerificationDetailPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage'));
const AdminJobsManagementPage = lazy(() => import('./pages/admin/AdminJobsManagementPage'));
const AdminJobDetailPage = lazy(() => import('./pages/admin/AdminJobDetailPage'));
const AdminNotificationsPage = lazy(() => import('./pages/admin/AdminNotificationsPage'));
const AdminSubscriptionsPage = lazy(() => import('./pages/admin/AdminSubscriptionsPage'));
const AdminCompanySubscriptionDetailPage = lazy(() => import('./pages/admin/AdminCompanySubscriptionDetailPage'));
const AdminPaymentsPage = lazy(() => import('./pages/admin/AdminPaymentsPage'));
const AdminReportsPage = lazy(() => import('./pages/admin/AdminReportsPage'));
const AdminReportDetailPage = lazy(() => import('./pages/admin/AdminReportDetailPage'));
const AdminAuditLogsPage = lazy(() => import('./pages/admin/AdminAuditLogsPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminHelpCenterPage = lazy(() => import('./pages/admin/AdminHelpCenterPage'));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50">
      <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <NotificationProvider>
        <ChatProvider>
          <Suspense fallback={<PageLoader />}>
          <Routes>
        {/* Public Landing & Company Directory & Job Discovery */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/companies" element={<BrowseCompaniesPage />} />
        <Route path="/companies/:id" element={<PublicCompanyProfilePage />} />
        <Route path="/jobs" element={<BrowseJobsPage />} />
        <Route path="/jobs/:id" element={<JobDetailPage />} />

        {/* Guest Routes (Prevent access if already logged in) */}
        <Route element={<GuestRoute />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-otp" element={<VerifyOtpPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />
        </Route>

        {/* Protected Candidate & Recruiter Routes */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/candidate/profile" element={<CandidateProfilePage />} />
          <Route path="/candidate/resumes" element={<ResumeManagementPage />} />
          {/* Candidate Applications */}
          <Route path="/candidate/applications" element={<CandidateApplicationsPage />} />
          <Route path="/candidate/applications/:id" element={<CandidateApplicationDetailPage />} />
          <Route path="/candidate/applications/:id/offer" element={<CandidateOfferPage />} />
          <Route path="/candidate/interviews" element={<CandidateInterviewCenterPage />} />
          <Route path="/candidate/saved-jobs" element={<SavedJobsPage />} />
          <Route path="/candidate/notifications" element={<CandidateNotificationsPage />} />
          <Route path="/candidate/messages" element={<CandidateMessagesPage />} />

          {/* Recruiter Company Management & Verification */}
          <Route path="/recruiter/company/profile" element={<RecruiterCompanyProfilePage />} />
          <Route path="/recruiter/company/edit" element={<EditCompanyProfilePage />} />
          <Route path="/recruiter/company/verify" element={<CompanyVerificationPage />} />

          {/* Recruiter Jobs Lifecycle */}
          <Route path="/recruiter/jobs" element={<RecruiterJobPostingsPage />} />
          <Route path="/recruiter/jobs/new" element={<RecruiterCreateJobPage />} />
          <Route path="/recruiter/jobs/create" element={<Navigate to="/recruiter/jobs/new" replace />} />
          <Route path="/recruiter/jobs/:id/edit" element={<RecruiterEditJobPage />} />
          <Route path="/recruiter/jobs/:id/overview" element={<RecruiterJobOverviewPage />} />
          <Route path="/recruiter/jobs/:id/pipeline" element={<RecruiterJobPipelinePage />} />

          {/* Recruiter Applications & Screening */}
          <Route path="/recruiter/applicants" element={<RecruiterAllApplicantsPage />} />
          <Route path="/recruiter/applications/:id" element={<RecruiterApplicationDetailPage />} />
          <Route path="/recruiter/applications/:id/create-offer" element={<RecruiterCreateOfferPage />} />
          <Route path="/recruiter/applications/:id/schedule-interview" element={<RecruiterScheduleInterviewPage />} />
          <Route path="/recruiter/offers/:offerId" element={<RecruiterCreateOfferPage />} />
          <Route path="/recruiter/interviews" element={<RecruiterInterviewsDashboardPage />} />
          <Route path="/recruiter/interviews/:id/scorecard" element={<RecruiterScorecardPage />} />
          <Route path="/recruiter/notifications" element={<RecruiterNotificationsPage />} />
          <Route path="/recruiter/messages" element={<RecruiterMessagesPage />} />
          <Route path="/recruiter/subscription" element={<RecruiterSubscriptionPage />} />
          <Route path="/recruiter/analytics" element={<RecruiterAnalyticsPage />} />
          <Route path="/recruiter/timeline" element={<RecruiterTimelinePage />} />
          <Route path="/candidate/help" element={<HelpCenterPage audience="candidate" />} />
          <Route path="/recruiter/help" element={<HelpCenterPage audience="recruiter" />} />

          {/* Fallbacks for routes under development to keep users in their portal dashboard */}
          <Route path="/recruiter/*" element={<Navigate to="/dashboard" replace />} />
          <Route path="/candidate/*" element={<Navigate to="/dashboard" replace />} />
          <Route path="/help" element={<Navigate to="/candidate/help" replace />} />
        </Route>

        {/* Super Admin Portal Routes */}
        <Route element={<AdminRoute />}>
          <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
          <Route path="/admin/users" element={<AdminUserManagementPage />} />
          <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
          <Route path="/admin/master-data" element={<AdminMasterDataPage />} />
          <Route path="/admin/companies" element={<AdminCompanyVerificationQueuePage />} />
          <Route path="/admin/companies/:id" element={<AdminCompanyVerificationDetailPage />} />
          <Route path="/admin/companies/:id/subscription" element={<AdminCompanySubscriptionDetailPage />} />
          <Route path="/admin/jobs" element={<AdminJobsManagementPage />} />
          <Route path="/admin/jobs/:id" element={<AdminJobDetailPage />} />
          <Route path="/admin/subscriptions" element={<AdminSubscriptionsPage />} />
          <Route path="/admin/payments" element={<AdminPaymentsPage />} />
          <Route path="/admin/reports" element={<AdminReportsPage />} />
          <Route path="/admin/reports/:id" element={<AdminReportDetailPage />} />
          <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
          <Route path="/admin/audit-log" element={<AdminAuditLogsPage />} />
          <Route path="/admin/notifications" element={<AdminNotificationsPage />} />
          <Route path="/admin/settings" element={<AdminSettingsPage />} />
          <Route path="/admin/help" element={<AdminHelpCenterPage />} />
          <Route path="/admin/*" element={<Navigate to="/admin/dashboard" replace />} />
        </Route>

        {/* Catch-all redirect to home */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
          </Suspense>
        </ChatProvider>
      </NotificationProvider>
    </ToastProvider>
  );
}
