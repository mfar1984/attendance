import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider, createBrowserRouter } from 'react-router';

import { AdminShell } from './components/layout/AdminShell';
import { AppShell } from './components/layout/AppShell';
import { AccountPage, AdministratorsPage, MailPage } from './pages/AdminAccountPages';
import { AdministratorInvitationPage } from './pages/AdministratorInvitationPage';
import { LogPage, NewTenantPage, TenantsPage } from './pages/AdminPages';
import { TenantPage } from './pages/AdminTenantPage';
import { InvitationPage } from './pages/InvitationPage';
import './index.css';
import { AuthProvider } from './lib/auth';
import { TranslationProvider } from './lib/translation';
import { AdvancesPage } from './pages/AdvancesPage';
import { AllowancesPage } from './pages/AllowancesPage';
import { AttendanceRecordsPage } from './pages/AttendanceRecordsPage';
import { BiometricsPage } from './pages/BiometricsPage';
import { BonusesPage } from './pages/BonusesPage';
import { CommissionsPage } from './pages/CommissionsPage';
import { BulkImportPage } from './pages/BulkImportPage';
import { ClaimSettingsPage } from './pages/ClaimSettingsPage';
import { ClaimsPage } from './pages/ClaimsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeviceEditorPage } from './pages/DeviceEditorPage';
import { DevicesPage } from './pages/DevicesPage';
import { ExceptionsPage } from './pages/ExceptionsPage';
import { JustificationsPage } from './pages/JustificationsPage';
import { ExpenseSettingsPage } from './pages/ExpenseSettingsPage';
import { ExpensesPage } from './pages/ExpensesPage';
import { ApplicantsPage } from './pages/ApplicantsPage';
import { JobPostingsPage, RecruitmentArchivePage } from './pages/JobPostingsPage';
import { RecruitmentSettingsPage } from './pages/RecruitmentSettingsPage';
import { HolidaysPage } from './pages/HolidaysPage';
import { IdentityMappingPage } from './pages/IdentityMappingPage';
import { IntegrationsPage } from './pages/IntegrationsPage';
import { KpiAssignmentsPage } from './pages/KpiAssignmentsPage';
import { KpiPeriodsPage } from './pages/KpiPeriodsPage';
import { KpiResultsPage } from './pages/KpiResultsPage';
import { KpiReviewsPage } from './pages/KpiReviewsPage';
import { KpiSettingsPage } from './pages/KpiSettingsPage';
import { KpiTemplatesPage } from './pages/KpiTemplatesPage';
import { LeaveRequestsPage } from './pages/LeaveRequestsPage';
import { LeaveSettingsPage } from './pages/LeaveSettingsPage';
import { LiveMonitorPage } from './pages/LiveMonitorPage';
import { LoansPage } from './pages/LoansPage';
import { OvertimePage } from './pages/OvertimePage';
import { OvertimeSettingsPage } from './pages/OvertimeSettingsPage';
import { LoginPage } from './pages/LoginPage';
import { LogsPage } from './pages/LogsPage';
import { MonthlyReportPage } from './pages/MonthlyReportPage';
import { OrgPage } from './pages/OrgPage';
import { PayrollExportPage } from './pages/PayrollExportPage';
import { PayrollPeriodsPage } from './pages/PayrollPeriodsPage';
import { PayrollSettingsPage } from './pages/PayrollSettingsPage';
import { StatutoryFilesPage, StatutoryTaxPage } from './pages/StatutoryPages';
import { MyTaxPage } from './pages/self/MyTaxPage';
import { ProfilePage } from './pages/ProfilePage';
import { MyAppraisalPage } from './pages/self/MyAppraisalPage';
import { MyAttendancePage } from './pages/self/MyAttendancePage';
import { MyHomePage } from './pages/self/MyHomePage';
import { MyPayslipsPage } from './pages/self/MyPayslipsPage';
import { MyRequestsPage } from './pages/self/MyRequestsPage';
import { RawScanLogPage } from './pages/RawScanLogPage';
import { ReportBuilderPage } from './pages/ReportBuilderPage';
import { RoleEditorPage } from './pages/RoleEditorPage';
import { StaffDetailPage } from './pages/StaffDetailPage';
import { RosterPage } from './pages/RosterPage';
import { SettingsPage } from './pages/SettingsPage';
import { ShiftsPage } from './pages/ShiftsPage';
import { StaffDirectoryPage } from './pages/StaffDirectoryPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { OfferLettersPage } from './pages/OfferLettersPage';
import { OfferTemplatesPage } from './pages/OfferTemplatesPage';
import { OfferResponsePage } from './pages/OfferResponsePage';
import { ChecklistsPage } from './pages/ChecklistsPage';
import { ComplaintSettingsPage } from './pages/ComplaintSettingsPage';
import { ComplaintsPage } from './pages/ComplaintsPage';
import { RoomBookingsPage, RoomsPage } from './pages/RoomPages';
// AGENT 2: shifts and leave.
import { LeaveCalendarPage, LeaveDelegationPage, ShiftRulesPage, StaffBulkPage } from './pages/ShiftLeavePages';
import { CertificatesPage, TrainingCoursesPage, TrainingReportPage, TrainingSessionsPage } from './pages/TrainingPages';
import { MyComplaintsPage } from './pages/self/MyComplaintsPage';
import { MyAnnouncementsPage } from './pages/self/MyAnnouncementsPage';
import { MyRecordsPage } from './pages/self/MyRecordsPage';
import { StaffAnnouncementsPage } from './pages/staff-records/announcements';
import { StaffAssetsPage } from './pages/staff-records/assets';
import { StaffDocumentsPage } from './pages/staff-records/documents';
import { StaffExpiryPage } from './pages/staff-records/expiry';
import { StaffInsurancePage } from './pages/staff-records/insurance';
import { MyRoomsPage } from './pages/self/MyRoomsPage';
import { MyTrainingPage } from './pages/self/MyTrainingPage';
import { ChecklistTemplatesPage } from './pages/ChecklistTemplatesPage';
import { OrgChartPage } from './pages/OrgChartPage';
import { UsersPage } from './pages/UsersPage';

const router = createBrowserRouter([
  {
    path: '/login',
    element: <LoginPage />,
    errorElement: <NotFoundPage broken />,
  },
  // The candidate's answer link: no session and no shell, the token in the address is the credential.
  {
    path: '/jemputan/pentadbir/:token',
    element: <AdministratorInvitationPage />,
    errorElement: <NotFoundPage broken />,
  },
  {
    path: '/jemputan/:token',
    element: <InvitationPage />,
    errorElement: <NotFoundPage broken />,
  },
  {
    path: '/pusat',
    element: <AdminShell />,
    errorElement: <NotFoundPage broken />,
    children: [
      { index: true, element: <TenantsPage /> },
      { path: 'baharu', element: <NewTenantPage /> },
      { path: 'tenant/:id', element: <TenantPage /> },
      { path: 'administrator', element: <AdministratorsPage /> },
      { path: 'log', element: <LogPage /> },
      { path: 'emel', element: <MailPage /> },
      { path: 'akaun', element: <AccountPage /> },
    ],
  },
  {
    path: '/tawaran/:token',
    element: <OfferResponsePage />,
    errorElement: <NotFoundPage broken />,
  },
  {
    path: '/',
    element: <AppShell />,
    errorElement: <NotFoundPage broken />,
    children: [
      { index: true, element: <DashboardPage /> },
      // Reached from the header avatar menu, not the sidebar: it belongs to whoever is logged in
      // rather than to a section of the application, and everyone has one.
      { path: 'profil', element: <ProfilePage /> },
      /*
        The person's own pages. On the staff menu they are the whole application; an
        administrator reaches them from the avatar menu. Each reads only `/api/saya/*`, which
        works on the signed-in account's own staff record and needs no screen permission.
      */
      { path: 'saya', element: <MyHomePage /> },
      { path: 'saya/kehadiran', element: <MyAttendancePage /> },
      { path: 'saya/permohonan', element: <MyRequestsPage /> },
      { path: 'saya/slip-gaji', element: <MyPayslipsPage /> },
      { path: 'saya/slip-gaji/cukai', element: <MyTaxPage /> },
      { path: 'saya/slip-gaji/:id', element: <MyPayslipsPage /> },
      { path: 'saya/latihan', element: <MyTrainingPage /> },
      { path: 'saya/bilik', element: <MyRoomsPage /> },
      { path: 'saya/aduan', element: <MyComplaintsPage /> },
      { path: 'saya/rekod', element: <MyRecordsPage /> },
      { path: 'saya/pengumuman', element: <MyAnnouncementsPage /> },
      { path: 'saya/penilaian', element: <MyAppraisalPage /> },
      { path: 'saya/penilaian/:id', element: <MyAppraisalPage /> },
      { path: 'kehadiran/monitor', element: <LiveMonitorPage /> },
      { path: 'kehadiran/rekod', element: <AttendanceRecordsPage /> },
      { path: 'kehadiran/log-scan', element: <RawScanLogPage /> },
      { path: 'kehadiran/justifikasi', element: <JustificationsPage /> },
      { path: 'kehadiran/pengecualian', element: <ExceptionsPage /> },
      { path: 'staf', element: <StaffDirectoryPage /> },
      { path: 'staf/terminal', element: <StaffDirectoryPage /> },
      { path: 'staf/biometrik', element: <BiometricsPage /> },
      { path: 'staf/pemetaan', element: <IdentityMappingPage /> },
      { path: 'staf/import', element: <BulkImportPage /> },
      { path: 'staf/carta', element: <OrgChartPage /> },
      { path: 'staf/mula-berhenti', element: <ChecklistsPage /> },
      {
        path: 'staf/mula-berhenti/templat',
        element: <ChecklistTemplatesPage />,
      },
      { path: 'staf/aduan', element: <ComplaintsPage /> },
      { path: 'staf/aduan/tetapan', element: <ComplaintSettingsPage /> },
      { path: 'staf/rekod', element: <StaffDocumentsPage /> },
      { path: 'staf/rekod/tarikh-tamat', element: <StaffExpiryPage /> },
      { path: 'staf/rekod/insurans', element: <StaffInsurancePage /> },
      { path: 'staf/rekod/aset', element: <StaffAssetsPage /> },
      { path: 'staf/rekod/pengumuman', element: <StaffAnnouncementsPage /> },
      { path: 'hr/latihan', element: <TrainingSessionsPage /> },
      { path: 'hr/latihan/sijil', element: <CertificatesPage /> },
      { path: 'hr/latihan/kursus', element: <TrainingCoursesPage /> },
      { path: 'hr/latihan/laporan', element: <TrainingReportPage /> },
      { path: 'jadual/bilik', element: <RoomBookingsPage /> },
      { path: 'jadual/bilik/senarai', element: <RoomsPage /> },
      { path: 'staf/jabatan', element: <OrgPage /> },
      { path: 'staf/pukal', element: <StaffBulkPage /> },
      // After the named staff routes, so the intent is readable at a glance. React Router
      // ranks a static segment above a dynamic one regardless of order, but relying on that
      // silently means the next person has to know it to be sure `/staf/import` still works.
      { path: 'staf/:id', element: <StaffDetailPage /> },
      { path: 'jadual/shift', element: <ShiftsPage /> },
      { path: 'jadual/shift/peraturan', element: <ShiftRulesPage /> },
      { path: 'jadual/kalendar', element: <RosterPage /> },
      { path: 'jadual/cuti-umum', element: <HolidaysPage /> },
      { path: 'jadual/permohonan', element: <LeaveRequestsPage /> },
      { path: 'jadual/permohonan/kalendar', element: <LeaveCalendarPage /> },
      { path: 'jadual/permohonan/ganti', element: <LeaveDelegationPage /> },
      /*
        Settings keeps its own route beside each module's list, and the shell draws the two as
        tabs of one sidebar entry. Leave's settings follow leave's own path, which kept
        `/jadual/permohonan` from when it lived under Jadual so saved links still work.
      */
      { path: 'jadual/permohonan/tetapan', element: <LeaveSettingsPage /> },
      { path: 'hr/permohonan/lebih-masa', element: <OvertimePage /> },
      {
        path: 'hr/permohonan/lebih-masa/tetapan',
        element: <OvertimeSettingsPage />,
      },
      { path: 'hr/permohonan/tuntutan', element: <ClaimsPage /> },
      {
        path: 'hr/permohonan/tuntutan/tetapan',
        element: <ClaimSettingsPage />,
      },
      { path: 'hr/permohonan/perbelanjaan', element: <ExpensesPage /> },
      {
        path: 'hr/permohonan/perbelanjaan/tetapan',
        element: <ExpenseSettingsPage />,
      },
      { path: 'hr/pengambilan/iklan', element: <JobPostingsPage /> },
      { path: 'hr/pengambilan/pemohon', element: <ApplicantsPage /> },
      { path: 'hr/pengambilan/surat-tawaran', element: <OfferLettersPage /> },
      {
        path: 'hr/pengambilan/surat-tawaran/templat',
        element: <OfferTemplatesPage />,
      },
      { path: 'hr/pengambilan/arkib', element: <RecruitmentArchivePage /> },
      { path: 'hr/pengambilan/tetapan', element: <RecruitmentSettingsPage /> },
      { path: 'hr/kpi/templat', element: <KpiTemplatesPage /> },
      { path: 'hr/kpi/tempoh', element: <KpiPeriodsPage /> },
      { path: 'hr/kpi/penugasan', element: <KpiAssignmentsPage /> },
      { path: 'hr/kpi/semakan', element: <KpiReviewsPage /> },
      // Read-only, and a separate screen from the reviews list: a grade carries a bonus,
      // so who may read the outcome is not who may reopen the assessment behind it.
      { path: 'hr/kpi/keputusan', element: <KpiResultsPage /> },
      { path: 'hr/kpi/tetapan', element: <KpiSettingsPage /> },
      // Periods and payslips are one tabbed screen: a period is the batch, a payslip is one
      // person's share of it, and two sidebar entries would ask somebody to know which holds
      // the number they came for.
      { path: 'hr/payroll/tempoh', element: <PayrollPeriodsPage /> },
      { path: 'hr/payroll/elaun', element: <AllowancesPage /> },
      { path: 'hr/payroll/bonus', element: <BonusesPage /> },
      { path: 'hr/payroll/komisen', element: <CommissionsPage /> },
      { path: 'hr/payroll/pinjaman', element: <LoansPage /> },
      { path: 'hr/payroll/pendahuluan', element: <AdvancesPage /> },
      { path: 'hr/payroll/tetapan', element: <PayrollSettingsPage /> },
      { path: 'hr/payroll/berkanun', element: <StatutoryTaxPage /> },
      { path: 'hr/payroll/fail', element: <StatutoryFilesPage /> },
      { path: 'laporan/bulanan', element: <MonthlyReportPage /> },
      { path: 'laporan/payroll', element: <PayrollExportPage /> },
      { path: 'laporan/penjana', element: <ReportBuilderPage /> },
      { path: 'tetapan/umum', element: <SettingsPage /> },
      { path: 'tetapan/peranti', element: <DevicesPage /> },
      // Its own page for the same reason the permission matrix has one: seven tabs of
      // terminal settings need the viewport, and a dialog would hide the group whose
      // control is being changed.
      { path: 'tetapan/peranti/:id', element: <DeviceEditorPage /> },
      { path: 'tetapan/integrasi', element: <IntegrationsPage /> },
      { path: 'tetapan/peranan', element: <UsersPage tab="roles" /> },
      // The matrix gets its own page: forty screens by nine actions needs the full
      // viewport width, and a dialog would hide the section a row belongs to.
      { path: 'tetapan/peranan/baharu', element: <RoleEditorPage /> },
      { path: 'tetapan/peranan/:id', element: <RoleEditorPage /> },
      { path: 'tetapan/pengguna', element: <UsersPage /> },
      { path: 'tetapan/log', element: <LogsPage /> },
      // Last: anything no route above claims. Inside the shell so the menu is still there.
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);

const container = document.getElementById('root');
if (!container) throw new Error('Root element #root is missing from index.html');

createRoot(container).render(
  <StrictMode>
    <AuthProvider>
      {/*
        Inside the auth provider, and it has to be: the dictionary needs a session to be read
        at all, and the language it is read in comes from that session — each account chooses
        its own, so the provider cannot know which words to fetch until the session lands.
      */}
      <TranslationProvider>
        <RouterProvider router={router} />
      </TranslationProvider>
    </AuthProvider>
  </StrictMode>,
);
