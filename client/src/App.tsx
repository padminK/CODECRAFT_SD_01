import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { UnauthorizedPage } from './pages/UnauthorizedPage';
import { PublicVerifyPage } from './pages/PublicVerifyPage';

// Training Centre Portal
import { AppLayout } from './components/layout/AppLayout';
import { DashboardPage } from './pages/DashboardPage';
import { CreateBatchPage } from './pages/CreateBatchPage';
import { UploadCandidatesPage } from './pages/UploadCandidatesPage';
import { BatchManagementPage } from './pages/BatchManagementPage';
import { BatchDetailsPage } from './pages/BatchDetailsPage';
import { ProfilePage } from './pages/ProfilePage';

// District Officer Portal
import { DistrictOfficerLayout } from './components/layout/DistrictOfficerLayout';
import { DistrictOfficerDashboard } from './pages/DistrictOfficerDashboard';
import { DistrictBatchesPage } from './pages/DistrictBatchesPage';
import { DistrictBatchDetailsPage } from './pages/DistrictBatchDetailsPage';
import { DistrictCentresPage } from './pages/DistrictCentresPage';
import { DistrictProfilePage } from './pages/DistrictProfilePage';

// State Admin Portal
import { StateAdminLayout } from './components/layout/StateAdminLayout';
import { StateAdminDashboard } from './pages/StateAdminDashboard';
import { AdminBatchesPage } from './pages/AdminBatchesPage';
import { AdminCertificatesPage } from './pages/AdminCertificatesPage';
import { AdminTrainingCentresPage } from './pages/AdminTrainingCentresPage';
import { AdminDistrictOfficersPage } from './pages/AdminDistrictOfficersPage';
import { AdminQualityOfficersPage } from './pages/AdminQualityOfficersPage';
import { AdminCourseRulesPage } from './pages/AdminCourseRulesPage';
import { AdminAuditLogsPage } from './pages/AdminAuditLogsPage';

// Quality Officer
import { QualityOfficerDashboard } from './pages/QualityOfficerDashboard';

// Root redirect handler based on active session
const RootRedirect: React.FC = () => {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return null;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  switch (user.role) {
    case 'TRAINING_CENTRE':
    case 'TRAINING_CENTRE_ADMIN':
      return <Navigate to="/tc/dashboard" replace />;
    case 'DISTRICT_OFFICER':
      return <Navigate to="/do/dashboard" replace />;
    case 'QUALITY_OFFICER':
      return <Navigate to="/qo/dashboard" replace />;
    case 'STATE_ADMIN':
      return <Navigate to="/admin/dashboard" replace />;
    default:
      return <Navigate to="/login" replace />;
  }
};

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public & Authentication Routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/verify" element={<PublicVerifyPage />} />
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Training Centre Portal Routes (Role Protected) */}
          <Route
            path="/tc"
            element={
              <ProtectedRoute allowedRoles={['TRAINING_CENTRE', 'TRAINING_CENTRE_ADMIN', 'STATE_ADMIN']}>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/tc/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            <Route path="batches/create" element={<CreateBatchPage />} />
            <Route path="batches/upload" element={<UploadCandidatesPage />} />
            <Route path="batches" element={<BatchManagementPage />} />
            <Route
              path="batches/pending"
              element={
                <BatchManagementPage
                  defaultStatusFilter="UNDER_QUALITY_REVIEW"
                  pageTitle="Pending Approvals"
                  pageSubtitle="Batches currently undergoing Quality Officer inspection and District sign-off."
                />
              }
            />
            <Route
              path="batches/returned"
              element={
                <BatchManagementPage
                  defaultStatusFilter="QUALITY_REJECTED"
                  pageTitle="Returned Batches"
                  pageSubtitle="Batches returned with officer remarks that require data correction or review."
                />
              }
            />
            <Route
              path="batches/approved"
              element={
                <BatchManagementPage
                  defaultStatusFilter="APPROVED_FOR_ISSUANCE"
                  pageTitle="Approved Batches"
                  pageSubtitle="Batches verified and approved for cryptographic certificate generation."
                />
              }
            />
            <Route path="batches/:id" element={<BatchDetailsPage />} />
            <Route path="profile" element={<ProfilePage />} />
          </Route>

          {/* District Officer Portal (Role Protected) */}
          <Route
            path="/do"
            element={
              <ProtectedRoute allowedRoles={['DISTRICT_OFFICER', 'STATE_ADMIN']}>
                <DistrictOfficerLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/do/dashboard" replace />} />
            <Route path="dashboard" element={<DistrictOfficerDashboard />} />
            <Route path="batches" element={<DistrictBatchesPage />} />
            <Route
              path="batches/pending"
              element={
                <DistrictBatchesPage
                  defaultStatusFilter="SUBMITTED_TO_DISTRICT"
                  pageTitle="Batches Pending District Review"
                  pageSubtitle="Batches submitted by Training Centres requiring physical audit verification and official endorsement."
                />
              }
            />
            <Route
              path="batches/forwarded"
              element={
                <DistrictBatchesPage
                  defaultStatusFilter="UNDER_QUALITY_REVIEW"
                  pageTitle="Batches Forwarded to Quality Officer"
                  pageSubtitle="Batches endorsed by District Officer currently undergoing State Quality inspection."
                />
              }
            />
            <Route
              path="batches/approved"
              element={
                <DistrictBatchesPage
                  defaultStatusFilter="APPROVED_FOR_ISSUANCE"
                  pageTitle="Approved Batches"
                  pageSubtitle="Batches verified and approved for cryptographic certificate issuance."
                />
              }
            />
            <Route
              path="batches/returned"
              element={
                <DistrictBatchesPage
                  defaultStatusFilter="DISTRICT_REJECTED"
                  pageTitle="Returned Batches"
                  pageSubtitle="Batches returned to Training Centres for discrepancy correction."
                />
              }
            />
            <Route path="batches/:id" element={<DistrictBatchDetailsPage />} />
            <Route path="centres" element={<DistrictCentresPage />} />
            <Route path="profile" element={<DistrictProfilePage />} />
          </Route>

          {/* Quality Officer Portal */}
          <Route
            path="/qo/dashboard"
            element={
              <ProtectedRoute allowedRoles={['QUALITY_OFFICER', 'STATE_ADMIN']}>
                <QualityOfficerDashboard />
              </ProtectedRoute>
            }
          />

          {/* State Admin Portal (full sub-layout) */}
          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={['STATE_ADMIN']}>
                <StateAdminLayout />
              </ProtectedRoute>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard" element={<StateAdminDashboard />} />
            <Route path="batches" element={<AdminBatchesPage />} />
            <Route path="certificates" element={<AdminCertificatesPage />} />
            <Route path="training-centres" element={<AdminTrainingCentresPage />} />
            <Route path="district-officers" element={<AdminDistrictOfficersPage />} />
            <Route path="quality-officers" element={<AdminQualityOfficersPage />} />
            <Route path="course-rules" element={<AdminCourseRulesPage />} />
            <Route path="audit-logs" element={<AdminAuditLogsPage />} />
          </Route>

          {/* Root and Fallback Navigation */}
          <Route path="/" element={<RootRedirect />} />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
