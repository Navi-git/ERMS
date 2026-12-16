import axiosClient from './axiosClient';

export const billingApi = {
  // Public
  getPlans: (currency = 'INR') => axiosClient.get('/billing/plans/', { params: { currency } }),
  getAddOns: (currency = 'INR') => axiosClient.get('/billing/addons/', { params: { currency } }),

  // Recruiter Subscription & Billing
  getSubscription: (currency = 'INR') =>
    axiosClient.get('/recruiter/billing/subscription/', { params: { currency } }),
  getCheckoutPreview: (params) =>
    axiosClient.get('/recruiter/billing/subscription/checkout-preview/', { params }),
  checkout: (data) => axiosClient.post('/recruiter/billing/subscription/checkout/', data),
  changePlan: (data) => axiosClient.post('/recruiter/billing/subscription/change/', data),
  cancelSubscription: (immediate = false) =>
    axiosClient.post('/recruiter/billing/subscription/cancel/', { immediate }),
  resumeSubscription: () => axiosClient.post('/recruiter/billing/subscription/resume/'),

  confirmMockPayment: (paymentId, data = {}) =>
    axiosClient.post(`/recruiter/billing/payments/${paymentId}/confirm/`, data),
  getPayments: () => axiosClient.get('/recruiter/billing/payments/'),
  getPaymentDetail: (paymentId) => axiosClient.get(`/recruiter/billing/payments/${paymentId}/`),

  getInvoices: () => axiosClient.get('/recruiter/billing/invoices/'),
  downloadInvoicePdf: (invoiceId) =>
    axiosClient.get(`/recruiter/billing/invoices/${invoiceId}/pdf/`, { responseType: 'blob' }),

  getBillingSettings: () => axiosClient.get('/recruiter/billing/billing-settings/'),
  updateBillingSettings: (data) => axiosClient.patch('/recruiter/billing/billing-settings/', data),

  getPaymentMethods: () => axiosClient.get('/recruiter/billing/payment-methods/'),
  addPaymentMethod: (data) => axiosClient.post('/recruiter/billing/payment-methods/', data),
  setDefaultPaymentMethod: (pmId) => axiosClient.patch(`/recruiter/billing/payment-methods/${pmId}/`),
  removePaymentMethod: (pmId) => axiosClient.delete(`/recruiter/billing/payment-methods/${pmId}/`),

  addSubscriptionAddOn: (addonId, quantity = 1) =>
    axiosClient.post('/recruiter/billing/subscription/addons/', { addon_id: addonId, quantity }),
  removeSubscriptionAddOn: (subAddonId) =>
    axiosClient.delete(`/recruiter/billing/subscription/addons/${subAddonId}/`),

  // Super Admin
  adminGetPlans: (currency = 'INR') =>
    axiosClient.get('/admin/billing/plans/', { params: { currency } }),
  adminCreatePlan: (data) => axiosClient.post('/admin/billing/plans/', data),
  adminUpdatePlan: (planId, data) => axiosClient.patch(`/admin/billing/plans/${planId}/`, data),

  adminGetSubscriptions: (params) => axiosClient.get('/admin/billing/subscriptions/', { params }),
  adminGetCompanySubscription: (companyId) =>
    axiosClient.get(`/admin/billing/subscriptions/companies/${companyId}/`),
  adminUpdateCompanySubscription: (companyId, action) =>
    axiosClient.patch(`/admin/billing/subscriptions/companies/${companyId}/`, { action }),

  adminGetPayments: (params) => axiosClient.get('/admin/billing/payments/', { params }),
  adminRefundPayment: (paymentId, reason, cancelSubscription = false) =>
    axiosClient.post(`/admin/billing/payments/${paymentId}/refund/`, {
      reason,
      cancel_subscription: cancelSubscription,
    }),
  adminGetInvoices: () => axiosClient.get('/admin/billing/invoices/'),
  adminDownloadInvoicePdf: (invoiceId) =>
    axiosClient.get(`/admin/billing/invoices/${invoiceId}/pdf/`, { responseType: 'blob' }),
  adminGetRevenueSummary: () => axiosClient.get('/admin/billing/revenue/summary/'),
};
