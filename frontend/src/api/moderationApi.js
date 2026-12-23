import axiosClient from './axiosClient';

export const moderationApi = {
  // Reports (Public / Authenticated)
  submitReport: (data) => {
    if (data instanceof FormData) {
      return axiosClient.post('/reports/', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return axiosClient.post('/reports/', data);
  },

  // Super Admin Reports & Moderation
  getAdminReports: (params) => axiosClient.get('/admin/reports/', { params }),
  getAdminReportDetail: (id) => axiosClient.get(`/admin/reports/${id}/`),
  assignReport: (id, data = {}) => axiosClient.post(`/admin/reports/${id}/assign/`, data),
  addReportActivity: (id, data) => {
    if (data instanceof FormData) {
      return axiosClient.post(`/admin/reports/${id}/activities/`, data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return axiosClient.post(`/admin/reports/${id}/activities/`, data);
  },
  resolveReport: (id, data) => axiosClient.post(`/admin/reports/${id}/resolve/`, data),

  // Entity Notes
  getEntityNotes: (entityType, entityId) =>
    axiosClient.get('/admin/entity-notes/', {
      params: { entity_type: entityType, entity_id: entityId },
    }),
  addEntityNote: (entityType, entityId, noteText) =>
    axiosClient.post('/admin/entity-notes/', {
      entity_type: entityType,
      entity_id: entityId,
      note_text: noteText,
    }),

  // Audit Logs
  getAuditLogs: (params) => axiosClient.get('/admin/audit-logs/', { params }),
  getAuditLogDetail: (id) => axiosClient.get(`/admin/audit-logs/${id}/`),
  exportAuditLogsCsv: (params) =>
    axiosClient.get('/admin/audit-logs/export/', { params, responseType: 'blob' }),

  // System Settings
  getPublicSettings: () => axiosClient.get('/settings/public/'),
  getAdminGeneralSettings: () => axiosClient.get('/admin/settings/general/'),
  updateAdminGeneralSettings: (data) => {
    if (data instanceof FormData) {
      return axiosClient.patch('/admin/settings/general/', data, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
    }
    return axiosClient.patch('/admin/settings/general/', data);
  },

  // Help Center (Public & Authenticated)
  getPublicFaqs: (params) => axiosClient.get('/help/faqs/', { params }),
  voteFaq: (id, vote) => axiosClient.post(`/help/faqs/${id}/vote/`, { vote }),
  submitHelpQuestion: (data) => axiosClient.post('/help/questions/', data),
  getMyHelpQuestions: () => axiosClient.get('/help/questions/mine/'),

  // Help Center (Super Admin CMS)
  getAdminFaqs: (params) => axiosClient.get('/admin/help/faqs/', { params }),
  createAdminFaq: (data) => axiosClient.post('/admin/help/faqs/', data),
  updateAdminFaq: (id, data) => axiosClient.patch(`/admin/help/faqs/${id}/`, data),
  deleteAdminFaq: (id) => axiosClient.delete(`/admin/help/faqs/${id}/`),
  getAdminHelpQuestions: (params) => axiosClient.get('/admin/help/questions/', { params }),
  convertHelpQuestion: (id, data) => axiosClient.post(`/admin/help/questions/${id}/convert/`, data),
  dismissHelpQuestion: (id) => axiosClient.post(`/admin/help/questions/${id}/dismiss/`),
};
