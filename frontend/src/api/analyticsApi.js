import axiosClient from './axiosClient';

export const analyticsApi = {
  getCandidateDashboard: () => axiosClient.get('/analytics/candidate/dashboard/'),
  getCompanyDashboard: () => axiosClient.get('/analytics/company/dashboard/'),
  getCompanyTimeline: (date) =>
    axiosClient.get('/analytics/company/timeline/', { params: date ? { date } : {} }),
  getCompanyAnalytics: (params = {}) =>
    axiosClient.get('/analytics/company/analytics/', { params }),
  getAdminDashboard: () => axiosClient.get('/analytics/admin/dashboard/'),
  getAdminAnalytics: (params = {}) =>
    axiosClient.get('/analytics/admin/analytics/', { params }),
};

export default analyticsApi;
