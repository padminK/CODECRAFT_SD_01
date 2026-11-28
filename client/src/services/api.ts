import axios, { AxiosError } from 'axios';
import {
  Batch,
  Course,
  District,
  DashboardData,
  TrainingCentreProfile,
} from '../types';

export const api = axios.create({
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor: Inject JWT token from localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('skillpass_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response Interceptor: Centralized Error Handling & Session Expiration
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ error?: string; message?: string }>) => {
    if (error.response?.status === 401) {
      // If unauthorized on a protected endpoint, clean state
      if (!window.location.pathname.startsWith('/login') && !window.location.pathname.startsWith('/verify')) {
        localStorage.removeItem('skillpass_token');
      }
    }
    const errorMsg =
      error.response?.data?.error ||
      error.response?.data?.message ||
      error.message ||
      'An unexpected network error occurred';
    return Promise.reject(new Error(errorMsg));
  }
);

// Training Centre API
export const tcApi = {
  getProfile: async (): Promise<TrainingCentreProfile> => {
    const res = await api.get<TrainingCentreProfile>('/api/tc/me');
    return res.data;
  },

  getDashboard: async (params?: { branchId?: string; courseId?: string; status?: string }): Promise<DashboardData> => {
    const res = await api.get<DashboardData>('/api/tc/dashboard', { params });
    return res.data;
  },

  getBranches: async (): Promise<any[]> => {
    const res = await api.get('/api/tc/branches');
    return res.data;
  },

  createBranch: async (data: {
    name: string;
    code: string;
    address?: string;
    city?: string;
    contactEmail?: string;
    contactPhone?: string;
  }): Promise<any> => {
    const res = await api.post('/api/tc/branches', data);
    return res.data;
  },

  getAggregationStatus: async (batchId: string): Promise<any> => {
    const res = await api.get(`/api/tc/batches/${batchId}/aggregation-status`);
    return res.data;
  },

  getCourses: async (): Promise<Course[]> => {
    const res = await api.get<Course[]>('/api/tc/courses');
    return res.data;
  },

  getDistricts: async (): Promise<District[]> => {
    const res = await api.get<District[]>('/api/tc/districts');
    return res.data;
  },

  getBatches: async (params?: {
    status?: string;
    search?: string;
    page?: number;
    limit?: number;
    branchId?: string;
    courseId?: string;
  }): Promise<{ data: Batch[]; pagination: { total: number; page: number; limit: number; totalPages: number } }> => {
    const res = await api.get('/api/tc/batches', { params });
    return res.data;
  },

  getBatchDetails: async (id: string): Promise<Batch> => {
    const res = await api.get<Batch>(`/api/tc/batches/${id}`);
    return res.data;
  },

  createBatch: async (data: {
    name: string;
    batchNumber?: string;
    courseId: string;
    branchId?: string;
    startDate: string;
    endDate: string;
    description?: string;
  }): Promise<Batch> => {
    const res = await api.post<Batch>('/api/tc/batches', data);
    return res.data;
  },

  updateBatch: async (
    id: string,
    data: { name?: string; startDate?: string; endDate?: string; description?: string }
  ): Promise<Batch> => {
    const res = await api.put<Batch>(`/api/tc/batches/${id}`, data);
    return res.data;
  },

  uploadCandidates: async (
    batchId: string,
    candidates: any[],
    fileName?: string
  ): Promise<{
    totalSubmitted: number;
    validRecordsCount: number;
    invalidRecordsCount: number;
    validationErrors: Array<{ rowNumber: number; candidateName: string; errors: string[] }>;
    passedCount: number;
    ineligibleCount: number;
  }> => {
    const res = await api.post(`/api/tc/batches/${batchId}/candidates`, {
      candidates,
      fileName,
    });
    return res.data;
  },

  uploadSpreadsheetFile: async (
    batchId: string,
    file: File
  ): Promise<{
    message: string;
    batchId: string;
    totalUploadedRows: number;
    validCandidates: number;
    invalidCandidates: number;
    eligibleCandidates: number;
    ineligibleCandidates: number;
    validationErrors: Array<{ rowNumber: number; columnName: string; errorMessage: string; errorCode: string }>;
  }> => {
    const formData = new FormData();
    formData.append('file', file);
    const res = await api.post(`/api/tc/batches/${batchId}/upload`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
    return res.data;
  },

  submitBatch: async (id: string, remarks?: string): Promise<{ success: boolean; batch: Batch }> => {
    const res = await api.post(`/api/tc/batches/${id}/submit`, { remarks });
    return res.data;
  },

  revalidateBatch: async (batchId: string) => {
    const res = await api.post(`/api/tc/batches/${batchId}/validate`);
    return res.data;
  },

  getValidationHistory: async (batchId: string) => {
    const res = await api.get(`/api/tc/batches/${batchId}/validation-history`);
    return res.data;
  },

  updateCandidate: async (batchId: string, candidateId: string, data: any) => {
    const res = await api.put(`/api/tc/batches/${batchId}/candidates/${candidateId}`, data);
    return res.data;
  },

  downloadValidationReport: async (batchId: string, batchNumber: string) => {
    const res = await api.get(`/api/tc/batches/${batchId}/export-validation`, {
      responseType: 'blob',
    });
    const url = window.URL.createObjectURL(new Blob([res.data]));
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Validation_Report_${batchNumber}.xlsx`);
    document.body.appendChild(link);
    link.click();
    link.parentNode?.removeChild(link);
  },
};

// District Officer API
export const doApi = {
  getDashboard: async () => {
    const res = await api.get('/api/do/dashboard');
    return res.data;
  },
  getBatches: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/api/do/batches', { params });
    return res.data;
  },
  getBatchDetails: async (id: string) => {
    const res = await api.get(`/api/do/batches/${id}`);
    return res.data;
  },
  approveBatch: async (id: string, remarks?: string) => {
    const res = await api.post(`/api/do/batches/${id}/approve`, { remarks });
    return res.data;
  },
  returnBatch: async (id: string, remarks: string) => {
    const res = await api.post(`/api/do/batches/${id}/return`, { remarks });
    return res.data;
  },
  rejectBatch: async (id: string, remarks: string) => {
    const res = await api.post(`/api/do/batches/${id}/reject`, { remarks });
    return res.data;
  },
  getTrainingCentres: async () => {
    const res = await api.get('/api/do/training-centres');
    return res.data;
  },
};

// Quality Officer API
export const qoApi = {
  getDashboard: async () => {
    const res = await api.get('/api/qo/dashboard');
    return res.data;
  },
  getBatches: async (params?: { status?: string; search?: string; page?: number; limit?: number }) => {
    const res = await api.get('/api/qo/batches', { params });
    return res.data;
  },
  getBatchDetails: async (id: string) => {
    const res = await api.get(`/api/qo/batches/${id}`);
    return res.data;
  },
  approveBatch: async (id: string, remarks?: string) => {
    const res = await api.post(`/api/qo/batches/${id}/approve`, { remarks });
    return res.data;
  },
  returnBatch: async (id: string, remarks: string) => {
    const res = await api.post(`/api/qo/batches/${id}/return`, { remarks });
    return res.data;
  },
  rejectBatch: async (id: string, remarks: string) => {
    const res = await api.post(`/api/qo/batches/${id}/reject`, { remarks });
    return res.data;
  },
};

// State Admin API
export const adminApi = {
  getDashboard: async () => {
    const res = await api.get('/api/admin/dashboard');
    return res.data;
  },
  getBatches: async (params?: any) => {
    const res = await api.get('/api/admin/batches', { params });
    return res.data;
  },
  getBatchDetails: async (id: string) => {
    const res = await api.get(`/api/admin/batches/${id}`);
    return res.data;
  },
  getCertificates: async (params?: any) => {
    const res = await api.get('/api/admin/certificates', { params });
    return res.data;
  },
  getCertificateDetails: async (id: string) => {
    const res = await api.get(`/api/admin/certificates/${id}`);
    return res.data;
  },
  revokeCertificate: async (id: string, reason: string) => {
    const res = await api.post(`/api/admin/certificates/${id}/revoke`, { reason });
    return res.data;
  },
  getTrainingCentres: async (params?: any) => {
    const res = await api.get('/api/admin/training-centres', { params });
    return res.data;
  },
  getTrainingCentreDetails: async (id: string) => {
    const res = await api.get(`/api/admin/training-centres/${id}`);
    return res.data;
  },
  createTrainingCentre: async (data: any) => {
    const res = await api.post('/api/admin/training-centres', data);
    return res.data;
  },
  updateTrainingCentre: async (id: string, data: any) => {
    const res = await api.patch(`/api/admin/training-centres/${id}`, data);
    return res.data;
  },
  toggleTrainingCentreStatus: async (id: string, isActive: boolean) => {
    const res = await api.patch(`/api/admin/training-centres/${id}/status`, { isActive });
    return res.data;
  },
  createTcUser: async (data: any) => {
    const res = await api.post('/api/admin/tc-users', data);
    return res.data;
  },
  getDistrictOfficers: async () => {
    const res = await api.get('/api/admin/district-officers');
    return res.data;
  },
  createDistrictOfficer: async (data: any) => {
    const res = await api.post('/api/admin/district-officers', data);
    return res.data;
  },
  updateDoDistrict: async (id: string, districtId: string) => {
    const res = await api.patch(`/api/admin/district-officers/${id}/district`, { districtId });
    return res.data;
  },
  toggleDoStatus: async (id: string, status: string) => {
    const res = await api.patch(`/api/admin/district-officers/${id}/status`, { status });
    return res.data;
  },
  getQualityOfficers: async () => {
    const res = await api.get('/api/admin/quality-officers');
    return res.data;
  },
  createQualityOfficer: async (data: any) => {
    const res = await api.post('/api/admin/quality-officers', data);
    return res.data;
  },
  toggleQoStatus: async (id: string, status: string) => {
    const res = await api.patch(`/api/admin/quality-officers/${id}/status`, { status });
    return res.data;
  },
  getCourses: async () => {
    const res = await api.get('/api/admin/courses');
    return res.data;
  },
  createCourse: async (data: any) => {
    const res = await api.post('/api/admin/courses', data);
    return res.data;
  },
  createCourseRuleVersion: async (courseId: string, data: any) => {
    const res = await api.post(`/api/admin/courses/${courseId}/rules`, data);
    return res.data;
  },
  toggleCourseRuleStatus: async (ruleId: string, isActive: boolean) => {
    const res = await api.patch(`/api/admin/course-rules/${ruleId}/status`, { isActive });
    return res.data;
  },
  getDistricts: async () => {
    const res = await api.get('/api/admin/districts');
    return res.data;
  },
  getUsers: async () => {
    const res = await api.get('/api/admin/users');
    return res.data;
  },
  getAuditLogs: async (params?: any) => {
    const res = await api.get('/api/admin/audit-logs', { params });
    return res.data;
  },
};

// Notifications API
export const notificationsApi = {
  getMyNotifications: async (params?: { page?: number; limit?: number; unreadOnly?: boolean }) => {
    const res = await api.get('/api/notifications', { params });
    return res.data;
  },
  markAsRead: async (id: string) => {
    const res = await api.patch(`/api/notifications/${id}/read`);
    return res.data;
  },
  markAllAsRead: async () => {
    const res = await api.patch('/api/notifications/read-all');
    return res.data;
  },
  // State Admin only
  adminGetAll: async (params?: { page?: number; limit?: number; status?: string; notificationType?: string; search?: string }) => {
    const res = await api.get('/api/notifications/admin/all', { params });
    return res.data;
  },
  adminRetry: async (id: string) => {
    const res = await api.post(`/api/notifications/admin/${id}/retry`);
    return res.data;
  },
};

// Public Verification API
export const publicApi = {
  verifyCertificate: async (tokenOrCertNo: string) => {
    const res = await api.get(`/api/public/verify/${encodeURIComponent(tokenOrCertNo)}`);
    return res.data;
  },
};

export default api;
