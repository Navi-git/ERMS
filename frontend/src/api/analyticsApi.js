import axiosClient from './axiosClient';

export const analyticsApi = {
  getCandidateDashboard: () => axiosClient.get('/analytics/candidate/dashboard/'),
  getCompanyDashboard: () => axiosClient.get('/analytics/company/dashboard/'),
  getCompanyTimeline: (date, feedPage = 1, feedPageSize = 6) =>
    axiosClient.get('/analytics/company/timeline/', {
      params: {
        ...(date ? { date } : {}),
        feed_page: feedPage,
        feed_page_size: feedPageSize,
      },
    }),
  getCompanyAnalytics: (params = {}) =>
    axiosClient.get('/analytics/company/analytics/', { params }),
  getAdminDashboard: () => axiosClient.get('/analytics/admin/dashboard/'),
  getAdminAnalytics: (params = {}) =>
    axiosClient.get('/analytics/admin/analytics/', { params }),
};

export default analyticsApi;
