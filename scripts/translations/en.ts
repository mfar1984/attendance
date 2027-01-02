import type { LabelKey } from '@attendance/shared';

/**
 * English, layered over the Malay source.
 *
 * Typed as `Partial<Record<LabelKey, string>>`, so a key that no longer exists in the registry is a
 * compile error rather than a line that silently does nothing. Partial because coverage is built up
 * group by group and an incomplete file has to compile.
 *
 * ## Rules followed here
 *
 * **Placeholders are copied exactly.** `{count}`, `{total}`, `{label}` are substituted by
 * `format()` at render time; renaming one blanks the field and prints an em dash.
 *
 * **Proper nouns stay.** `Hospital Sibu`, `Hikvision`, `KWSP`, `PERKESO`, `LHDN`. A statutory body
 * has one name.
 *
 * **Log levels, HTTP verbs and stored enum values stay.** `INFO`, `WARN`, `DEBUG`, `Auth` — these are
 * read beside raw log output, and translating the badge while the log line keeps the English word
 * makes them look like two different things.
 *
 * **Register is matched, not just meaning.** Where the Malay is a full sentence explaining a
 * consequence, the English is too. These notes exist because somebody would otherwise change a
 * setting without reading what it does, and a shortened English version loses exactly the clause that
 * was the point.
 */
export const EN_LABELS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Shared idioms — row actions, badges, column headers
  // ---------------------------------------------------------------------------
  'action.create': 'Create',
  'action.view': 'View',
  'action.edit': 'Edit',
  'action.delete': 'Delete',
  // `Sahkan` is the permission to decide, not to verify. "Approve" is what the action does.
  'action.approve': 'Approve',
  'action.suspend': 'Suspend',
  'action.activate': 'Activate',
  'action.export': 'Export',

  'app.brand': 'Pin TAMs',
  'app.loading': 'Loading',
  'app.refresh': 'Refresh',
  'app.month': 'Month',
  'app.duration.hm': '{h}h {m}m',
  'app.duration.h': '{h}h',
  'app.duration.m': '{m}m',
  'app.remove': 'Remove',
  'app.error.save': 'Could not save',
  'app.error.remove': 'Could not remove',
  'app.status.active': 'Active',
  'app.status.inactive': 'Inactive',
  'app.status.pendingTerminal': 'Waiting for the terminal',

  'status.on_time': 'On time',
  'status.late': 'Late',
  'status.early_leave': 'Left early',
  'status.absent': 'Absent',
  'status.incomplete': 'Incomplete',
  'status.on_leave': 'On leave',
  'status.rest_day': 'Rest day',
  'status.holiday': 'Public holiday',

  'panel.search': 'Search',
  'panel.reset': 'Reset',
  'panel.export': 'Export',
  'panel.expand.open': 'Open {label}',
  'panel.expand.close': 'Close {label}',
  'panel.footer.showing': 'Showing {shown} of {total}',
  'panel.footer.readAt': 'read at',
  'panel.footer.perPage': 'Per page',
  'panel.footer.pages': 'Page',
  'panel.footer.previous': 'Previous',
  'panel.footer.next': 'Next',
  'panel.column.status': 'Status',
  'panel.column.created': 'Created',
  'panel.column.actions': 'Actions',

  'weekday.0': 'Sunday',
  'weekday.1': 'Monday',
  'weekday.2': 'Tuesday',
  'weekday.3': 'Wednesday',
  'weekday.4': 'Thursday',
  'weekday.5': 'Friday',
  'weekday.6': 'Saturday',

  // ---------------------------------------------------------------------------
  // Sign in
  // ---------------------------------------------------------------------------
  // Not translated: it is the name of the hospital.
  'login.organisation': 'Hospital Sibu',
  'login.email': 'Email',
  'login.email.placeholder': 'name@hospital.local',
  'login.password': 'Password',
  'login.totp': '2FA Code',
  'login.totp.hint': 'Required for administrator accounts. Leave blank for staff accounts.',
  'login.totp.hintAny': 'If your account has 2FA, enter the 6-digit code from your authenticator app. If not, leave it blank.',
  'login.totp.prompt': 'Password accepted. This account is protected by 2FA: enter the 6-digit code from your authenticator app.',
  'login.submit': 'Sign In',
  'login.title': 'Sign in',
  'login.subtitle': 'Enter your account email and password.',
  'login.hero.title': 'Clear attendance, from the scan to the payslip.',
  'login.hero.body': 'One place for terminals, rosters, leave and every staff member\u2019s attendance record.',
  'login.point.live': 'Live monitoring',
  'login.point.live.body': 'See who is in, who has left and who has not arrived today.',
  'login.point.records': 'Records computed automatically',
  'login.point.records.body': 'Lateness, absence and leave are worked out from scans and the roster.',
  'login.point.audit': 'Every correction is traceable',
  'login.point.audit.body': 'Manual changes are kept with their reason and who made them.',
  'login.footer': 'Access for authorised staff only.',
  'login.secure': 'Your connection and session are protected.',
  'login.password.show': 'Show password',
  'login.password.hide': 'Hide password',
  'login.submit.pending': 'Signing in…',
  'login.error.email': 'Enter a valid email address',
  'login.error.password': 'Password is required',
  'login.error.totp': 'The 2FA code must be 6 digits',
  'login.error.unreachable': 'Could not reach the server',

  // ---------------------------------------------------------------------------
  // Navigation
  // ---------------------------------------------------------------------------
  'nav.dashboard': 'Home',

  'nav.group.attendance': 'Attendance',
  'nav.attendance.monitor': 'Who’s In Today',
  'nav.attendance.records': 'Attendance Records',
  'nav.attendance.rawLog': 'Scan Log',
  'nav.attendance.exceptions': 'Problem Records',
  'nav.attendance.justifications': 'Late & Absence Reasons',

  'nav.group.staff': 'Staff',
  'nav.staff.directory': 'Staff List',
  'nav.staff.biometrics': 'Face & Card Enrolment',
  'nav.staff.mapping': 'Terminal ID Mapping',
  'nav.staff.import': 'Bulk Import',
  'nav.staff.departments': 'Departments & Locations',
  'nav.staff.detail': 'Staff Detail',

  'nav.group.schedule': 'Work Schedule',
  'nav.schedule.shifts': 'Shifts',
  'nav.schedule.roster': 'Duty Roster',
  'nav.schedule.holidays': 'Public Holidays',
  'nav.schedule.leave': 'Leave Applications',

  'nav.group.requests': 'Approvals',
  'nav.hr.claims': 'Claim Applications',
  'nav.hr.overtime': 'Overtime Applications',
  'nav.hr.expenses': 'Expense Applications',

  'nav.group.recruitment': 'Hiring',
  'nav.hr.career': 'Job Postings',
  'nav.hr.postings': 'Postings',
  'nav.hr.applicants': 'Applicants',
  'nav.hr.careerArchive': 'Recruitment Archive',
  'nav.hr.careerSettings': 'Settings',

  'nav.group.kpi': 'Performance',
  'nav.hr.kpiTemplates': 'KPI Forms',
  'nav.hr.kpiPeriods': 'Appraisal Periods',
  'nav.hr.kpiAssignments': 'KPI Assignments',
  'nav.hr.kpiReviews': 'Appraisal Reviews',
  'nav.hr.kpiResults': 'KPI Results',
  'nav.hr.kpiSettings': 'Performance Settings',

  'nav.group.payroll': 'Payroll',
  'nav.hr.payrollPeriods': 'Run Payroll',
  'nav.hr.allowances': 'Allowances',
  'nav.hr.bonuses': 'Bonuses',
  'nav.hr.commissions': 'Commissions',
  'nav.hr.loans': 'Loans',
  'nav.hr.advances': 'Salary Advances',
  'nav.hr.payrollSettings': 'Payroll Settings',

  'nav.group.reports': 'Reports',
  'nav.reports.monthly': 'Monthly Summary',
  'nav.reports.payroll': 'Payroll Export',
  'nav.reports.builder': 'Report Builder',

  'nav.group.settings': 'Settings',
  'nav.settings.general': 'General',
  'nav.settings.devices': 'Terminals',
  'nav.settings.integration': 'Integrations',
  'nav.settings.roles': 'Roles',
  'nav.settings.users': 'Users',
  'nav.settings.logs': 'Logs',

  'nav.staff.identity': 'Face & Card Enrolment',
  'nav.hr.kpiAppraisal': 'Appraisal',
  'nav.hr.kpiSetup': 'Forms & Periods',
  'nav.hr.rewards': 'Allowances & Bonuses',
  'nav.hr.lending': 'Loans & Advances',
  'nav.settings.access': 'Users',
  'roles.editor.screen.menu': 'Menu:',
  'nav.tab.records': 'Records',
  'nav.tab.directory': 'List',
  'nav.hr.offerLetters': 'Offer Letters',
  'nav.staff.checklists': 'Joining & Leaving',
  'nav.tab.offerLetters': 'Letters',
  'nav.tab.offerTemplates': 'Templates',
  'nav.tab.checklists': 'Checklists',
  'nav.tab.checklistTemplates': 'Templates',
  'nav.staff.complaints': 'Complaints',
  'nav.tab.complaints': 'Complaints',
  'nav.schedule.rooms': 'Room Booking',
  'nav.tab.roomBookings': 'Calendar',
  'nav.tab.rooms': 'Rooms',
  'nav.hr.training': 'Training',
  'nav.tab.trainingSessions': 'Sessions',
  'nav.tab.certificates': 'Certificates',
  'nav.tab.trainingCourses': 'Courses',
  'nav.tab.trainingReport': 'Report',
  'nav.tab.orgChart': 'Org Chart',
  'nav.tab.enrolment': 'Enrolment',
  'nav.tab.mapping': 'ID Mapping',
  'nav.tab.requests': 'Requests',
  'nav.tab.settings': 'Settings',
  'nav.tab.staffClaims': 'Staff Claims',
  'nav.tab.expenses': 'Expenses',
  'nav.tab.claimSettings': 'Claim Settings',
  'nav.tab.expenseSettings': 'Expense Settings',
  'nav.tab.archive': 'Archive',
  'nav.tab.kpiAssignments': 'Assignments',
  'nav.tab.kpiReviews': 'Reviews',
  'nav.tab.kpiResults': 'Results',
  'nav.tab.kpiTemplates': 'Templates',
  'nav.tab.kpiPeriods': 'Periods',
  'nav.tab.payrollPeriods': 'Periods & Payslips',
  'nav.tab.users': 'Users',
  'nav.tab.roles': 'Roles',
  'nav.settings.roles.new': 'New Role',
  'nav.settings.roles.edit': 'Edit Role',
  'nav.settings.devices.edit': 'Terminal Settings',

  'nav.profile': 'My Profile',

  'nav.self.home': 'Home',
  'nav.self.attendance': 'My Attendance',
  'nav.self.requests': 'My Requests',
  'nav.self.payslips': 'My Payslips',
  'nav.self.training': 'My Training',
  'nav.self.rooms': 'Book a Room',
  'nav.self.complaints': 'My Complaints',
  'nav.self.appraisal': 'Self-Assessment',

  // Staff pages under /saya
  'my.status.pending': 'Pending',
  'my.status.approved': 'Approved',
  'my.status.rejected': 'Rejected',
  'my.status.cancelled': 'Withdrawn',
  'my.status.paid': 'Paid',
  'my.action.back': 'Back',
  'my.action.close': 'Close',
  'my.action.submit': 'Submit',
  'my.action.withdraw': 'Withdraw',
  'my.error.generic': 'That did not work. Please try again.',
  'my.error.load': 'Could not load this. Press Refresh to try again.',
  'my.decisionNote': 'Approver’s note',
  'my.withdraw.title': 'Withdraw this request?',
  'my.withdraw.body': 'The request has not been decided yet. It will be withdrawn and the approver will not need to act on it. You can send a new one later if needed.',
  'my.file.choose': 'Choose file',
  'my.file.change': 'Change file',
  'my.file.remove': 'Remove',
  'my.file.tooLarge': 'The file is too large. The limit is {size} MB.',
  'my.file.hint': 'A photo (PNG, JPEG, WEBP) or a PDF.',
  'my.file.label': 'File',
  'my.file.upload': 'Upload',
  'my.file.view': 'View file',
  'my.file.attachDocument': 'Attach document',
  'my.file.replaceDocument': 'Replace document',
  'my.file.attachReceipt': 'Attach receipt',
  'my.file.replaceReceipt': 'Replace receipt',
  'my.home.greeting': 'Welcome, {name}',
  'my.home.subtitle': 'Your attendance, requests and payslips in one place.',
  'my.home.present': 'Present',
  'my.home.late': 'Late',
  'my.home.absent': 'Absent',
  'my.home.thisMonth': 'This month',
  'my.home.waiting': 'Requests waiting',
  'my.home.waitingHint': 'Not decided yet',
  'my.home.balances': 'Leave balance this year',
  'my.home.applyLeave': 'Apply for leave',
  'my.home.noBalances': 'No leave entitlement is recorded.',
  'my.home.balanceOf': '{used} of {total} used',
  'my.home.lastPayslip': 'Latest payslip',
  'my.home.allPayslips': 'All payslips',
  'my.home.shortcuts': 'Shortcuts',
  'my.home.apply': 'Make a request',
  'my.attendance.month': 'Month',
  'my.attendance.leave': 'Leave',
  'my.attendance.lateTotal': '{time} in total',
  'my.attendance.days': 'Daily records',
  'my.attendance.daysHint': 'In and out times as the terminal recorded them. If something is wrong, tell your supervisor.',
  'my.attendance.none': 'No attendance records for this month.',
  'my.attendance.in': 'In',
  'my.attendance.out': 'Out',
  'my.attendance.worked': 'Worked',
  'my.attendance.lateBy': '{time} late',
  'my.requests.subtitle': 'Your own requests. A pending request can be withdrawn until it is decided.',
  'my.tab.leave': 'Leave',
  'my.tab.overtime': 'Overtime',
  'my.tab.claims': 'Claims',
  'my.tab.expenses': 'Expenses',
  'my.leave.new': 'Apply for Leave',
  'my.leave.none': 'No leave requests yet.',
  'my.leave.days': '{days} days',
  'my.leave.daysLeft': 'left of {total}',
  'my.leave.halfAm': 'Half day (morning)',
  'my.leave.halfPm': 'Half day (afternoon)',
  'my.leave.fullDay': 'Full day',
  'my.leave.halfDay': 'Length',
  'my.leave.documentMissing': 'This leave type needs a supporting document. Attach it before the approver decides.',
  'my.leave.noTypes': 'There is no leave type you can apply for. Please contact HR.',
  'my.leave.genderMissing': 'Your gender is not recorded yet, so {types} cannot be applied for. Please contact HR to update your record.',
  'my.leave.genderPendingShort': 'Gender not recorded. Contact HR.',
  'my.leave.genderPendingOption': '{name} (gender not recorded, contact HR)',
  'my.leave.type': 'Leave type',
  'my.leave.from': 'From',
  'my.leave.to': 'To',
  'my.leave.quote': 'This request: {days} days. Balance after all requests: {remaining} days.',
  'my.leave.exceeds': 'This is more than your leave balance. Choose fewer days or contact HR.',
  'my.leave.overlaps': 'This overlaps leave you have already requested.',
  'my.leave.backdated': 'This leave type cannot be requested for past dates.',
  'my.leave.autoApproved': 'This leave type is approved straight away, without an approver.',
  'my.leave.reason': 'Reason',
  'my.leave.documentRequired': 'Supporting document (required)',
  'my.leave.documentOptional': 'Supporting document (if any)',
  'my.overtime.new': 'Request Overtime',
  'my.overtime.none': 'No overtime requests yet.',
  'my.overtime.noSalary': 'Your basic salary is not recorded yet, so no pay estimate can be shown. You can still send the request.',
  'my.overtime.date': 'Work date',
  'my.overtime.noneMeasured': 'No extra time was recorded on this date. Overtime can only be requested for time the terminal recorded.',
  'my.overtime.measured': 'Extra time recorded: {time}.',
  'my.overtime.month': 'This month: {used} of the {cap} limit.',
  'my.overtime.estimate': 'Estimated pay: {amount}. The approver confirms the rate.',
  'my.overtime.minutes': 'Minutes requested',
  'my.overtime.minutesHint': 'Cannot be more than the time recorded.',
  'my.overtime.task': 'Task',
  'my.overtime.reason': 'Reason',
  'my.claim.new': 'New Claim',
  'my.claim.none': 'No claims yet.',
  'my.claim.lines': '{count} lines',
  'my.claim.approvedAmount': '{amount} approved',
  'my.claim.receiptsMissing': '{count} lines have no receipt yet.',
  'my.claim.open': 'Details',
  'my.claim.noTypes': 'There is no active claim type. Please contact HR.',
  'my.claim.type': 'Claim type',
  'my.claim.description': 'Purpose',
  'my.claim.rate': 'Rate {rate} per {unit}.',
  'my.claim.cap': 'Limit {amount}.',
  'my.claim.receiptNeeded': 'A receipt is needed for each line.',
  'my.claim.line': 'Line {n}',
  'my.claim.removeLine': 'Remove line',
  'my.claim.lineDate': 'Date',
  'my.claim.lineDescription': 'Description',
  'my.claim.lineAmount': 'Amount (RM)',
  'my.claim.lineQuantity': 'Quantity',
  'my.claim.lineReceipt': 'Receipt',
  'my.claim.addLine': 'Add line',
  'my.claim.total': 'Total: {amount}',
  'my.expense.new': 'Claim an Expense',
  'my.expense.none': 'No expenses claimed yet.',
  'my.expense.noCategories': 'There is no active expense category. Please contact HR.',
  'my.expense.category': 'Category',
  'my.expense.date': 'Date',
  'my.expense.amount': 'Amount (RM)',
  'my.expense.payee': 'Paid to',
  'my.expense.description': 'Description',
  'my.expense.receipt': 'Receipt',
  'my.submitted.leave': 'Leave request sent.',
  'my.submitted.overtime': 'Overtime request sent.',
  'my.submitted.claim': 'Claim {no} sent.',
  'my.submitted.expense': 'Expense {no} sent.',
  'my.submitted.fileFailed': 'The request was sent, but the file could not be uploaded: {reason} Attach it again from the list.',
  'my.payslip.subtitle': 'Only payslips for periods that are paid or closed.',
  'my.payslip.none': 'No paid payslips yet.',
  'my.payslip.paidOn': 'Paid {date}',
  'my.payslip.gross': 'Gross pay',
  'my.payslip.deductions': 'Deductions',
  'my.payslip.net': 'Net pay',
  'my.payslip.back': 'All payslips',
  'my.payslip.print': 'Print',
  'my.payslip.title': 'Payslip',
  'my.payslip.earnings': 'Earnings',
  'my.payslip.basic': 'Basic salary',
  'my.payslip.allowances': 'Allowances',
  'my.payslip.overtime': 'Overtime',
  'my.payslip.bonus': 'Bonus',
  'my.payslip.commission': 'Commission',
  'my.payslip.epf': 'EPF',
  'my.payslip.socso': 'SOCSO',
  'my.payslip.eis': 'EIS',
  'my.payslip.lindung': 'LINDUNG 24 Jam',
  'my.payslip.tax': 'PCB (tax)',
  'my.payslip.loan': 'Loan',
  'my.payslip.advance': 'Salary advance',
  'my.payslip.unpaidLeave': 'Unpaid leave ({days} days)',
  'my.payslip.other': 'Other deductions',
  'my.payslip.totalDeductions': 'Total deductions',
  'my.payslip.reimbursement': 'Reimbursements',
  'my.payslip.employer': 'Employer contributions',
  'my.payslip.attendance': 'Attendance this period',
  'my.payslip.scheduled': 'Working days',
  'my.payslip.present': 'Present',
  'my.payslip.absent': 'Absent',
  'my.payslip.leave': 'Leave',
  'my.payslip.overtimeTime': 'Overtime',
  'my.payslip.question': 'A question about this payslip? Contact payroll or HR.',
  'my.appraisal.homeHint': 'You are asked to assess yourself before your reviewer does.',
  'my.appraisal.dueOn': 'Due {date}',
  'my.appraisal.state.todo': 'Not started',
  'my.appraisal.state.draft': 'Draft',
  'my.appraisal.state.submitted': 'Sent',
  'my.appraisal.state.closed': 'Closed',
  'my.appraisal.subtitle': 'Review periods that ask for your self-assessment.',
  'my.appraisal.none': 'No self-assessment is being asked for at the moment.',
  'my.appraisal.back': 'All assessments',
  'my.appraisal.explain': 'Give each item a score from 0 to {max} and a short comment. Your reviewer sees your answers beside their own scores. Your scores do not change the final result.',
  'my.appraisal.sentOn': 'Sent on {when}. The answers can no longer be changed.',
  'my.appraisal.weight': 'Weight {weight}%',
  'my.appraisal.score': 'Score (0–{max})',
  'my.appraisal.comment': 'Comment',
  'my.appraisal.total': 'Your weighted total: {total}',
  'my.appraisal.totalPending': 'The total is worked out once every item has a score.',
  'my.appraisal.saveDraft': 'Save draft',
  'my.appraisal.send': 'Send assessment',
  'my.appraisal.saved': 'Draft saved. Your reviewer cannot see it yet.',
  'my.appraisal.sent': 'Self-assessment sent to your reviewer.',
  'my.appraisal.sendConfirm': 'Once sent, your reviewer can see your answers and they can no longer be changed.',
  'my.appraisal.range': 'Each score must be between 0 and {max}.',
  'my.complaint.subtitle':
    'Send a complaint to the appointed complaint handlers, with your name or anonymously.',
  'my.complaint.new': 'Make a complaint',
  'my.complaint.noHandlers':
    'No complaint handler has been appointed yet. Your complaint is still kept and will be read once a handler is appointed.',
  'my.complaint.list': 'My named complaints',
  'my.complaint.list.empty':
    'No named complaints. Anonymous complaints are not listed here; open them with the follow-up code.',
  'my.complaint.view': 'View',
  'my.complaint.followUp': 'Check an anonymous complaint',
  'my.complaint.followUp.hint':
    'Enter the follow-up code you were given when you sent the complaint.',
  'my.complaint.followUp.code': 'Follow-up code',
  'my.complaint.followUp.open': 'Open',
  'my.complaint.form.subject': 'Subject',
  'my.complaint.form.description': 'Details',
  'my.complaint.form.descriptionHint':
    'What happened, when and where. To stay anonymous, leave out details only you would know.',
  'my.complaint.form.category': 'Category',
  'my.complaint.form.categoryNone': 'No category',
  'my.complaint.form.accused': 'Person complained about (optional)',
  'my.complaint.form.accusedHint':
    'This person will not be able to see the complaint, even if they are a complaint handler.',
  'my.complaint.form.files':
    'Attachments (optional, up to {count} files, {mb} MB each): JPEG, PNG or PDF',
  'my.complaint.form.filesAnon':
    'Attachments (optional, up to {count} files, {mb} MB each): JPEG or PNG pictures only',
  'my.complaint.form.tooBig': 'Each file must be {mb} MB or less.',
  'my.complaint.form.anonymous': 'Send anonymously',
  'my.complaint.form.anonymousHint':
    'Read the limits of this protection below before sending.',
  'my.complaint.form.submit': 'Send complaint',
  'my.complaint.anon.title': 'What anonymity does and does not protect',
  'my.complaint.anon.stored':
    'Stored: the subject, details, category, the person complained about, attachments and the date (no time). Your name, staff number and account are not stored with the complaint, and sending it is not written to the activity log.',
  'my.complaint.anon.files':
    'Hidden information in pictures (GPS location, phone model, time taken) is removed and files get a generic name. PDF is not accepted because it can carry the author\'s name.',
  'my.complaint.anon.limits':
    'What the system cannot hide: what you write and what can be seen in pictures; the fact that few people may know about the event; and logs outside this system (web server, proxy, firewall or company network) that may record which device contacted the server and when. You must be signed in to send, so the server knows who is signed in at that moment, even though it does not store it.',
  'my.complaint.anon.code':
    'After sending, you will be shown a follow-up code once. Keep it: it is the only way to read replies, and nobody can recover it.',
  'my.complaint.sent.title': 'Complaint sent',
  'my.complaint.sent.ref': 'Reference: {ref}',
  'my.complaint.sent.code': 'Your follow-up code',
  'my.complaint.sent.codeNote':
    'Copy and keep this code now. It will not be shown again.',
  'my.complaint.timeline': 'Progress',
  'my.complaint.timeline.empty': 'No reply yet.',
  'my.complaint.fromYou': 'You',
  'my.complaint.fromHandler': 'Complaint handler',
  'my.complaint.statusTo': 'Status changed to {status}',
  'my.complaint.message': 'Message to the handler',
  'my.complaint.send': 'Send message',
  'my.complaint.sentMessage': 'Message sent.',
  'my.complaint.closed': 'This complaint is closed. Send a new complaint if needed.',
  'my.training.certificates': 'My certificates',
  'my.training.certificates.empty': 'No certificates recorded.',
  'my.training.expiringNote':
    'Certificates ending within {count} days are marked Expiring soon.',
  'my.training.sessions': 'My training sessions',
  'my.training.sessions.empty': 'No training recorded yet.',
  'my.rooms.subtitle': 'Pick a day, see what is already taken, then book.',
  'my.rooms.privacy':
    'Other people\'s bookings show as taken time only, without the purpose or a name.',
  'my.rooms.mine': 'My bookings',
  'my.rooms.mine.empty': 'No upcoming bookings.',
  // ---------------------------------------------------------------------------
  // Application shell
  // ---------------------------------------------------------------------------
  'shell.nav.aria': 'Main navigation',
  'shell.sidebar.open': 'Open sidebar',
  'shell.sidebar.close': 'Close sidebar',
  'shell.sidebar.attention': 'Something inside needs attention',
  'shell.sidebar.pending': '{count} awaiting approval',
  'shell.skipLink': 'Skip to content',
  'shell.menu.open': 'Open menu',
  'shell.menu.close': 'Close menu',
  'notFound.title': 'Page not found',
  'notFound.body': 'This address does not exist in the system. It may have moved, or been mistyped.',
  'notFound.broken.title': 'This page could not be shown',
  'notFound.broken.body': 'Something went wrong while showing this page. Try reloading; if it keeps happening, tell the system administrator.',
  'notFound.back': 'Back to Home',
  'shell.error.load': 'Could not load data',
  'shell.drift.one': 'Terminal “{name}” has a clock drift of {drift}',
  'shell.drift.many': '{count} terminals have a drifted clock',
  'shell.drift.consequence': 'Records written now inherit this error.',
  'shell.drift.forward': 'forward',
  'shell.drift.backward': 'backward',
  'shell.offline.short': '{count} offline',
  'shell.drift.short': '{count} clock wrong',
  'shell.offline':
    'Terminals offline ({count}): {names}. Scans taken during this period will not be accepted until the connection returns.',
  'shell.alerts.none': 'No alerts',
  'shell.alerts.aria': '{count} things need attention',
  'shell.alerts.title': 'Needs attention',
  'shell.alerts.empty': 'Nothing needs attention.',
  'shell.alerts.unreadable': 'Could not be read.',
  'shell.alert.deviceOffline.one': 'One terminal offline',
  'shell.alert.deviceOffline.many': 'Terminals offline: {count}',
  'shell.alert.deviceOffline.detail': 'Scans are not received until the connection returns: {devices}',
  'shell.alert.deviceDrift.one': 'Terminal clock drifting',
  'shell.alert.deviceDrift.many': 'Terminal clocks drifting: {count}',
  'shell.alert.deviceDrift.detail': 'Records made now inherit this error. {devices}',
  'shell.alert.exceptions.title': 'Unresolved problem records: {count}',
  'shell.alert.exceptions.detail':
    'Days the engine could not settle. Each one is pay that cannot be calculated yet.',
  'shell.alert.leavePending.title': 'Leave requests waiting: {count}',
  'shell.alert.leavePending.detail':
    'Leave that is not yet approved is not written to the roster, so the day still counts as a working day.',
  'shell.alert.biometrics.title': 'Staff without credentials: {count}',
  'shell.alert.biometrics.detail': 'In the system, but cannot scan at any terminal.',
  'shell.alert.genderMissing.title': 'Staff with no gender recorded: {count}',
  'shell.alert.genderMissing.detail': 'They cannot apply for {types} until their gender is recorded.',
  'shell.alert.checklist.title': 'Checklist tasks waiting for you: {count}',
  'shell.alert.checklist.late': 'Past the due date: {late}.',
  'shell.alert.checklist.detail': 'Joining or leaving tasks assigned to you.',
  'shell.alert.complaintNew.title': 'New complaints waiting for review: {count}',
  'shell.alert.complaintNew.detail': 'Staff complaints not yet reviewed by a complaint handler.',
  'shell.alert.complaintUnhandled.title': 'Complaints no handler can review: {count}',
  'shell.alert.complaintUnhandled.detail':
    'Appoint a handler who is neither the person complained about nor the complainant.',
  'shell.alert.certificateExpiring.title': 'Staff certificates expiring soon: {count}',
  'shell.alert.certificateExpiring.detail': 'Expiring within the next {days} days.',
  'shell.alert.certificateMine.title': 'Your certificates expiring soon: {count}',
  'shell.alert.certificateMine.detail': 'Check the expiry dates and plan retraining.',
  'shell.alert.recordsExpired.title': 'Expired staff records: {count}',
  'shell.alert.recordsExpired.detail': 'Passport, permit, visa, probation or insurance of active staff.',
  'shell.alert.recordsExpiring.title': 'Staff records expiring soon: {count}',
  'shell.alert.recordsExpiring.detail': 'Expiry date within the set reminder period.',
  'shell.alert.recordsMine.title': 'Your documents expiring or expired: {count}',
  'shell.alert.recordsMine.detail': 'Passport, permit, visa or insurance. Check in My Records.',
  'shell.alert.assetsLeavers.title': 'Company assets not returned by leavers: {count}',
  'shell.alert.assetsLeavers.detail': 'Inactive staff, or staff with a leaving checklist still open.',
  'shell.alert.announcements.title': 'Announcements waiting for your acknowledgement: {count}',
  'shell.alert.announcements.detail': 'Read them and press "I have read this".',
  'shell.alert.backupMissing.title': 'No backup',
  'shell.alert.backupMissing.detail':
    'This database is the only place the attendance history exists, and it is what calculates pay.',
  'shell.alert.backupStale.title': 'Backup is {days} days old',
  'shell.alert.backupStale.detail':
    'If the database were lost today, that is how much work would be lost with it.',
  /*
   * The bell shows state, not messages. Keeping the second sentence matters: it is the answer to
   * "why can I not dismiss this", and dropping it would make the absence of a read flag look like an
   * omission rather than a decision.
   */
  'shell.alerts.note':
    'These are current conditions, not messages. There is nothing to mark as read — an item disappears when its condition is no longer true.',
  'shell.user.profile': 'Profile',
  'shell.user.signOut': 'Sign Out',
  'shell.placeholder.body':
    'This screen has not been built yet. The navigation structure is in place so the layout can be reviewed first.',

  // ---------------------------------------------------------------------------
  // Dashboard
  // ---------------------------------------------------------------------------
  'dashboard.empty': 'Nothing to show.',
  'dashboard.noAccess': 'The dashboard is for administrator accounts only. Your profile is in the avatar menu at the top right.',
  'dashboard.stat.present': 'Present',
  'dashboard.stat.present.hint': 'of {total} active staff',
  'dashboard.stat.late': 'Late',
  'dashboard.stat.absent': 'Absent',
  'dashboard.stat.onLeave': 'On Leave',
  'dashboard.stat.noBiometrics': 'No Biometrics',
  'dashboard.stat.noBiometrics.hint': 'cannot scan at all',

  'dashboard.scans.title': 'Today’s Scans',
  'dashboard.scans.none': 'No scans yet today',
  'dashboard.scans.count': '{count} most recent scans',
  'dashboard.scans.subtitle':
    'Filtered duplicates are shown too, so this view does not contradict the terminal log.',
  'dashboard.scans.monitor': 'Who’s In Today',
  'dashboard.scans.empty': 'No scans recorded today yet.',
  'dashboard.scans.column.time': 'Time',
  'dashboard.scans.column.staff': 'Staff',
  'dashboard.scans.column.terminal': 'Terminal',
  'dashboard.scans.column.status': 'Status',

  'dashboard.exceptions.title': 'Problem Records',
  'dashboard.exceptions.none': 'No problem records',
  'dashboard.exceptions.count': '{count} need review',
  'dashboard.exceptions.open': 'Open the queue',
  'dashboard.exceptions.clear': 'No exceptions waiting for review.',

  'dashboard.devices.title': 'Terminals',
  'dashboard.devices.count': '{count} terminals',
  'dashboard.devices.subtitle':
    'The enrolments this system has on record against the limit it enforces for each terminal, and clock accuracy. That limit is what refuses the next enrolment once it is reached, so it is drawn here rather than discovered when an enrolment fails.',
  'dashboard.devices.manage': 'Manage terminals',
  'dashboard.devices.empty': 'No terminals registered yet.',
  'dashboard.devices.column.name': 'Name',
  'dashboard.devices.column.host': 'Address',
  'dashboard.devices.column.status': 'Status',
  'dashboard.devices.column.capacity': 'Enrolled / limit',
  'dashboard.devices.column.clock': 'Clock',
  'dashboard.devices.column.serial': 'Serial',
  'dashboard.devices.clock.exact': 'Exact',
  'dashboard.devices.clock.exactManual': 'Exact (manual)',
  // Was "{percent}% full", which is the one claim nothing here measured.
  'dashboard.devices.capacity.aria':
    '{enrolled} enrolled against a limit of {capacity} — {percent}% of the limit this system enforces',

  // ---------------------------------------------------------------------------
  // Enum maps — scans, exceptions, terminal events
  // ---------------------------------------------------------------------------
  'scan.in': 'IN',
  'scan.out': 'OUT',
  'scan.undecided': 'UNDECIDED',
  'scan.suppressed': 'DUPLICATE FILTERED',

  'method.face': 'Face',
  'method.fingerprint': 'Fingerprint',
  'method.card': 'Card',

  'punchSource.terminal': 'Terminal',
  'punchSource.app': 'App',
  'punchSource.manual': 'Manual',

  'exception.missing_check_out': 'No scan out',
  'exception.missing_check_in': 'No scan in',
  'exception.duplicate_scan': 'Repeated scan',
  'exception.unrecognised_face': 'Face not recognised',
  'exception.unknown_employee': 'Terminal ID not mapped',
  'exception.outside_roster': 'Scan outside the roster',
  'exception.clock_drift': 'Terminal clock drifted',
  'exception.outside_geofence': 'Outside the permitted area',

  // Hikvision minor codes. The wording describes what the terminal reported.
  'event.5:38': 'Valid card',
  'event.5:75': 'Face recognised',
  'event.5:76': 'Face not recognised',
  'event.5:113': 'Valid fingerprint',
  'event.5:27': 'Exit button',
  'event.5:22': 'Door opened',
  'event.major.1': 'Alarm',
  'event.major.2': 'Exception',
  'event.major.3': 'Operation',
  'event.major.5': 'Event',

  'leaveStatus.pending': 'Pending',
  'leaveStatus.approved': 'Approved',
  'leaveStatus.rejected': 'Rejected',
  'leaveStatus.cancelled': 'Cancelled',

  'tokenStatus.active': 'ACTIVE',
  'tokenStatus.grace': 'GRACE PERIOD',
  'tokenStatus.expired': 'EXPIRED',
  'tokenStatus.revoked': 'REVOKED',
  'tokenStatus.superseded': 'SUPERSEDED',

  'channel.on': 'On',
  'channel.off': 'Off',
  'channel.toggle': 'Enable channel',
  'channel.test.never': 'Not tested yet.',
  'channel.test.ok': 'Succeeded',
  'channel.test.failed': 'Failed',

  'entity.Setting': 'Setting',
  'entity.Role': 'Role',
  'entity.UserAccount': 'User account',
  'entity.AppClient': 'App client',
  'entity.Staff': 'Staff',
  'entity.StaffFace': 'Face biometric',
  'entity.AttendanceRecord': 'Attendance record',
  'entity.Exception': 'Exception',
  'entity.Device': 'Terminal',
  'entity.Punch': 'Punch',
  'entity.RawEvent': 'Terminal scan',
  'entity.AttendanceException': 'Problem record',
  'entity.LeaveRequest': 'Leave application',
  'entity.OvertimeRequest': 'Overtime application',
  'entity.ClaimRequest': 'Claim application',
  'entity.ExpenseRequest': 'Expense application',
  'entity.ApprovalDelegation': 'Approval delegate',
  'entity.ShiftLeaveSetting': 'Shift leave setting',
  'entity.KpiAssignment': 'KPI assignment',
  'entity.JobApplicant': 'Applicant',
  'entity.AppToken': 'App token',
  'entity.MobileSettings': 'Phone app settings',
  'entity.PushProvider': 'Push provider',
  'entity.SecurityConfig': 'Security settings',

  // ---------------------------------------------------------------------------
  // Logs
  // ---------------------------------------------------------------------------
  'logs.title': 'Logs',
  'logs.subtitle': 'Monitor system activity, user actions and the security audit trail.',
  'logs.tabs.aria': 'Log type',
  'logs.tab.activity': 'Activity Log',
  'logs.tab.audit': 'Audit Log',

  'logs.activity.subtitle':
    'What was done in the system, including sign-ins and reads. What changed on a record is in the Audit Log.',

  'logs.activity.error.load': 'Could not load the activity log',
  'logs.activity.search': 'Search messages, users, IP, paths…',
  'logs.activity.empty': 'No activity matches these filters.',
  'logs.filter.allCategories': 'All categories',
  'logs.filter.allSources': 'All sources',
  'logs.filter.allActors': 'All users',
  'logs.filter.allEntities': 'All record types',
  'logs.facet.withCount': '{label} ({count})',
  'logs.activity.column.time': 'Time',
  'logs.activity.column.level': 'Level',
  'logs.activity.column.category': 'Category',
  'logs.activity.column.message': 'Message',
  'logs.activity.column.actor': 'User',
  'logs.activity.column.ip': 'IP',
  'logs.activity.row.expand': 'activity detail',
  'logs.activity.detail.action': 'Action',
  'logs.activity.detail.source': 'Source',
  'logs.activity.detail.path': 'Path',
  'logs.activity.detail.entryId': 'Entry ID',
  'logs.activity.detail.accountId': 'Account ID',
  'logs.activity.detail.system': 'System',
  'logs.activity.detail.fullTime': 'Full timestamp',

  'logs.audit.error.load': 'Could not load the audit log',
  'logs.audit.search': 'Search actor, record type, reason, IP…',
  'logs.audit.empty': 'No changes match these filters.',
  // A literal marker written into the stored row, not prose. It stays as it is.
  'logs.audit.redacted': '[redacted]',
  /*
   * `{redacted}` is a variable carrying the marker above, so it is copied rather than translated.
   *
   * The last clause is the one that earns the sentence: it explains why a secret's new value is not
   * recorded, which otherwise reads as the audit log failing to do its job.
   */
  'logs.audit.appendOnly':
    'Append-only. There is no path in this system to alter or remove an entry, including for a Super Admin. Secret values are recorded as {redacted} — the fact of the change is what matters, not the value.',
  'logs.audit.column.action': 'Action',
  'logs.audit.column.record': 'Record',
  'logs.audit.column.changes': 'Changes',
  'logs.audit.column.actor': 'Actor',
  'logs.audit.fieldCount': '({count} fields)',
  'logs.audit.row.expand': 'change detail',
  'logs.audit.noFields': 'No fields were recorded for this entry.',
  'logs.audit.change.field': 'Field',
  'logs.audit.change.before': 'Before',
  'logs.audit.change.after': 'After',
  'logs.audit.detail.reason': 'Reason',
  'logs.value.true': 'yes',
  'logs.value.false': 'no',

  // Kept as they are: these badges sit beside raw log output that uses the same words.
  'logLevel.info': 'INFO',
  'logLevel.warn': 'WARN',
  'logLevel.error': 'ERROR',
  'logLevel.debug': 'DEBUG',

  'logSource.web': 'Web',
  'logSource.terminal': 'Terminal',
  'logSource.app': 'App',
  'logSource.system': 'System',

  'logCategory.auth': 'Auth',
  'logCategory.attendance': 'Attendance',
  'logCategory.staff': 'Staff',
  'logCategory.schedule': 'Schedule',
  'logCategory.reports': 'Reports',
  'logCategory.devices': 'Terminals',
  'logCategory.users': 'Users',
  'logCategory.roles': 'Roles',
  'logCategory.settings': 'Settings',
  'logCategory.backup': 'Backup',
  'logCategory.retention': 'Retention',
  'logCategory.system': 'System',
  'logCategory.integration': 'Integrations',

  // ---------------------------------------------------------------------------
  // Report field catalogue — these become CSV column headers
  // ---------------------------------------------------------------------------
  'reportField.workDate': 'Date',
  'reportField.workDateOfWork': 'Work date',
  'reportField.employeeNo': 'Staff No.',
  'reportField.fullName': 'Name',
  'reportField.department': 'Department',
  'reportField.location': 'Location',
  'reportField.shift': 'Shift',
  'reportField.status': 'Status',
  'reportField.scheduledStart': 'Scheduled start',
  'reportField.scheduledEnd': 'Scheduled end',
  'reportField.checkInAt': 'In',
  'reportField.checkOutAt': 'Out',
  'reportField.lateMinutes': 'Late minutes',
  'reportField.earlyLeaveMinutes': 'Early leave minutes',
  'reportField.workedMinutes': 'Worked minutes',
  'reportField.overtimeMinutes': 'OT minutes',
  'reportField.occurredAt': 'Occurred',
  'reportField.kind': 'Kind',
  'reportField.deviceName': 'Terminal',
  'reportField.detail': 'Detail',
  'reportField.resolvedAt': 'Resolved',
  'reportField.resolutionNote': 'Resolution reason',
  'reportField.fromDate': 'From',
  'reportField.toDate': 'To',
  'reportField.leaveType': 'Leave type',
  'reportField.days': 'Days',
  'reportField.reason': 'Reason',
  'reportField.decisionNote': 'Decision note',
  'reportField.count': 'Count',
  'reportField.group': 'Group',

  'reportGroup.none.attendance': 'None — one row per record',
  'reportGroup.none.exceptions': 'None — one row per exception',
  'reportGroup.none.leave': 'None — one row per application',
  'reportGroup.staff': 'Per staff',
  'reportGroup.department': 'Per department',
  'reportGroup.status': 'Per status',
  'reportGroup.workDate': 'Per date',
  'reportGroup.kind': 'Per kind',
  'reportGroup.leaveType': 'Per leave type',
};

/**
 * Batch 2: the attendance screens.
 *
 * Appended as a second object rather than merged into the first, so a batch can be reviewed as a unit
 * and a regression can be traced to one of them. `Object.assign` in the seeder flattens them.
 */
export const EN_LABELS_ATTENDANCE: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Small shared maps
  // ---------------------------------------------------------------------------
  'dialog.close': 'Close',
  'dialog.cancel': 'Cancel',
  'dialog.save': 'Save',
  'dialog.copy': 'Copy',
  'dialog.copyBoth': 'Copy both',
  'dialog.copied': 'Copied',
  // Not "Close": closing the credential dialog acknowledges that the value has been stored.
  'dialog.recorded': 'I have recorded it',

  'filter.from': 'From',
  'filter.to': 'To',

  'auditAction.create': 'Create',
  'auditAction.update': 'Update',
  'auditAction.delete': 'Delete',
  'auditAction.view': 'View',

  // Protocol names. They are what the mail server documentation calls them.
  'encryption.none': 'None',
  'encryption.tls': 'TLS',
  'encryption.ssl': 'SSL',

  'patternKind.regular': 'Regular',
  'patternKind.shift': 'Shift',
  'patternKind.standby': 'Standby',

  'userStatus.pending': 'Pending',
  'userStatus.suspended': 'Suspended',

  'reportDataset.attendance.note':
    'One row per staff member per day. Generated by the engine from the scan log.',
  'reportDataset.exceptions.note':
    'Things the engine could not resolve. Useful for an audit report.',
  'reportDataset.leave.note': 'Applications and their decisions.',

  // ---------------------------------------------------------------------------
  // Attendance records
  // ---------------------------------------------------------------------------
  'records.title': 'Attendance Records',
  'records.subtitle':
    'Attendance as the engine computed it. Every row can be rebuilt from the raw scan log.',
  'records.count': '{count} records',
  'records.range': '{from} to {to}',
  'records.recompute': 'Recompute this range',
  'records.error.load': 'Could not load records',
  'records.error.recompute': 'Recompute failed',
  'records.recompute.done':
    '{records} records rebuilt for {staff} staff, {exceptions} exceptions raised.',
  'records.empty': 'No records in this range. Run a recompute if scans have already arrived.',
  'records.search': 'Search name or staff no.…',
  'records.column.date': 'Date',
  'records.column.staff': 'Staff',
  'records.column.shift': 'Shift',
  'records.column.scheduled': 'Scheduled',
  'records.column.in': 'In',
  'records.column.out': 'Out',
  'records.column.late': 'Late',
  'records.column.worked': 'Worked',
  'records.column.status': 'Status',
  'records.row.defaultShift': 'default',
  'records.row.working': 'still at work',
  'error.forbidden.permission': 'Your role does not have the "{action}" permission for {screen}',
  'error.forbidden.anyScreen': 'Your role does not have the "{action}" permission for any of these screens',
  'error.forbidden.default': 'You do not have permission for this action',
  'error.unauthorized.default': 'Your session is invalid or has expired',
  'error.approval.ownRequest':
    'You cannot decide your own request. Another approver has to decide it; cancel the request if it is no longer needed.',
  'error.approval.ownJustification':
    'You cannot decide your own justification. Another approver has to decide it.',
  'error.approval.ownRecord':
    'You cannot decide a record about yourself. Another officer with the permission has to decide it.',
  'records.row.blocks': '{count} blocks',
  'records.row.expand': 'record detail',
  'pay.settings.group.attendance': 'Attendance deductions',
  'pay.settings.attendance.note': 'Off by default. Turn these on only if the employer\u2019s policy really does dock pay for absence or lateness.',
  'pay.settings.deductAbsent': 'Dock pay for absent days',
  'pay.settings.deductAbsent.hint': 'Each day marked Absent costs one day of basic salary. Days covered by approved leave are not counted.',
  'pay.settings.deductLate': 'Dock pay for late minutes',
  'pay.settings.deductLate.hint': 'The period\u2019s total late minutes are docked at the per-minute rate. A shift\u2019s own grace is not part of this figure.',
  'pay.settings.dayDivisor': 'Day divisor',
  'pay.settings.dayDivisor.hint': 'A month\u2019s basic salary is divided by this to get a day\u2019s pay. The Employment Act uses 26.',
  'pay.settings.hoursPerDay': 'Working hours per day',
  'pay.settings.hoursPerDay.hint': 'Used to turn a day\u2019s pay into a minute\u2019s.',
  'pay.settings.caveat.attendance': 'This deduction is taken after the statutory contributions and does not reduce the wages KWSP, PERKESO and SIP are computed on. Confirm with your accountant whether that is right for this organisation. The amount can still be changed on each payslip before approval.',
  'pay.settings.fault.dayDivisor': 'The day divisor has to be between 1 and 31.',
  'pay.settings.fault.hoursPerDay': 'Working hours per day has to be between 1 and 24.',
  'leave.document.title': 'Supporting document',
  'leave.document.view': 'View document',
  'leave.document.missing': 'None attached',
  'leave.document.missing.required': 'Not attached yet. This leave type cannot be approved without it.',
  'leave.document.attach': 'Attach a file',
  'leave.document.replace': 'Replace file',
  'leave.document.uploading': 'Uploading…',
  'exceptions.fix.addScan': 'Add the missing scan',
  'exceptions.fix.mapping': 'Map this terminal ID',
  'exceptions.fix.enrol': 'Enrol the staff member’s face',
  'exceptions.fix.roster': 'Open the duty roster',
  'exceptions.fix.clock': 'Check the terminal clock',
  'setup.title': 'Start here',
  'setup.subtitle': 'The system is set up in order. Each step depends on the one before it.',
  'setup.progress': '{done} of {total} done',
  'setup.hide': 'Hide',
  'setup.hide.hint': 'Hide this list in this browser. It comes back if more steps become unfinished.',
  'setup.next': 'Next',
  'setup.organisation': 'Locations and departments',
  'setup.organisation.why': 'Where staff work and the units they belong to. Staff and terminals both refer to these.',
  'setup.organisation.partial': '{count} locations, {total} departments. Both are needed.',
  'setup.organisation.done': '{count} locations, {total} departments.',
  'setup.staff': 'Staff',
  'setup.staff.why': 'Add staff one at a time, or import them from a file.',
  'setup.staff.partial': '{count} staff.',
  'setup.staff.done': '{count} active staff.',
  'setup.terminals': 'Terminals',
  'setup.terminals.why': 'Connect the attendance terminals so scans reach the system.',
  'setup.terminals.partial': '{count} terminals.',
  'setup.terminals.done': '{count} terminals connected.',
  'setup.mapping': 'A terminal ID for each staff member',
  'setup.mapping.why': 'Without this, a person\u2019s scans cannot be tied to their staff record and no attendance is computed.',
  'setup.mapping.partial': '{count} of {total} staff are mapped. The rest will get no record even if they scan.',
  'setup.mapping.done': 'All {total} staff are mapped.',
  'setup.schedule': 'Working hours',
  'setup.schedule.why': 'Set shifts or a work pattern so the system knows when somebody is late or absent.',
  'setup.schedule.partial': '{count} of {total} staff have working hours. The rest cannot be judged late or absent.',
  'setup.schedule.done': 'All {total} staff have working hours.',
  'setup.scans': 'First scan',
  'setup.scans.why': 'Scan at a terminal and watch it appear under Attendance › Who’s In Today.',
  'setup.scans.partial': '{count} scans received.',
  'setup.scans.done': '{count} scans received.',
  'setup.exceptions': 'Clear what needs action',
  'setup.exceptions.why': 'Once scans start arriving, anything the system cannot settle on its own shows up here.',
  'setup.exceptions.partial': '{count} items are waiting for review.',
  'setup.exceptions.done': 'Nothing waiting.',
  'monitor.tab.people': 'Who is in today',
  'monitor.tab.scans': 'Live scans',
  'today.expected': '{count} people expected today',
  'today.subtitle': 'Updates every time a new scan arrives.',
  'today.off': '{count} people are on leave or a rest day today and are not counted.',
  'today.holiday': 'Today is a public holiday: {name}. Nobody is expected; only people who scanned are shown.',
  'today.chip.notArrived': 'Not in yet',
  'today.chip.in': 'In',
  'today.chip.out': 'Out',
  'today.search': 'Search name or staff no.…',
  'today.error': 'Today\u2019s list could not be loaded.',
  'today.empty.notArrived': 'Everyone expected has scanned.',
  'today.empty.other': 'Nobody in this list yet.',
  'today.column.staff': 'Staff',
  'today.column.department': 'Department',
  'today.column.start': 'Starts',
  'today.column.in': 'In',
  'today.column.out': 'Out',
  'today.column.note': 'Note',
  'today.overdue': '{duration} overdue',
  'today.notYetDue': 'Not due yet',
  'today.scans': '{count} scans',
  'correction.title': 'Correct attendance',
  'correction.error': 'The correction could not be loaded or saved.',
  'correction.locked': 'This date is inside payroll period "{period}", which is already approved, so its record can no longer be changed.',
  'correction.summary.in': 'In',
  'correction.summary.out': 'Out',
  'correction.summary.status': 'Status',
  'correction.summary.none': 'No record',
  'correction.scans.title': 'Scans on this day',
  'correction.scans.none': 'No scans were recorded for this day.',
  'correction.source.manual': 'Added by hand',
  'correction.source.terminal': 'Terminal',
  'correction.state.excluded': 'Excluded',
  'correction.state.duplicate': 'Duplicate',
  'correction.action.exclude': 'Exclude',
  'correction.action.restore': 'Restore',
  'correction.confirm.exclude': 'The {time} scan will no longer be counted. It stays in the list and can be restored.',
  'correction.confirm.restore': 'The {time} scan will be counted again.',
  'correction.reason': 'Reason',
  'correction.reason.hint': 'Required. This is what is read if the record is questioned later.',
  'correction.cancel': 'Cancel',
  'correction.close': 'Close',
  'correction.add.title': 'Add a scan that was not recorded',
  'correction.add.time': 'Time',
  'correction.add.nextDay': 'This scan was on the following day (end of a night shift)',
  'correction.add.submit': 'Add scan',
  'correction.readOnly': 'Your role can see these scans but cannot correct them.',
  'records.action.correct': 'Correct',
  'records.row.adjusted': 'Adjusted',
  'records.detail.shift': 'Shift',
  'records.detail.defaultPattern': 'Default pattern',
  'records.detail.pattern': 'Work pattern: {name}',
  'records.detail.earlyLeave': 'Left early',
  'records.detail.overtime': 'Overtime worked',
  'records.detail.origin': 'Origin',
  'records.origin.auto': 'Computed by the engine',
  'records.origin.manual': 'Entered by hand',
  'records.origin.adjusted': 'Adjusted',
  'records.detail.calculatedAt': 'Calculated at',
  'records.detail.recordId': 'Record ID',
  'records.block.column.block': 'Block',
  'records.block.column.scheduled': 'Scheduled',
  'records.block.column.in': 'In',
  'records.block.column.out': 'Out',
  'records.block.column.late': 'Late',
  'records.block.column.worked': 'Worked',
  /*
   * The second half is the point of this note: fix the cause, not the result.
   *
   * A shortened English version that only said "this day is incomplete" would invite somebody to edit
   * the record, which destroys the only link between the figure and its evidence.
   */
  'records.incomplete.note':
    'This day is incomplete — usually a missing scan out. Check the Scan Log before correcting it: this record is generated, so fixing the cause and recomputing is more accurate than editing the result.',

  // ---------------------------------------------------------------------------
  // Exceptions
  // ---------------------------------------------------------------------------
  'exceptions.title': 'Problem Records',
  'exceptions.subtitle':
    'Things the engine could not resolve on its own and that need a human to review.',
  'exceptions.none': 'No open exceptions',
  'exceptions.outstanding': '{count} exceptions not yet resolved',
  'exceptions.section.subtitle':
    'Each one is closed with a written reason, because that is what answers a pay dispute later.',
  'exceptions.error.load': 'Could not load exceptions',
  'exceptions.empty': 'No exceptions in this range.',
  'exceptions.search': 'Search name or staff no.…',
  'exceptions.filter.allTerminals': 'All terminals',
  'exceptions.status.open': 'OPEN',
  'exceptions.filter.allStatuses': 'All statuses',
  'exceptions.filter.open': 'Not resolved',
  'exceptions.filter.resolved': 'Resolved',
  'exceptions.column.kind': 'Kind',
  'exceptions.column.staff': 'Staff',
  'exceptions.column.terminal': 'Terminal',
  'exceptions.column.occurred': 'Occurred',
  'exceptions.column.detail': 'Detail',
  'exceptions.row.unmapped': 'no staff mapped',
  'exceptions.row.resolve': 'Resolve with a reason',
  'exceptions.row.done': 'RESOLVED',
  'exceptions.row.expand': 'exception detail',
  'exceptions.detail.kind': 'Kind',
  'exceptions.detail.internalCode': 'Internal code',
  'exceptions.detail.workDate': 'Work date',
  'exceptions.detail.occurred': 'Occurred',
  'exceptions.detail.terminal': 'Terminal',
  'exceptions.detail.rawEvent': 'Raw scan log',
  'exceptions.detail.rawEvent.none': 'None',
  'exceptions.detail.heading': 'Detail',
  'exceptions.text.missingCheckOut': 'Block {block}: scanned in at {time} with no scan out',
  'exceptions.text.outsideRoster': 'Scan received, but there is no shift or work pattern for this day',
  'exceptions.text.unrecognisedFace': 'Terminal "{terminal}" could not recognise the face',
  'exceptions.text.unknownEmployee': 'ID "{id}" on terminal "{terminal}" is not yet linked to the Staff List',
  'exceptions.text.unknownEmployeeNamed':
    'ID "{id}" on terminal "{terminal}" is not yet linked to the Staff List (name on terminal: {name})',
  'exceptions.detail.resolvedAt': 'Resolved {when} — {note}',

  'pay.slipText.basic': 'Basic pay',
  'pay.slipText.overtime': 'Approved overtime ({hours} hours)',
  'pay.slipText.overtimeRules': 'Approved overtime ({counted} hours by the rules; {approved} hours approved)',
  'pay.slipText.overtimeMidnight': 'Overtime after midnight ({hours} hours)',
  'pay.slipText.overtimeMidnightRate': 'Overtime after midnight ({hours} hours, {rate}×)',
  'pay.slipText.epfEmployee': 'EPF (employee)',
  'pay.slipText.socsoEmployee': 'SOCSO (employee)',
  'pay.slipText.eisEmployee': 'EIS (employee)',
  'pay.slipText.lindungEmployee': 'LINDUNG 24 Hours (employee)',
  'pay.slipText.attendanceBoth': 'Attendance deduction ({days} days absent, {minutes} minutes late)',
  'pay.slipText.attendanceAbsent': 'Attendance deduction ({days} days absent)',
  'pay.slipText.attendanceLate': 'Attendance deduction ({minutes} minutes late)',
  'pay.slipText.unpaidLeave': 'Unpaid leave deduction ({days} days: RM{basic} ÷ {divisor} × {times})',
  'pay.slipText.claim': 'Claim {number}: {type}',
  'pay.slipText.expense': 'Expense {number}: {category}',
  'pay.slipText.allowanceDays': '{name} ({count} days × RM{rate})',
  'exceptions.detail.noReason': 'no reason recorded',
  'exceptions.detail.unmappedWarning':
    'This terminal ID is not mapped to anybody, so that person’s attendance is not being recorded. Fix it under Staff › Face & Card Enrolment › ID Mapping — closing it here only hides the warning, it does not fix the cause.',
  'exceptions.resolve.note': 'Resolution reason',
  'exceptions.resolve.placeholder':
    'Required. This record becomes the evidence if the attendance is disputed.',
  'exceptions.resolve.submit': 'Resolve',
  'exceptions.resolve.done': '{kind} exception for {name} resolved.',
  'exceptions.resolve.error': 'Could not save',
  'exceptions.resolve.preset.forgotOut': 'Staff forgot to scan out, confirmed by supervisor',
  'exceptions.resolve.preset.fieldWork': 'Staff was out on field duty, no scan',
  'exceptions.resolve.preset.notStaff': 'Not a staff member, no action needed',
  'exceptions.resolve.preset.fixedManually': 'Already corrected manually',

  // ---------------------------------------------------------------------------
  // Justification approvals
  // ---------------------------------------------------------------------------
  'justify.title': 'Late & Absence Reasons',
  'justify.subtitle':
    'The reasons staff gave for days recorded as late, left early, incomplete or absent. A decision here does not change any attendance figure — the record is correct, and what is being decided is whether the reason is accepted.',
  'justify.note.noChain':
    'There is no level chain. One submission, one decision, one message to the person who sent it.',
  'justify.kind.late': 'Late In',
  'justify.kind.early_leave': 'Early Out',
  'justify.kind.incomplete': 'Incomplete',
  'justify.kind.absent': 'Absent',
  'justify.status.pending': 'Pending',
  'justify.status.approved': 'Approved',
  'justify.status.rejected': 'Rejected',
  // Not "Returned": the point is that it went back to the person to be rewritten, not that it bounced.
  'justify.status.reverted': 'Sent Back',
  'justify.column.staff': 'Staff',
  'justify.column.date': 'Date',
  'justify.column.kind': 'Kind',
  'justify.column.record': 'That Day’s Record',
  'justify.column.reason': 'Reason',
  'justify.column.submitted': 'Submitted',
  'justify.column.decided': 'Decided',
  'justify.empty': 'No justifications in this period.',
  'justify.error.load': 'Could not load the justification list.',
  'justify.search': 'Search name or staff no.…',
  'justify.filter.department': 'All departments',
  'justify.filter.kind': 'All kinds',
  'justify.action.approve': 'Approve',
  'justify.action.reject': 'Reject',
  'justify.action.revert': 'Send back',
  'justify.action.revert.already': 'Already sent back — waiting for the person to write a new reason',
  'justify.row.expand': 'justification detail',
  'justify.detail.decisionNote': 'Decision note: {note}',
  'justify.form.reason': 'Reason',
  'justify.decision.note': 'Note',
  'justify.decision.note.hint':
    'Required to reject and to send back. A decision with no words is a decision the person can neither accept nor act on.',
  'justify.decision.note.optional': 'Optional for an approval — the person has already written why.',
  'justify.decision.recordMissing':
    'The attendance record for this day has since been recomputed and no longer matches. This row stands as a record of what was asked and answered.',
  'justify.record.missing': 'Since recomputed',
  'justify.decision.approve.title': 'Approve justification',
  'justify.decision.reject.title': 'Reject justification',
  'justify.decision.revert.title': 'Send back to the person',
  'justify.decision.description': '{kind} on {date}, filed by {name}.',
  'justify.decision.approveNote':
    'Approving changes no attendance figure — the record stays as the engine computed it. The monthly summary counts this day as explained.',
  'justify.decision.rejectNote':
    'This decision is final: it cannot be decided again, and the person cannot file a new reason for this day. Your note is what they will read.',
  'justify.decision.revertNote':
    'The day goes back to the person for a clearer reason. It stays open, and can be decided once they send it again.',
  'justify.notice.approved': 'Justification for {name} on {date} approved.',
  'justify.notice.rejected': 'Justification for {name} on {date} rejected.',
  'justify.notice.reverted': 'Justification for {name} on {date} sent back to them.',
  'justify.refuse.alreadyPending': 'There is already a reason awaiting a decision for that day.',
  'justify.record.shift': 'Shift',
  'justify.record.scheduled': 'Scheduled',
  'justify.record.actual': 'Actual',
  'justify.record.hours': 'Hours Worked',
  'justify.record.late': '{minutes} min late',
  'justify.record.early': '{minutes} min early',

  // ---------------------------------------------------------------------------
  // Live monitor
  // ---------------------------------------------------------------------------
  'monitor.title': 'Who’s In Today',
  'monitor.subtitle':
    'Today’s scans, and new ones as soon as a terminal reports them. Records are still stored in the Scan Log even if the connection drops.',
  'monitor.count': '{count} scans today',
  'monitor.count.recent': '{count} most recent scans today',
  'monitor.connected': 'Connected',
  'monitor.disconnected': 'Connection lost',
  'monitor.connected.hint': 'New scans appear at the top as soon as a terminal reports them.',
  'monitor.disconnected.hint':
    'The browser will retry on its own, and scans it missed are loaded again when it reconnects. No records are lost.',
  'monitor.waiting': 'waiting for scans',
  'monitor.lastAt': 'last {time}',
  'monitor.error.load': 'Could not load today’s scans',
  'monitor.problem.unrecognisedFace': 'Face not recognised',
  'monitor.problem.unmappedId': 'Terminal ID not mapped',
  'monitor.chip.accepted': 'Accepted',
  'monitor.chip.suppressed': 'Duplicate',
  'monitor.chip.problem': 'Needs attention',
  'monitor.idle': 'Waiting for a scan. Stand in front of a terminal to test.',
  'monitor.empty': 'No scans match these filters.',
  'monitor.column.time': 'Time',
  'monitor.column.staff': 'Staff',
  'monitor.column.terminal': 'Terminal',
  'monitor.column.method': 'Method',
  'monitor.column.outcome': 'Outcome',
  'monitor.row.unknown': 'Unknown',
  'monitor.row.unmapped': 'Terminal ID {employeeNo}, not mapped',
  'monitor.row.recorded': 'RECORDED',
  'monitor.row.expand': 'scan detail',
  'monitor.detail.fullTime': 'Full timestamp',
  'monitor.detail.serial': 'Terminal serial',
  'monitor.detail.rawEventId': 'Raw event ID',
  'monitor.detail.terminalId': 'ID on the terminal',
  'monitor.detail.punch': 'Punch',
  'monitor.detail.punch.none': 'No punch generated',
  'monitor.detail.direction': 'Direction',
  'monitor.detail.unmappedWarning':
    'ID {employeeNo} on {device} is not mapped to anybody, so this person’s attendance is not being recorded. Fix it under Staff › Face & Card Enrolment › ID Mapping.',
  'monitor.detail.noPunchWarning':
    'This scan did not become a punch. Check Problem Records for the detail.',

  // ---------------------------------------------------------------------------
  // Raw scan log
  // ---------------------------------------------------------------------------
  'rawlog.title': 'Scan Log',
  'rawlog.subtitle':
    'The terminal log exactly as reported. Never edited — this is what settles a dispute over an attendance record.',
  'rawlog.count': '{count} events',
  'rawlog.section.subtitle':
    'Push is real-time delivery from the terminal; pull is the reconcile pass that catches what push missed.',
  'rawlog.error.load': 'Could not load the log',
  'rawlog.empty': 'No events in this range.',
  'rawlog.search': 'Search the ID or name on the terminal…',
  'rawlog.chip.push': 'Push',
  'rawlog.chip.pull': 'Pull',
  'rawlog.filter.allDevices': 'All terminals',
  'rawlog.filter.allCategories': 'All categories',
  'rawlog.column.serial': 'Serial',
  'rawlog.column.deviceTime': 'Terminal time',
  'rawlog.column.event': 'Event',
  'rawlog.column.terminalId': 'Terminal ID',
  'rawlog.column.terminalName': 'Name on the terminal',
  'rawlog.column.terminal': 'Terminal',
  'rawlog.column.punch': 'Punch',
  'rawlog.row.drift': 'clock {drift}s',
  'rawlog.row.noPunch': 'none',
  'rawlog.row.recorded': 'RECORDED',
  'rawlog.row.picture': 'View the captured picture',
  'rawlog.row.expand': 'event detail',
  'rawlog.detail.serial': 'Terminal serial',
  'rawlog.detail.eventCode': 'Event code',
  'rawlog.detail.verifyMode': 'Verification method',
  'rawlog.detail.cardNo': 'Card no.',
  'rawlog.detail.door': 'Door',
  'rawlog.detail.mask': 'Face mask',
  'rawlog.mask.yes': 'Wearing one',
  'rawlog.mask.no': 'Not wearing one',
  'rawlog.mask.unknown': 'Unknown',
  'rawlog.detail.arrivedVia': 'Arrived via',
  'rawlog.detail.receivedAt': 'Received by server',
  'rawlog.detail.drift': 'Terminal clock drift',
  'rawlog.detail.drift.unmeasured': 'Not measured',
  'rawlog.detail.eventId': 'Event ID',
  'rawlog.detail.suppressed':
    'Punch #{punch} was filtered as a duplicate — another scan was too close to this one.',
  'rawlog.detail.recorded': 'Recorded as punch #{punch}, direction “{direction}”.',
  'rawlog.detail.noPunchWarning':
    'This event did not become a punch. The usual causes: the terminal ID is not mapped to anybody, or this event code is not a person verification (a door opening, for instance).',
  'rawlog.picture.title': 'Picture for event #{serial}',
  'rawlog.picture.alt': 'Picture captured by the terminal for event {serial}',
  'rawlog.picture.note':
    'Pictures are stored on the terminal, not on this server. The terminal overwrites them when it runs out of room, so an old picture will disappear even though its event log entry remains.',

  // ---------------------------------------------------------------------------
  // Work calendar
  // ---------------------------------------------------------------------------
  'roster.title': 'Duty Roster',
  'roster.subtitle':
    'Select cells, then pick a shift or rest. Click a name to select the whole month. Leave comes from Leave Requests, not from here.',
  'roster.count': '{count} staff in this view',
  'roster.search': 'Search name or Staff No.…',
  'roster.error.load': 'Could not load the roster',
  'roster.error.save': 'Could not save the roster',
  'roster.error.clear': 'Could not clear',
  'roster.empty': 'No staff to show.',
  'roster.selected': '{count} days selected',
  'roster.apply.shift': 'Roster {code} ({name})',
  'roster.apply.rest': 'Rest',
  'roster.apply.clear': 'Clear',
  'roster.selection.drop': 'Drop the selection',
  'roster.saved': '{count} days updated and their attendance recomputed.',
  'roster.cleared': '{count} days cleared and their attendance recomputed.',
  'roster.kept': '{count} approved leave days were left as they are — cancel the leave request to change them.',
  'roster.caption': 'Monthly work calendar. Click a cell to select it, then pick a shift.',
  'roster.column.staff': 'Staff',
  'roster.selectMonth': 'Select the whole month for {name}',
  'roster.cell.aria': '{name}, {day} {month}, {state}',
  'roster.cell.unscheduled': 'not scheduled',
  'roster.cell.work': 'work',
  'roster.cell.rest': 'rest',
  'roster.cell.leave': 'leave',
  'roster.cell.halfLeave.am': 'morning off',
  'roster.cell.halfLeave.pm': 'afternoon off',
  'roster.cell.held': 'Approved leave, request {ref}. Cancel that request to change this day.',
  // First letters of the English words, matching what the legend beside the grid says.
  'roster.cell.rest.short': 'R',
  'roster.cell.leave.short': 'L',
  'roster.cell.work.short': 'W',
  'roster.entry.work': 'Work',
  'roster.entry.rest': 'Rest',
  'roster.entry.leave': 'Leave',
  'roster.legend.unscheduled': 'Not scheduled',

  'roster.legend.halfLeave': 'Half-day leave (bar on top: morning, bottom: afternoon)',
  // ---------------------------------------------------------------------------
  // Public holidays
  // ---------------------------------------------------------------------------
  'holidays.title': 'Public Holidays',
  'holidays.subtitle':
    'Holidays affect pay calculation: a holiday with no scan is recorded as on leave, not absent.',
  'holidays.count': '{count} holidays in {year}',
  // Sarawak is a proper noun; the clause about late announcements is the operational warning.
  'holidays.section.subtitle':
    'Sarawak holidays differ from other states, and Islamic holiday dates can move on a late announcement.',
  'holidays.add': 'Add Holiday',
  'holidays.error.load': 'Could not load holidays',
  'holidays.empty': 'No holidays recorded for {year} yet.',
  'holidays.search': 'Search holiday name…',
  'holidays.chip.public': 'Public holiday',
  'holidays.chip.company': 'Company holiday',
  'holidays.filter.allScopes': 'All states',
  'holidays.column.date': 'Date',
  'holidays.column.day': 'Day',
  'holidays.column.name': 'Name',
  'holidays.column.scope': 'Scope',
  'holidays.column.kind': 'Kind',
  'holidays.weekend': 'weekend',
  'holidays.row.remove': 'Remove holiday',
  'holidays.remove.title': 'Remove “{name}”?',
  'holidays.remove.body': '{date} becomes an ordinary working day again.',
  'holidays.remove.gazetted':
    'This day comes from the gazette, so the next sync for that year will bring it back.',
  'holidays.removed': '“{name}” removed.',
  'holidays.recompute':
    'Attendance for {date} has already been computed — run a recompute for that date so its records follow this change.',
  'holidays.dialog.title': 'Add a holiday',
  'holidays.dialog.description':
    'A public holiday, or a day the organisation has declared for itself.',
  // Hari Gawai is a proper noun: the Sarawak harvest festival.
  'holidays.dialog.name.placeholder': 'e.g. Hari Gawai',
  'holidays.dialog.company': 'Company holiday',
  'holidays.dialog.company.hint':
    'A day declared by the organisation, not a public holiday. The gazette sync never touches it.',
  'holidays.dialog.company.hint.off':
    'Without this tick the day is treated as gazetted, and the next sync for {year} will replace it.',
  'holidays.dialog.submit': 'Add',
  'holidays.error.add': 'Could not add',
  'holidays.added': '“{name}” added on {date}.',
};

/** Batch 3: the staff directory, the staff form, and the organisation structure. */
export const EN_LABELS_STAFF: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Departments & locations
  // ---------------------------------------------------------------------------
  'org.title': 'Departments & Locations',
  'org.subtitle':
    'The organisation structure and its physical sites. Both are referenced by staff records, so neither can be removed while still in use.',
  'org.tabs.aria': 'Organisation structure',
  'org.tab.departments': 'Departments',
  'org.tab.locations': 'Locations',

  'org.dept.count': '{count} departments',
  'org.dept.subtitle': '{staff} staff assigned. Bulk import also creates departments automatically.',
  'org.dept.add': 'Add Department',
  'org.dept.search': 'Search department name or code…',
  'org.dept.empty': 'No departments match.',
  'org.dept.error.load': 'Could not load departments',
  'org.dept.removed': 'Department “{name}” removed.',
  'org.dept.saved': 'Department “{name}” saved.',
  'org.dept.column.name': 'Name',
  'org.dept.column.code': 'Code',
  'org.dept.column.parent': 'Parent',
  'org.dept.column.children': 'Sub-departments',
  'org.dept.column.staff': 'Staff',
  'org.dept.row.edit': 'Update department',
  'org.dept.row.remove': 'Remove department',
  'org.dept.row.locked': '{staff} staff and {children} sub-departments are still attached',
  'org.dept.row.expand': 'department detail',
  'org.dept.detail.parent': 'Parent department',
  'org.dept.detail.topLevel': 'Top level',
  'org.dept.detail.staff': 'Staff assigned',
  'org.dept.detail.id': 'Department ID',
  /*
   * The last clause is the reason, not decoration: removing a department must not detach staff as a
   * side effect, because nothing on this screen would show that it had happened.
   */
  'org.dept.detail.locked':
    'Cannot be removed while {staff} staff and {children} sub-departments still reference it. Move them first — removing this department should not detach staff as a side effect.',
  'org.dept.remove.title': 'Remove department “{name}”?',
  'org.dept.remove.body': 'No staff or sub-departments are attached to it, so it is safe to remove.',
  'org.dept.dialog.edit': 'Update department',
  'org.dept.dialog.create': 'Add department',
  'org.dept.dialog.parent.none': 'None — top level',

  'org.loc.count': '{count} locations',
  'org.loc.subtitle':
    'Coordinates and a radius are collected now even though app check-in has not been built — those values belong to the site, not to the app.',
  'org.loc.add': 'Add Location',
  'org.loc.search': 'Search location name or address…',
  'org.loc.empty': 'No locations match.',
  'org.loc.error.load': 'Could not load locations',
  'org.loc.removed': 'Location “{name}” removed.',
  'org.loc.saved': 'Location “{name}” saved.',
  'org.loc.missingCoords':
    '{count} locations have no coordinates yet. Without them, app check-in cannot be confined to that area — and that would only be noticed after the app is built.',
  'org.loc.column.coords': 'Coordinates',
  'org.loc.column.radius': 'Radius',
  'org.loc.column.devices': 'Terminals',
  'org.loc.coords.unset': 'not set',
  'org.loc.row.edit': 'Update location',
  'org.loc.row.remove': 'Remove location',
  'org.loc.row.locked': '{staff} staff and {devices} terminals are still attached',
  'org.loc.row.expand': 'location detail',
  'org.loc.detail.address': 'Address',
  'org.loc.detail.latitude': 'Latitude',
  'org.loc.detail.longitude': 'Longitude',
  'org.loc.detail.radius': 'Geofence radius',
  'org.loc.detail.devices': 'Terminals here',
  'org.loc.detail.id': 'Location ID',
  'org.loc.remove.title': 'Remove location “{name}”?',
  'org.loc.remove.body': 'No staff or terminals are attached to it, so it is safe to remove.',
  'org.loc.dialog.edit': 'Update location',
  'org.loc.dialog.create': 'Add location',
  'org.loc.dialog.radius': 'Geofence radius (metres)',
  'org.loc.map.search.placeholder': 'Search for a place or address…',
  'org.loc.map.search': 'Search',
  'org.loc.map.search.none': 'No place found. Try a broader name, such as the town.',
  'org.loc.map.search.failed': 'The search could not be reached. You can still click on the map or type the coordinates.',
  'org.loc.map.hint': 'Click the map to place the pin, or drag the pin to the right spot. The blue circle is the geofence area.',
  'org.loc.dialog.radius.hint':
    'Used later for check-in through the app. Between 20 and 5000 metres.',
  'org.loc.dialog.note':
    'Without coordinates, check-in through the app cannot be confined to this area.',

  // ---------------------------------------------------------------------------
  // Staff directory
  // ---------------------------------------------------------------------------
  'staff.title': 'Staff List',
  'staff.subtitle':
    'Staff records and their ability to scan. Deactivating somebody removes them from the terminals but keeps their attendance records.',
  'staff.count': '{count} staff',
  /*
   * The silent failure this screen exists to surface: a staff row can be on a terminal with no
   * credential at all, and nothing reports an error when that person tries to scan.
   */
  'staff.section.subtitle':
    'Staff can exist on a terminal with no face, fingerprint or card — in that state they cannot scan at all and nothing reports an error.',
  'staff.add': 'Add Staff',
  'staff.error.load': 'Could not load the staff list',
  'staff.empty': 'No staff match these filters.',
  'staff.search': 'Search name or staff no.…',
  'staff.chip.noBiometrics': 'No biometrics',
  'staff.chip.noGender': 'No gender recorded',
  'offer.title': 'Offer Letters',
  'offer.subtitle': 'Prepare offer letters, send them to candidates and see their answers.',
  'offer.count': '{count} letters',
  'offer.action.new': 'New letter',
  'offer.search': 'Search name, letter no. or position',
  'offer.empty': 'No offer letters yet.',
  'offer.column.letterNo': 'Letter No.',
  'offer.column.candidate': 'Candidate',
  'offer.column.position': 'Position',
  'offer.column.salary': 'Salary offered',
  'offer.column.start': 'Start date',
  'offer.column.expires': 'Expires',
  'offer.status.draft': 'Draft',
  'offer.status.sent': 'Sent',
  'offer.status.accepted': 'Accepted',
  'offer.status.declined': 'Declined',
  'offer.status.expired': 'Expired',
  'offer.status.withdrawn': 'Withdrawn',
  'offer.action.view': 'View',
  'offer.form.create': 'New offer letter',
  'offer.form.edit': 'Edit draft {letterNo}',
  'offer.form.applicant': 'Applicant (optional)',
  'offer.form.applicant.hint': 'Pick an applicant to fill in the name, email and position.',
  'offer.form.applicant.search': 'Search name or applicant no.',
  'offer.form.applicant.none': 'No matching applicant.',
  'offer.form.applicant.clear': 'Clear',
  'offer.form.name': 'Candidate name',
  'offer.form.email': 'Candidate email',
  'offer.form.email.hint': 'Needed only if the letter is sent by email.',
  'offer.form.position': 'Position',
  'offer.form.department': 'Department',
  'offer.form.department.none': 'None',
  'offer.form.salary': 'Salary offered (RM a month)',
  'offer.form.start': 'Start date',
  'offer.form.expires': 'Offer expires on',
  'offer.form.expires.hint': 'The answer link stops working after this date.',
  'offer.form.template': 'Template',
  'offer.form.template.none': 'Standard template',
  'offer.form.subject': 'Letter subject',
  'offer.form.body': 'Letter text',
  'offer.form.placeholders': 'Placeholders you can use (filled from the letter when it is shown):',
  'offer.notice.saved': 'Letter {letterNo} saved as a draft.',
  'offer.notice.updated': 'Draft {letterNo} updated.',
  'offer.notice.removed': 'Draft {letterNo} deleted.',
  'offer.notice.sentEmail': 'Letter {letterNo} sent to the candidate\'s email.',
  'offer.notice.sentManual': 'Letter {letterNo} marked as sent. Copy the link and pass it to the candidate.',
  'offer.notice.withdrawn': 'Letter {letterNo} withdrawn. The candidate\'s link no longer works.',
  'offer.detail.title': 'Letter {letterNo}',
  'offer.detail.preview': 'Letter preview',
  'offer.detail.sentAt': 'Sent',
  'offer.detail.sentTo': 'Sent to',
  'offer.detail.sentManual': 'Link passed on by HR',
  'offer.detail.respondedAt': 'Answered',
  'offer.detail.note': 'Note',
  'offer.detail.applicant': 'Applicant',
  'offer.detail.expiredNote': 'The offer lapsed without an answer.',
  'offer.action.pdf': 'PDF',
  'offer.action.edit': 'Edit',
  'offer.action.send': 'Send',
  'offer.action.resend': 'Send again',
  'offer.action.withdraw': 'Withdraw',
  'offer.action.delete': 'Delete draft',
  'offer.send.title': 'Send letter {letterNo}',
  'offer.send.email': 'Send to the candidate\'s email ({email})',
  'offer.send.email.missing': 'Send to the candidate\'s email (this letter has no email)',
  'offer.send.manual': 'Create a link I will pass on myself (WhatsApp, print and so on)',
  'offer.send.note': 'Email goes out only when you press Send. Each time the letter is sent, the earlier link stops working.',
  'offer.link.title': 'Link for the candidate',
  'offer.link.once': 'This link is shown once and is not stored in the system. Copy it now.',
  'offer.link.copy': 'Copy',
  'offer.link.copied': 'Copied',
  'offer.withdraw.title': 'Withdraw letter {letterNo}?',
  'offer.withdraw.body': 'The candidate can no longer answer through the link. The letter stays as a record.',
  'offer.withdraw.reason': 'Reason (optional)',
  'offer.delete.title': 'Delete draft {letterNo}?',
  'offer.delete.body': 'This draft was never sent, so no candidate has seen it.',
  'offer.ph.candidateName': 'Candidate name',
  'offer.ph.position': 'Position',
  'offer.ph.department': 'Department',
  'offer.ph.salary': 'Salary (RM)',
  'offer.ph.startDate': 'Start date',
  'offer.ph.expiresOn': 'Expiry date',
  'offer.ph.letterNo': 'Letter no.',
  'offer.ph.letterDate': 'Letter date',
  'offer.ph.organisation': 'Organisation name',
  'offer.templates.title': 'Offer Letter Templates',
  'offer.templates.subtitle': 'The wording of offer letters. Each letter keeps its own copy, so changing a template does not change letters already written.',
  'offer.templates.count': '{count} templates',
  'offer.templates.new': 'New template',
  'offer.templates.empty': 'No templates yet. New letters use the standard template.',
  'offer.templates.column.name': 'Name',
  'offer.templates.column.subject': 'Subject',
  'offer.templates.column.updated': 'Updated',
  'offer.templates.active': 'Active',
  'offer.templates.inactive': 'Inactive',
  'offer.templates.form.create': 'New offer letter template',
  'offer.templates.form.edit': 'Edit template',
  'offer.templates.form.name': 'Template name',
  'offer.templates.form.active': 'Can be chosen for new letters',
  'offer.templates.notice.saved': 'Template "{name}" saved.',
  'offer.templates.notice.removed': 'Template "{name}" removed.',
  'offer.templates.delete.title': 'Remove template "{name}"?',
  'offer.templates.delete.body': 'Letters that used this template do not change.',
  'offerPublic.title': 'Job Offer',
  'offerPublic.loading': 'Loading the offer…',
  'offerPublic.invalid': 'This link is not valid, or a newer link has replaced it.',
  'offerPublic.withdrawn': 'The employer has withdrawn this offer.',
  'offerPublic.expired': 'The time to answer this offer has passed.',
  'offerPublic.accepted': 'You have accepted this offer. Thank you.',
  'offerPublic.declined': 'You have declined this offer.',
  'offerPublic.contact': 'Please contact Human Resources if you have any questions.',
  'offerPublic.position': 'Position',
  'offerPublic.department': 'Department',
  'offerPublic.salary': 'Basic salary a month',
  'offerPublic.start': 'Start date',
  'offerPublic.expires': 'Answer by',
  'offerPublic.pdf': 'Download PDF',
  'offerPublic.answer.title': 'Your answer',
  'offerPublic.answer.once': 'You can answer only once, and the answer cannot be changed through this link.',
  'offerPublic.note': 'Note to HR (optional)',
  'offerPublic.accept': 'Accept the offer',
  'offerPublic.decline': 'Decline the offer',
  'offerPublic.confirm.accept': 'Confirm: do you want to accept this offer?',
  'offerPublic.confirm.decline': 'Confirm: do you want to decline this offer?',
  'offerPublic.confirm.yes': 'Yes, send my answer',
  'offerPublic.confirm.no': 'Cancel',
  'offerPublic.ref': 'Reference {letterNo}',
  'offerPublic.error': 'Your answer could not be sent. Try again.',
  'checklist.title': 'Joining & Leaving',
  'checklist.subtitle': 'Checklists for staff who are joining or leaving. Completing a list does not deactivate anybody and deletes no data.',
  'checklist.count': '{count} lists',
  'checklist.action.start': 'Start a checklist',
  'checklist.search': 'Search name or staff no.',
  'checklist.empty': 'No checklists yet.',
  'checklist.kind.onboarding': 'Joining',
  'checklist.kind.offboarding': 'Leaving',
  'checklist.kind.all': 'All types',
  'checklist.status.open': 'Open',
  'checklist.status.completed': 'Completed',
  'checklist.status.cancelled': 'Cancelled',
  'checklist.chip.mine': 'My tasks',
  'checklist.column.staff': 'Staff',
  'checklist.column.kind': 'Type',
  'checklist.column.list': 'List',
  'checklist.column.date': 'Reference date',
  'checklist.column.progress': 'Progress',
  'checklist.overdue': '{count} overdue',
  'checklist.myPending': '{count} for you',
  'checklist.start.title': 'Start a checklist',
  'checklist.start.staff': 'Staff',
  'checklist.start.staff.hint': 'Search name or staff no.',
  'checklist.start.template': 'Template',
  'checklist.start.template.none': 'No active template yet. Prepare one first on the Templates tab.',
  'checklist.start.date.onboarding': 'First working day',
  'checklist.start.date.offboarding': 'Last working day',
  'checklist.start.date.hint': 'Each task\'s due date is counted from this date.',
  'checklist.start.note': 'Note (optional)',
  'checklist.notice.started': 'Checklist started for {name}.',
  'checklist.notice.cancelled': 'Checklist cancelled. Its record stays.',
  'checklist.notice.removed': 'Checklist deleted.',
  'checklist.detail.noDeactivate': 'Completing a leaving checklist does not deactivate this person. Deactivate them yourself in the Staff List if needed.',
  'checklist.detail.inactive': 'This person is no longer active.',
  'checklist.task.done': 'Done',
  'checklist.task.skip': 'Skip',
  'checklist.task.reset': 'Reopen',
  'checklist.task.status.pending': 'Pending',
  'checklist.task.status.done': 'Done',
  'checklist.task.status.skipped': 'Skipped',
  'checklist.task.assignee': 'Responsible',
  'checklist.task.assignee.none': 'Not assigned',
  'checklist.task.due': 'Due',
  'checklist.task.overdue': 'Overdue',
  'checklist.task.note': 'Note',
  'checklist.task.saveNote': 'Save note',
  'checklist.task.add': 'Add task',
  'checklist.task.title': 'Task',
  'checklist.task.yours': 'Your task',
  'checklist.task.locked': 'Only the person responsible, or a user with Edit, can tick this task.',
  'checklist.action.cancel': 'Cancel list',
  'checklist.action.delete': 'Delete list',
  'checklist.cancel.title': 'Cancel this checklist?',
  'checklist.cancel.body': 'Unfinished tasks no longer need doing. The record of this list stays.',
  'checklist.delete.title': 'Delete this checklist?',
  'checklist.delete.body': 'Only for a list started by mistake. Not possible once any task is ticked.',
  'checklist.templates.title': 'Checklist Templates',
  'checklist.templates.subtitle': 'Task lists prepared once and copied each time a checklist is started.',
  'checklist.templates.count': '{count} templates',
  'checklist.templates.new': 'New template',
  'checklist.templates.empty': 'No templates yet.',
  'checklist.templates.column.name': 'Name',
  'checklist.templates.column.kind': 'Type',
  'checklist.templates.column.items': 'Tasks',
  'checklist.templates.form.create': 'New checklist template',
  'checklist.templates.form.edit': 'Edit template',
  'checklist.templates.form.name': 'Template name',
  'checklist.templates.form.kind': 'Type',
  'checklist.templates.form.active': 'Can be chosen for new lists',
  'checklist.templates.form.items': 'Tasks',
  'checklist.templates.form.offset': 'Days from the reference date',
  'checklist.templates.form.offset.hint': 'A negative number means before that date.',
  'checklist.templates.form.addItem': 'Add task',
  'checklist.templates.form.removeItem': 'Remove task',
  'checklist.templates.form.note': 'Changing a template does not change checklists already started. Only accounts that can open the Joining & Leaving screen can be given tasks.',
  'checklist.templates.notice.saved': 'Template "{name}" saved.',
  'checklist.templates.notice.removed': 'Template "{name}" removed.',
  'checklist.templates.delete.title': 'Remove template "{name}"?',
  'checklist.templates.delete.body': 'Checklists already started do not change.',
  'orgChart.title': 'Organisation Chart',
  'orgChart.subtitle': 'Who reports to whom. Only active staff who are in a reporting line are shown.',
  'orgChart.allDepartments': 'All departments',
  'orgChart.empty': 'No reporting lines yet. Set "Reports to" on a staff record, or press Set a manager.',
  'orgChart.unlinked': '{count} of {total} active staff are not on the chart yet.',
  'orgChart.reports': '{count} people below',
  'orgChart.expandAll': 'Expand all',
  'orgChart.collapseAll': 'Collapse all',
  'orgChart.action.add': 'Set a manager',
  'orgChart.action.change': 'Change manager',
  'orgChart.dialog.title': 'Set a manager',
  'orgChart.dialog.staff': 'Staff',
  'orgChart.dialog.staff.hint': 'The person whose manager you are setting.',
  'orgChart.dialog.manager': 'Reports to',
  'orgChart.dialog.manager.hint': 'Leave empty to put this person at the top of the chart.',
  'orgChart.notice.saved': '{name}\'s manager updated.',
  'complaint.title': 'Staff Complaints',
  'complaint.subtitle': 'Complaints you can see as an appointed handler.',
  'complaint.notHandler':
    'You have not been appointed as a complaint handler. Complaints are shown only to handlers appointed in Complaint Settings.',
  'complaint.count': '{count} complaints',
  'complaint.search': 'Search reference or subject',
  'complaint.empty': 'No complaints.',
  'complaint.status.new': 'New',
  'complaint.status.in_review': 'In Review',
  'complaint.status.resolved': 'Resolved',
  'complaint.status.dismissed': 'Not Pursued',
  'complaint.column.ref': 'Reference',
  'complaint.column.subject': 'Subject',
  'complaint.column.category': 'Category',
  'complaint.column.date': 'Date',
  'complaint.column.handler': 'Handler',
  'complaint.column.used': 'Used',
  'complaint.anonymous': 'Anonymous',
  'complaint.unassigned': 'Not assigned',
  'complaint.detail.title': 'Complaint {ref}',
  'complaint.detail.complainant': 'Complainant',
  'complaint.detail.accused': 'Person complained about',
  'complaint.detail.accusedHint':
    'This person will no longer be able to see the complaint.',
  'complaint.detail.change': 'Change',
  'complaint.detail.none': 'Not stated',
  'complaint.detail.attachments': 'Attachments',
  'complaint.detail.noAttachments': 'No attachments.',
  'complaint.detail.outcome': 'Outcome',
  'complaint.detail.timeline': 'Actions',
  'complaint.detail.access': 'Access log',
  'complaint.action.kind.note': 'Internal note',
  'complaint.action.kind.reply': 'Reply to complainant',
  'complaint.action.kind.status': 'Status',
  'complaint.action.kind.message': 'Complainant message',
  'complaint.action.kind.update': 'Update',
  'complaint.action.add': 'Add',
  'complaint.action.body': 'Note or reply',
  'complaint.action.noteHint':
    'Internal notes are read by handlers only. Replies are read by the complainant.',
  'complaint.status.change': 'Change status',
  'complaint.status.outcome': 'Outcome (read by the complainant)',
  'complaint.status.apply': 'Save status',
  'complaint.assign': 'Responsible handler',
  'complaint.assign.save': 'Save',
  'complaint.access.view': 'Opened',
  'complaint.access.download': 'Attachment opened',
  'complaint.access.status': 'Status changed',
  'complaint.access.note': 'Note added',
  'complaint.access.reply': 'Reply sent',
  'complaint.access.update': 'Updated',
  'complaint.readOnly': 'You can read this complaint but not change it.',
  'complaint.notice.saved': 'Saved.',
  'complaint.settings.title': 'Complaint Settings',
  'complaint.settings.subtitle':
    'Complaint categories and the handlers who can read complaints.',
  'complaint.settings.unhandled':
    '{count} open complaints cannot be seen by any handler. Appoint a handler who is not the person complained about or the complainant.',
  'complaint.settings.handlers': 'Complaint handlers',
  'complaint.settings.handlers.note':
    'Only these accounts can read complaints, and nobody can read a complaint about themselves. An account needs View on the Complaints screen. You cannot appoint yourself.',
  'complaint.settings.noHandlers': 'No handlers yet.',
  'complaint.settings.lacksScreen': 'Role no longer opens the Complaints screen',
  'complaint.settings.remove': 'Remove',
  'complaint.settings.removeHandler': 'Remove handler?',
  'complaint.settings.appointPick': 'Appoint an account',
  'complaint.settings.appoint': 'Appoint',
  'complaint.settings.candidatesNone':
    'No other eligible accounts. Give a role View on the Complaints screen first.',
  'complaint.settings.categories': 'Categories',
  'complaint.settings.addCategory': 'Add category',
  'complaint.settings.editCategory': 'Edit category',
  'complaint.settings.removeCategory': 'Delete category?',
  'complaint.settings.addDefaults': 'Add standard categories',
  'complaint.settings.categoryName': 'Category name',
  'complaint.settings.sortOrder': 'Order',
  'complaint.settings.noCategories':
    'No categories yet. Staff can still send complaints without one.',
  'complaint.settings.history': 'Appointment history',
  'complaint.settings.history.appointed': 'appointed by {by}',
  'complaint.settings.history.removed': 'removed by {by}',
  'training.sessions.title': 'Training Sessions',
  'training.sessions.subtitle': 'Training schedule, participants and attendance.',
  'training.courses.title': 'Training Courses',
  'training.courses.subtitle': 'Courses and how long their certificates stay valid.',
  'training.certificates.title': 'Staff Certificates',
  'training.certificates.subtitle': 'Training certificates and their expiry dates.',
  'training.report.title': 'Training Report',
  'training.report.subtitle': 'A summary of sessions, attendance and certificates.',
  'training.session.count': '{count} sessions',
  'training.session.add': 'Schedule a session',
  'training.session.edit': 'Edit session',
  'training.session.remove': 'Delete session?',
  'training.session.course': 'Course',
  'training.session.startsOn': 'Start date',
  'training.session.endsOn': 'End date',
  'training.session.location': 'Venue',
  'training.session.trainer': 'Trainer',
  'training.session.capacity': 'Participant limit',
  'training.session.note': 'Note',
  'training.session.status': 'Status',
  'training.session.status.scheduled': 'Scheduled',
  'training.session.status.completed': 'Completed',
  'training.session.status.cancelled': 'Cancelled',
  'training.session.empty': 'No sessions.',
  'training.session.noCourses': 'Add a course first on the Courses tab.',
  'training.column.course': 'Course',
  'training.column.dates': 'Dates',
  'training.column.place': 'Venue',
  'training.column.people': 'Participants',
  'training.column.staff': 'Staff',
  'training.column.certificate': 'Certificate',
  'training.column.attendance': 'Attendance',
  'training.column.issued': 'Issued',
  'training.column.expires': 'Expires',
  'training.column.used': 'Used',
  'training.attendee.add': 'Add participant',
  'training.attendee.hint': 'Search active staff by name or staff number.',
  'training.attendee.already': 'Already registered',
  'training.attendee.none': 'No participants yet.',
  'training.attendee.remove': 'Remove participant',
  'training.attendee.seats': '{count} places left',
  'training.attendee.markAll': 'Mark everyone registered as attended',
  'training.attendee.status.registered': 'Registered',
  'training.attendee.status.attended': 'Attended',
  'training.attendee.status.absent': 'Absent',
  'training.attendee.status.excused': 'Excused',
  'training.issue': 'Issue certificates ({count})',
  'training.issue.note':
    'Certificates go to those who attended, dated the last day of the session, and expire on {date}.',
  'training.issue.noExpiry':
    'Certificates go to those who attended, dated the last day of the session, with no expiry date.',
  'training.issue.needsComplete': 'Mark the session Completed to issue certificates.',
  'training.notice.issued': '{count} certificates issued.',
  'training.notice.removed': 'Deleted.',
  'training.course.count': '{count} courses',
  'training.course.add': 'Add course',
  'training.course.edit': 'Edit course',
  'training.course.remove': 'Delete course?',
  'training.course.title': 'Course name',
  'training.course.provider': 'Provider',
  'training.course.description': 'Description',
  'training.course.months': 'Certificate validity (months)',
  'training.course.monthsHint': 'Leave empty if the certificate does not expire.',
  'training.course.monthsValue': '{count} months',
  'training.course.noExpiry': 'No expiry',
  'training.course.usage': '{sessions} sessions · {certificates} certificates',
  'training.course.empty': 'No courses yet.',
  'training.certificate.count': '{count} certificates',
  'training.certificate.add': 'Add certificate',
  'training.certificate.edit': 'Edit certificate',
  'training.certificate.remove': 'Delete certificate?',
  'training.certificate.staff': 'Holder',
  'training.certificate.titleField': 'Certificate name',
  'training.certificate.no': 'Certificate no.',
  'training.certificate.issuer': 'Issued by',
  'training.certificate.issuedOn': 'Issue date',
  'training.certificate.expiresOn': 'Expiry date',
  'training.certificate.expiresHint': 'Leave empty if the certificate does not expire.',
  'training.certificate.search': 'Search staff or certificate',
  'training.certificate.empty': 'No certificates.',
  'training.state.valid': 'Valid',
  'training.state.expiring': 'Expiring soon',
  'training.state.expired': 'Expired',
  'training.state.noExpiry': 'No expiry',
  'training.daysLeft': '{count} days left',
  'training.daysAgo': 'Ended {count} days ago',
  'training.warnDays': 'Reminder (days)',
  'training.warnDays.note':
    'Active staff certificates ending within {count} days are counted on the bell for certificate managers and the holder. No email is sent.',
  'training.report.from': 'From',
  'training.report.to': 'To',
  'training.report.sessions': 'Sessions',
  'training.report.registered': 'Registered',
  'training.report.attended': 'Attended',
  'training.report.absent': 'Absent',
  'training.report.excused': 'Excused',
  'training.report.rate': 'Attendance rate',
  'training.report.rateNote':
    'Attended ÷ (attended + absent). Cancelled sessions are not counted.',
  'training.report.people': 'Staff trained',
  'training.report.certificates': 'Certificates of active staff',
  'training.report.empty': 'No sessions in this range.',
  'room.bookings.title': 'Room Bookings',
  'room.bookings.subtitle': 'The booking calendar for every room.',
  'room.rooms.title': 'Rooms',
  'room.rooms.subtitle': 'Meeting and training rooms that can be booked.',
  'room.count': '{count} rooms',
  'room.add': 'Add room',
  'room.edit': 'Edit room',
  'room.remove': 'Delete room?',
  'room.name': 'Room name',
  'room.location': 'Location',
  'room.locationNone': 'No location',
  'room.capacity': 'Capacity (people)',
  'room.facilities': 'Facilities',
  'room.facilitiesHint': 'For example: projector, whiteboard, video call',
  'room.active': 'Bookable',
  'room.inactive': 'Inactive',
  'room.upcoming': '{count} upcoming bookings',
  'room.empty': 'No rooms yet.',
  'room.noRooms': 'There are no bookable rooms yet.',
  'room.week.prev': 'Previous week',
  'room.week.next': 'Next week',
  'room.week.today': 'This week',
  'room.day.prev': 'Previous day',
  'room.day.next': 'Next day',
  'room.book': 'Book',
  'room.book.title': 'Book a room',
  'room.book.room': 'Room',
  'room.book.date': 'Date',
  'room.book.start': 'Start',
  'room.book.end': 'End',
  'room.book.purpose': 'Purpose',
  'room.book.attendees': 'Number of people',
  'room.book.for': 'Book for',
  'room.book.forHint': 'Leave empty to book in your own name.',
  'room.booking.cancel': 'Cancel booking',
  'room.booking.cancelTitle': 'Cancel this booking?',
  'room.booking.cancelReason': 'Reason (optional)',
  'room.booking.cancelled': 'Cancelled',
  'room.booking.showCancelled': 'Show cancelled bookings',
  'room.busy': 'Taken',
  'room.free': 'Free all day',
  'room.notice.booked': 'Booking saved.',
  'room.notice.cancelled': 'Booking cancelled.',
  'staff.filter.allDepartments': 'All departments',
  'staff.filter.allLocations': 'All locations',
  'staff.column.employeeNo': 'Staff No.',
  'staff.column.name': 'Name',
  'staff.column.department': 'Department',
  'staff.column.location': 'Location',
  'staff.column.biometrics': 'Biometrics',
  'staff.column.account': 'Account',
  'staff.status.cannotScan': 'Cannot scan',
  'staff.biometric.face.present': 'Face enrolled',
  'staff.biometric.face.absent': 'No face',
  'staff.biometric.fingerprint.present': 'Fingerprint enrolled',
  'staff.biometric.fingerprint.absent': 'No fingerprint',
  'staff.biometric.card.present': 'Card enrolled',
  'staff.biometric.card.absent': 'No card',
  'staff.biometric.pin.present': 'Door PIN stored',
  'staff.biometric.pin.absent': 'No door PIN',
  'staff.row.noAccount': 'none',
  'staff.row.edit': 'Update staff',
  'staff.row.deactivate': 'Deactivate and remove from terminals',
  'staff.row.reactivate': 'Reactivate through the update form',
  'staff.row.open': 'Open staff detail',
  'staff.detail.employeeNo': 'Staff no.',
  'staff.detail.department': 'Department',
  'staff.detail.location': 'Location',
  'staff.detail.faces': 'Faces enrolled',
  'staff.detail.fingerprints': 'Fingerprints enrolled',
  'staff.detail.cards': 'Cards enrolled',
  'staff.detail.doorPin': 'Door PIN',
  'staff.detail.account': 'Account',
  'staff.detail.appCheckIn': 'App check-in',
  'staff.detail.appCheckIn.allowed': 'Allowed',
  'staff.detail.appCheckIn.denied': 'No',
  'staff.detail.staffId': 'Staff ID',
  'staff.detail.blockedWarning':
    'This person has no face, fingerprint or card on the terminals, so they cannot scan at all — and nothing reports an error when they try. Enrol them under Staff › Face & Card Enrolment.',

  'staff.deactivate.title': 'Deactivate {name}?',
  'staff.deactivate.body': 'They will be removed from every terminal so they can no longer scan.',
  'staff.deactivate.kept': 'are kept',
  // `{emphasis}` carries the phrase above, already wrapped in a <strong>.
  'staff.deactivate.note':
    'Punches and attendance records {emphasis}. They are the evidence for pay already issued, so they are not removed along with access.',
  'staff.deactivate.submit': 'Deactivate',
  'staff.deactivate.error': 'Could not deactivate',
  // Counts the terminals that confirmed, so the claim cannot outrun what the units hold.
  'staff.deactivate.done': '{name} deactivated and removed from {count} terminals.',
  'staff.deactivate.partial':
    '{name} deactivated, but {count} terminals could not be reached: {devices}. The mapping has already been removed, so scans from those IDs will land in the review queue.',
  // The count-free form, for when no terminal has confirmed and there is no honest number.
  'staff.deactivate.done.recordOnly': '{name} deactivated.',
  // The one pending state with a security consequence: a leaver who can still open a door.
  'staff.deactivate.pending':
    '{count} terminals have not collected the removal command: {devices}. Each collects it on its next poll, so this person may still be able to open the door there until it does.',

  // ---------------------------------------------------------------------------
  // Staff detail screen
  // ---------------------------------------------------------------------------
  'staff.view.back.aria': 'Back to the staff directory',
  'staff.view.avatarAlt': 'Photo of {name}',
  'staff.view.edit': 'Update',
  'staff.view.deactivate': 'Deactivate',
  'staff.view.error.load': 'Could not load the staff detail',
  'staff.view.tabs.aria': 'Staff detail sections',
  'staff.view.tab.details': 'Details',
  'staff.view.tab.terminal': 'Terminal',
  'staff.view.tab.attendance': 'Attendance',
  'staff.view.tab.exceptions': 'Exceptions',
  'staff.view.tab.roster': 'Roster',
  'staff.view.tab.leave': 'Leave',
  'staff.view.tab.scans': 'Scan Log',
  'staff.view.tab.audit': 'Audit',

  'staff.view.details.title': 'Staff details',
  'staff.view.details.subtitle':
    'Shown only here. Edits go through the Update form, where the HR field boundary is already enforced.',
  'staff.view.managedByHr': 'Managed by HR',
  'staff.view.group.identity': 'Identity',
  'staff.view.group.contact': 'Contact',
  'staff.view.group.access': 'Access',
  'staff.view.group.notes': 'Notes',
  'staff.view.group.record': 'Record',
  'staff.view.employeeNo.hint':
    'The key between this system and every terminal and every attendance row. Cannot be changed after creation.',
  'staff.view.field.icNo': 'NRIC',
  'staff.view.field.position': 'Position',
  'staff.view.field.posting': 'Posting',
  'staff.view.field.dates': 'Dates',
  'staff.view.field.dates.hint':
    'The start date is a calendar date. The validity period is a timestamp written to the terminal.',
  'staff.view.field.hireDate': 'Start date',
  'staff.view.field.validFrom': 'Valid from',
  'staff.view.field.validTo': 'Valid to',
  'staff.view.field.workPattern': 'Work pattern',
  'staff.view.field.workPattern.hint':
    'Decides the scheduled hours when there is no roster row for that day.',
  'staff.view.field.contact': 'Contact',
  'staff.view.field.phone': 'Phone',
  'staff.view.field.email': 'Email',
  'staff.view.field.address': 'Address',
  'staff.view.field.address.hint': 'Free text — nothing in the system computes on it.',
  'staff.view.field.loginEmail': 'Login email',
  'staff.view.field.account.hint':
    'Most staff have no account. Attendance is recorded from the terminals, not from a login.',
  'staff.view.field.appCheckIn.hint':
    'App check-in only proves a token was held, not physical presence at a door. Granted per person.',
  'staff.view.field.recordDates': 'Database record',
  'staff.view.field.updatedAt': 'Updated',
  'staff.view.pin.set': 'PIN stored',
  'staff.view.pin.unset': 'No PIN',
  /*
   * The statutory reference stays. `s.60I` of the Employment Act 1955 is what an HR officer would
   * quote in a dispute, and translating the citation would make it unfindable.
   */
  'staff.view.field.basicSalary': 'Monthly salary',
  'staff.view.field.basicSalary.hint':
    'The overtime hourly rate is derived from it — monthly salary ÷ 26 ÷ 8, per s.60I of the Employment Act 1955. That rate is frozen onto an application when it is submitted, so a later pay rise does not change a claim already decided.',
  'staff.view.field.basicSalary.monthly': 'Per month',
  'staff.view.field.basicSalary.hourly': 'Per hour (derived)',

  'staff.view.field.lindungStatus': 'Status',
  'staff.lindung.participating': 'Participating',
  'staff.lindung.optedOut': 'Opted out',
  'staff.lindung.otherEmployer': 'Deducted by another employer',
  'staff.view.field.personal': 'Personal details',
  'staff.view.field.personal.hint':
    'The date of birth is confirmed by an administrator, not read automatically from the NRIC.',
  'staff.view.group.payroll': 'Pay and statutory',
  'staff.view.field.household': 'Household',
  'staff.view.field.household.hint':
    'For PCB: marital status, whether the spouse works, and the number of children.',
  'staff.view.field.statutory': 'Statutory numbers',
  'staff.view.field.bank': 'Bank account',
  'staff.view.field.bank.hint':
    'The number is stored encrypted and shown masked. Each time the full number is viewed, it is recorded in the audit log.',
  'staff.view.bank.show': 'Show',
  'staff.view.bank.hide': 'Hide',
  'staff.view.bank.error': 'Could not read the account number',
  'staff.citizenship.citizen': 'Citizen',
  'staff.citizenship.pr': 'Permanent resident (PR)',
  'staff.citizenship.foreign': 'Non-citizen',
  'staff.marital.single': 'Single',
  'staff.marital.married': 'Married',
  'staff.marital.divorced': 'Divorced',
  'staff.marital.widowed': 'Widowed',

  'staff.view.terminal.title': 'Terminals and biometrics',
  'staff.view.terminal.subtitle':
    'The credentials this person scans with, and the ID they carry at each door.',
  'staff.view.terminal.refresh': 'Re-read from the terminals',
  'staff.view.terminal.refreshed':
    'Re-read from the terminals: {face} faces, {fingerprint} fingerprints, {card} cards.',
  'staff.view.terminal.refresh.error': 'Could not re-read the credential counts',
  'staff.view.terminal.group.credentials': 'Credentials',
  'staff.view.terminal.counts': 'FACE {face} · FINGERPRINT {fingerprint} · CARD {card}',
  'staff.view.terminal.face': 'Face enrolled',
  'staff.view.terminal.face.hint':
    'The picture is stored on the terminal, not on this server. Showing it here is a round trip to the unit.',
  // The avatar/biometric distinction, stated where somebody might confuse the two.
  'staff.view.terminal.face.present':
    'Re-read from the terminal. This is not the avatar — the avatar is the picture beside the name on screen, and changing it does not re-enrol a face.',
  'staff.view.terminal.face.absent':
    'No face enrolled. Enrol one under Staff › Face & Card Enrolment — the terminal has to know this person first.',
  'staff.view.terminal.credentialCounts': 'Credential counts',
  'staff.view.terminal.group.identities': 'Per-terminal identities',
  'staff.view.terminal.group.identities.subtitle':
    'A different ID on each terminal is normal. This mapping is the only link between a scan and this person — a wrong row credits somebody else’s attendance to them with no error anywhere.',
  'staff.view.terminal.identity.detail': 'ID on terminal {employeeNo} · {face} faces',
  'staff.view.terminal.identity.noFace': 'not enrolled',
  'staff.view.terminal.unconfirmed': 'Not confirmed',
  'staff.view.terminal.noTerminals':
    'This person is not assigned to any terminal, so they cannot scan anywhere. Assign terminals through the Update form.',
  'staff.view.terminal.resync': 'Push again to the terminals',
  'staff.view.terminal.resync.hint':
    'Resends the name, validity period and door PIN to terminals already assigned. It cannot add a new terminal, and it does not send a face.',
  'staff.view.terminal.resynced': 'Pushed again to {count} terminals.',
  'staff.view.terminal.resynced.partial': 'Pushed to {count} terminals, some failed: {failed}',
  // A re-push reading as "corrected" is the failure: a queued unit still holds the old values.
  // "Not collected", not "not confirmed" — the badge on this same tab means a confirmed pairing.
  'staff.view.terminal.resynced.pending':
    '{count} terminals have not collected this command: {devices}. Each collects it on its next poll, and until then those units still hold the old values.',
  'staff.view.terminal.resync.error': 'Could not push again',

  'staff.view.attendance.count': '{count} days recorded',
  'staff.view.attendance.subtitle':
    'Work days as the engine computed them. Every row can be rebuilt from the raw scan log.',
  'staff.view.attendance.empty':
    'No records for this month. Run a recompute if scans have already arrived.',

  'staff.view.exceptions.count': '{count} exceptions',
  'staff.view.exceptions.subtitle':
    'Things the engine could not resolve on its own for this person.',
  'staff.view.exceptions.empty': 'No exceptions for this staff member.',

  'staff.view.roster.count': '{count} days scheduled',
  'staff.view.roster.subtitle':
    'What was scheduled, as distinct from what happened. A scheduled day with no scan becomes an absence; a scan on a rest day becomes an exception.',
  'staff.view.roster.error': 'Could not load the roster',
  'staff.view.roster.note':
    'A day with no row here is not a rest day — it is not scheduled at all, and the engine falls back to the work pattern for that day.',
  'staff.view.roster.note.pattern':
    'A day with no row here is not a rest day — it is not scheduled at all, and the engine falls back to the work pattern “{pattern}” for that day.',
  'staff.view.roster.column.type': 'Type',
  'staff.view.roster.column.notes': 'Notes',
  'staff.view.roster.empty': 'No roster rows for this month.',

  'staff.view.leave.title': 'Leave',
  'staff.view.leave.subtitle': 'The annual balance and every application filed.',
  'staff.view.leave.error': 'Could not load leave data',
  'staff.view.leave.year': 'Year',
  'staff.view.leave.group.balance': '{year} balance',
  'staff.view.leave.group.balance.subtitle':
    'Days still awaiting a decision count against the balance — otherwise several separate applications could each pass review and together exceed the entitlement.',
  'staff.view.leave.balanceLine': 'entitled {entitlement} · taken {taken} · pending {pending}',
  'staff.view.leave.unlimited': 'no limit',
  'staff.view.leave.unpaid': 'Unpaid — the balance is not the control',
  'staff.view.leave.noStartDate': 'Not prorated: no start date',
  'staff.view.leave.noTypes': 'No active leave types.',
  'staff.view.leave.requests.count': '{count} applications',
  'staff.view.leave.group.requests.subtitle':
    'Only charged days are written to the roster. Rest days and public holidays inside the range are skipped, so the balance and the monthly report agree.',
  'staff.view.leave.column.days': 'Days',
  'staff.view.leave.column.type': 'Type',
  'staff.view.leave.column.reason': 'Reason',
  'staff.view.leave.empty': 'No leave applications for this staff member.',

  'staff.view.scans.count': '{count} scans',
  'staff.view.scans.subtitle':
    'What the terminals reported about this person, and what became of it. The rows with no punch are what you look for when a day is missing.',
  'staff.view.scans.error': 'Could not load the scan log',
  'staff.view.scans.matchedOn': 'Matched on ID',
  'staff.view.scans.matchedOn.hint':
    'The terminal’s local ID, not the Staff No. Filtering by Staff No. would miss every scan from a terminal where this person carries a different number.',
  'staff.view.scans.truncated':
    'Capped at the {limit} most recent rows, so this is not the whole month. Narrow the range to see earlier ones.',
  'staff.view.scans.column.at': 'Time',
  'staff.view.scans.column.outcome': 'Outcome',
  'staff.view.scans.noPunch': 'NO PUNCH',
  'staff.view.scans.empty': 'No scans for this month.',

  'staff.view.audit.count': '{count} changes',
  'staff.view.audit.subtitle':
    'Who changed what about this person, and when. Only fields that actually changed are recorded.',
  'staff.view.audit.error': 'Could not load the audit trail',
  'staff.view.audit.column.when': 'When',
  'staff.view.audit.column.actor': 'By',
  'staff.view.audit.column.action': 'Action',
  'staff.view.audit.column.changes': 'Changes',
  'staff.view.audit.empty': 'No changes recorded for this staff member.',

  // ---------------------------------------------------------------------------
  // Staff form
  // ---------------------------------------------------------------------------
  'staffForm.title.edit': 'Update staff',
  'staffForm.title.reactivate': 'Reactivate staff',
  'staffForm.submit.reactivate': 'Reactivate',
  'staffForm.title.create': 'Add staff',
  'staffForm.description': 'The staff record and the terminals they can scan at.',
  'staffForm.error.load': 'Could not load',
  'staffForm.error.save': 'Could not save',
  'staffForm.employeeNo': 'Staff No.',
  'staffForm.employeeNo.locked':
    'Cannot be changed — it is the key to the terminals and to the attendance history',
  'staffForm.employeeNo.hint': 'Maximum {max} characters (terminal limit)',
  // States what the save will do, not a rule to obey: the staff number is meant to be corrected
  // here, and the enrolment stays under the identifier the terminal holds either way.
  'staffForm.employeeNo.fromTerminal':
    'The enrolment on {device} stays under the identifier {id} that terminal holds, whatever number is typed here. Change it to the real staff number if you need to.',
  'staffForm.fullName': 'Full Name',
  'staffForm.icNo': 'NRIC',
  'staffForm.phone': 'Phone',
  'staffForm.email': 'Email',
  'staffForm.doorPin': 'Door PIN',
  'staffForm.doorPin.hint':
    '{min}–{max} digits. Do not reuse an account password — the terminal stores the PIN in clear text.',
  'staffForm.department': 'Department',
  'staffForm.location': 'Location',
  'staffForm.reportsTo': 'Reports to',
  'staffForm.reportsTo.hint': 'Direct manager for the organisation chart. A choice that makes a loop is refused.',
  'staffForm.reportsTo.search': 'Search the manager\'s name or staff no.',
  'staffForm.none': 'None',
  'staffForm.active': 'Active',
  'staffForm.active.hint':
    'Active staff are written to the terminals chosen above. Inactive staff are on no terminal at all.',
  'staffForm.active.removing':
    'When saved, this person is removed from every terminal and can no longer open a door.',
  'staffForm.devices.inactive':
    'Inactive staff are written to no terminal. Tick “Active” to choose terminals.',
  'staffForm.devices': 'Terminals',
  'staffForm.devices.hint':
    'Staff can only scan at the terminals selected here. Each unit stores a limited number of faces, so spread people across terminals.',
  'staffForm.devices.none': 'No terminals registered.',
  'staffForm.sync.heading': 'Enrolment result',
  'staffForm.sync.ok': 'succeeded',
  // What makes a queued write confirm, read beside the rows that are waiting. Unreachable when
  // every row is queued, because that save closes the dialog — the hand-off sentence carries it.
  'staffForm.sync.pending.note':
    'The terminals that are waiting already have their command, held here. On a dial-out protocol the unit collects its own work, so it only holds this person after its next poll — there is nothing to retry from this screen. Until then they cannot scan there.',
  'staffForm.saved': '{name} saved.',
  'staffForm.saved.enrolled': '{name} saved and enrolled on {count} terminals.',
  // A full sentence joined to the one above, because it is only sometimes true.
  'staffForm.saved.pending':
    '{count} terminals have not collected this command: {devices}. Each collects it on its next poll, and this person cannot scan there until it does.',
  'staffForm.submit.create': 'Add',
  'staffForm.error.employeeNo.required': 'Staff No. is required',
  'staffForm.error.maxChars': 'Maximum {max} characters',
  'staffForm.error.employeeNo.charset': 'Letters, numbers, dots and hyphens only',
  'staffForm.error.fullName.required': 'Name is required',
  'staffForm.error.email': 'Invalid email address',
  'staffForm.error.pin.digits': 'The PIN must be digits',
  'staffForm.error.pin.min': 'Minimum {min} digits',
  'staffForm.error.pin.max': 'Maximum {max} digits',
  'staffForm.basicSalary': 'Monthly Salary (RM)',
  'staffForm.basicSalary.hint':
    'The overtime hourly rate is derived from it. Leave blank if no salary is recorded — overtime applications will be refused until it is filled in.',
  'staffForm.lindungStatus': 'LINDUNG 24 Jam',
  'staffForm.lindungStatus.hint.participating':
    'Deducted every month at the current rate. The default for every employee.',
  'staffForm.lindungStatus.hint.optedOut':
    'A local employee who opted out on the Lindung Faedah portal. June 2026 wages are still deducted.',
  'staffForm.lindungStatus.hint.otherEmployer': 'Another employer deducts this contribution, not us.',
  'staffForm.lindungStatusFrom': 'Effective from',
  'staffForm.lindungStatusFrom.hint.optedOut':
    'Leave blank for July 2026. Months before this date are still deducted.',
  'staffForm.lindungStatusFrom.hint.otherEmployer':
    'Leave blank if from the start. Months before this date are deducted here.',
  'staffForm.notRecorded': 'Not recorded',
  'staffForm.yes': 'Yes',
  'staffForm.no': 'No',
  'staffForm.dateOfBirth': 'Date of birth',
  'staffForm.dateOfBirth.hint':
    'Entered by an administrator. Not taken automatically from the NRIC.',
  'staffForm.dateOfBirth.suggest': 'From the NRIC: {date}.',
  'staffForm.dateOfBirth.use': 'Use this date',
  'staffForm.citizenship': 'Citizenship',
  'staffForm.citizenship.hint': 'Non-citizens must contribute to LINDUNG 24 Jam.',
  'staffForm.lindungStatus.hint.foreign':
    'Non-citizens are always deducted. Opting out does not apply.',
  'staffForm.payroll': 'Pay and statutory',
  'staffForm.payroll.hint':
    'Only roles with the Monthly Salary permission can see and change this section.',
  'staffForm.maritalStatus': 'Marital status',
  'staffForm.spouseWorking': 'Spouse working',
  'staffForm.childrenCount': 'Number of children',
  'staffForm.epfNo': 'EPF No.',
  'staffForm.socsoNo': 'SOCSO No.',
  'staffForm.socsoNo.hint': 'Usually the same as the NRIC.',
  'staffForm.taxNo': 'Income tax No.',
  'staffForm.taxNo.hint': 'For example: SG 1234567890',
  'staffForm.bankName': 'Bank name',
  'staffForm.bankAccount': 'Bank account No.',
  'staffForm.bankAccount.hint': 'Stored encrypted. Spaces and hyphens are removed.',
  'staffForm.bankAccount.stored': 'Saved: {masked}. Leave blank to keep it.',
  'staffForm.bankAccount.clear': 'Remove',
  'staffForm.bankAccount.willClear': 'The number will be removed when you save.',
  'staffForm.bankAccount.keep': 'Cancel',
  'staffForm.error.childrenCount': 'A whole number from 0 to 30',
  'staffForm.error.statutoryNo': 'Letters, numbers, spaces and hyphens only, maximum 20 characters',
  'staffForm.error.bankAccount': 'The account number must be 6 to 20 digits',
  'staffForm.error.lindungForeign':
    'Non-citizens must contribute. Choose Participating or Deducted by another employer.',
  'staffForm.error.basicSalary': 'Salary must be a positive number, maximum 1,000,000',
};

/** Batch 3b: biometric enrolment, terminal ID mapping, bulk import. */
export const EN_LABELS_ENROLMENT: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Biometric enrolment
  // ---------------------------------------------------------------------------
  'biometrics.title': 'Face & Card Enrolment',
  'biometrics.subtitle':
    'Face pictures are stored on the terminals, not in this database. Each terminal matches faces locally.',
  'biometrics.count.missing': '{count} staff cannot scan yet',
  'biometrics.count.all': '{count} staff',
  'biometrics.count.enrolled': '{count} staff already have biometrics',
  'biometrics.limits':
    'Terminal limits: JPEG, maximum {maxKb} KB, minimum {minPixels}×{minPixels} pixels. Pictures are cropped and compressed automatically.',
  'biometrics.error.load': 'Could not load the list',
  'biometrics.empty.missing': 'Every staff member already has biometrics. Nothing to enrol.',
  'biometrics.empty.all': 'No staff match.',
  'biometrics.chip.missing': 'No biometrics yet',
  'biometrics.chip.enrolled': 'Face enrolled',
  'biometrics.column.face': 'Face',
  'biometrics.column.canScan': 'Can scan',
  'biometrics.face.enrolled': 'Enrolled',
  'biometrics.face.none': 'None',
  'biometrics.canScan.yes': 'Can scan',
  'biometrics.canScan.no': 'Cannot scan',
  'biometrics.row.replace': 'Replace face',
  'biometrics.row.enrol': 'Enrol face',
  'biometrics.row.remove': 'Remove face from terminals',
  'biometrics.remove.title': 'Remove {name}’s face?',
  'biometrics.remove.description': 'The face is removed from every terminal this person is enrolled on.',
  'biometrics.remove.otherCredentials':
    'This person can still scan with the fingerprint or card already enrolled.',
  'biometrics.remove.lastCredential':
    'The face is this person’s only credential on the terminals, so afterwards they cannot scan at all until enrolled again — and the terminal will report no error.',
  'biometrics.row.expand': 'biometric detail',
  'biometrics.row.faceAlt': 'Face enrolled for {name}',
  'biometrics.detail.active': 'Active',
  'biometrics.detail.active.yes': 'Yes',
  'biometrics.detail.active.no': 'No',
  /*
   * The last clause is the whole point: the failure is silent. A scan simply never arrives, so
   * nobody looks for it.
   */
  'biometrics.detail.blockedWarning':
    'No face, fingerprint or card on the terminals. This person cannot scan at all, and the terminal reports no error when they try — their scans just never arrive.',
  'biometrics.dialog.description': '{name} · Staff No. {employeeNo}',
  'biometrics.dialog.current': 'The current face, read straight from the terminal.',
  'biometrics.dialog.remove': 'Remove',
  'biometrics.dialog.pick': 'Choose a picture',
  'biometrics.dialog.pick.hint':
    'Front-facing, one person only. The picture is cropped and compressed automatically to meet the terminal limits.',
  'biometrics.dialog.previewAlt': 'Preview of the picture that will be sent to the terminal',
  'biometrics.dialog.size': 'Size',
  'biometrics.dialog.dimensions': 'Dimensions',
  'biometrics.dialog.quality': 'Quality',
  'biometrics.dialog.zoom': 'Tighten the crop',
  'biometrics.dialog.submit': 'Enrol to the terminals',
  'biometrics.dialog.submit.pending': 'Sending…',
  'biometrics.dialog.sending': 'Sending to every terminal this person is assigned to.',
  'biometrics.error.image': 'The picture could not be processed',
  'biometrics.error.compress': 'Could not compress',
  'biometrics.error.send': 'Could not send',
  'biometrics.error.remove': 'Could not remove',
  'biometrics.error.status': 'Failed ({status})',
  'biometrics.done.enrolled': '{name}’s face enrolled on {count} terminals.',
  'biometrics.done.removed': '{name}’s face removed from {count} terminals.',
  // The highest-stakes pending state: a face is what somebody scans with.
  'biometrics.done.pending':
    '{count} terminals have not collected this picture: {devices}. Each collects it on its next poll, and this person cannot scan by face there until it does.',
  // The same wait, the opposite consequence: the template still matches until the delete lands.
  'biometrics.done.removed.pending':
    '{count} terminals have not collected the removal command: {devices}. Each collects it on its next poll, so the face is still matched there until it does.',

  // ---------------------------------------------------------------------------
  // Terminal ID mapping
  // ---------------------------------------------------------------------------
  'mapping.title': 'Terminal ID Mapping',
  'mapping.subtitle':
    'A terminal only reports its own number, not a face. This mapping is the only link between a scan and a person.',
  'mapping.tabs.aria': 'Mapping queues',
  'mapping.tab.unmapped': 'Not Mapped',
  'mapping.tab.unconfirmed': 'Not Confirmed',
  'mapping.tab.import': 'Read From Terminal',
  'mapping.error.load': 'Could not load data',

  'mapping.import.count': '{count} terminals',
  'mapping.import.subtitle':
    'For terminals already filled in by another tool, or by hand at the keypad.',
  'mapping.import.search': 'Search terminal, address or location…',
  'mapping.import.viaConnector': 'via connector',
  'mapping.import.action': 'Read the user list',
  'mapping.import.dialog.title': 'Read the user list on {device}',
  'mapping.import.dialog.description': 'The list is read from the terminal; nothing is written to it.',
  'mapping.import.dialog.submit': 'Read the list',
  'mapping.import.dialog.pending': 'Reading…',
  'mapping.import.unconfirmed': 'not confirmed',
  // `{emphasis}` carries the phrase above, already wrapped in a <strong>.
  'mapping.import.note':
    'An ID that matches a Staff No. exactly is matched automatically but stays {emphasis} — an exact number match is strong evidence, not proof.',
  'mapping.import.noDevices': 'No terminals registered.',
  'mapping.import.error': 'Import failed',
  'mapping.import.done':
    '{device}: {users} users read — {auto} matched automatically, {existing} already mapped, {review} need review.',

  'mapping.unmapped.none': 'Every terminal ID is mapped',
  'mapping.unmapped.count': '{count} IDs not mapped',
  'mapping.unmapped.subtitle':
    'Every ID here is somebody who scanned and whose attendance was recorded nowhere.',
  'mapping.unmapped.lostScans':
    '{scans} scans from {ids} IDs have been lost. Their attendance is not recorded — map those IDs and the history will be regenerated.',
  'mapping.unmapped.search': 'Search the ID or the name on the terminal…',
  'mapping.unmapped.empty': 'Every terminal ID is mapped to somebody.',
  'mapping.column.terminal': 'Terminal',
  'mapping.column.terminalId': 'ID on the terminal',
  'mapping.column.terminalName': 'Name on the terminal',
  'mapping.column.biometrics': 'Biometrics',
  'mapping.column.lostScans': 'Lost scans',
  'mapping.column.matchedTo': 'Matched to',
  'mapping.column.matchedAt': 'Matched at',
  'mapping.column.mapped': 'Mapped',
  'mapping.column.unconfirmed': 'Not confirmed',
  'mapping.column.unmapped': 'Not mapped',
  'mapping.row.noName': 'none',
  'mapping.row.lost': '{count} lost',
  'mapping.row.map': 'Map to a staff member',
  'mapping.row.dismiss': 'Dismiss this ID',
  'mapping.row.expand': 'ID detail',
  'mapping.detail.firstSeen': 'First seen',
  'mapping.detail.lastSeen': 'Last seen',
  'mapping.detail.heldScans': 'Held scans',
  'mapping.detail.face': 'Face',
  'mapping.detail.fingerprint': 'Fingerprint',
  'mapping.detail.card': 'Card',
  /*
   * Two reasons, and both are needed: the name is editable at the keypad, and names are not unique
   * across five thousand people. The consequence sentence is what stops somebody matching on it.
   */
  'mapping.detail.nameWarning':
    'The name on the terminal is not used for matching. It can be edited at the keypad, and names are not unique across 5000 people — one wrong row credits somebody’s attendance to another person with no error raised anywhere.',

  'mapping.unconfirmed.none': 'No mappings awaiting confirmation',
  'mapping.unconfirmed.count': '{count} mappings awaiting confirmation',
  'mapping.unconfirmed.subtitle':
    'Matched because the terminal ID equals the Staff No. exactly. That is strong evidence, not proof.',
  'mapping.unconfirmed.empty': 'No mappings awaiting confirmation.',
  'mapping.unconfirmed.search': 'Search the ID, name or Staff No.…',
  'mapping.unconfirmed.confirm': 'Confirm this mapping',
  'mapping.unconfirmed.error': 'Confirmation failed',
  'mapping.unconfirmed.warning':
    'Only confirm after establishing that it is the right person. Once confirmed, missed past scans are regenerated into punches — so a wrong mapping writes somebody else’s attendance history.',

  'mapping.confirm.title': 'Confirm the mapping of ID {employeeNo}',
  'mapping.confirm.description': '{device} · matched to {name} ({staffNo})',
  'mapping.confirm.submit': 'Confirm',
  'mapping.remap.action': 'Map to someone else',
  'mapping.remap.description': '{device} · ID {employeeNo} · currently matched to {name}',
  'mapping.remap.note':
    '{name} keeps the punches already recorded through this match. Only later scans, and past scans not yet turned into punches, are credited to the new choice.',
  'mapping.remap.unchanged': 'This is the person already matched',
  'mapping.remap.submit': 'Remap',
  'mapping.remap.done': 'ID {employeeNo} is now mapped to {name}. {note}',
  'mapping.dismiss.title': 'Dismiss ID {employeeNo}',
  'mapping.dismiss.note':
    'This ID stays on the terminal and can still scan. It is only hidden from this list, and later scans will not bring it back.',
  'mapping.dismiss.note.scanning':
    'This ID has scanned {count} times, so it is probably somebody whose attendance is being lost. It stays on the terminal; dismissing only hides it, and later scans will not bring it back.',
  'mapping.dismiss.submit': 'Dismiss',
  'mapping.dismiss.done': 'ID {employeeNo} on {device} dismissed.',
  'mapping.dismiss.error': 'Could not dismiss the ID',
  'mapping.dialog.title': 'Map a terminal ID',
  'mapping.dialog.description': '{device} · ID {employeeNo}',
  'mapping.dialog.description.named':
    '{device} · ID {employeeNo} · name on the terminal “{name}”',
  'mapping.dialog.pickHint':
    'Active staff only, by name, Staff No. or NRIC. The name on the terminal is only where the search starts.',
  'mapping.dialog.pickFirst': 'Choose a staff member first',
  'mapping.dialog.clash.reason': 'This person already holds another ID on this terminal',
  'mapping.dialog.clash.note':
    '{name} already holds ID {employeeNo} on this terminal. One person cannot hold two IDs on one terminal — their attendance would be split between both.',
  'mapping.dialog.note':
    'Mapping this ID regenerates punches for missed past scans, so the attendance history is restored too.',
  'mapping.dialog.submit': 'Map',
  'mapping.dialog.error': 'Mapping failed',
  'mapping.dialog.done': '{name} mapped to ID {employeeNo}. {note}',
  'mapping.confirmed.backfilled':
    '{count} past scans have been regenerated. Run an attendance recompute for the affected date range.',
  'mapping.confirmed.nothingToBackfill': 'No past scans to regenerate.',
  'mapping.unconfirmed.done': 'Mapping of ID {employeeNo} to {name} confirmed. {note}',

  // ---------------------------------------------------------------------------
  // Bulk import
  // ---------------------------------------------------------------------------
  'import.title': 'Bulk Import',
  'import.subtitle':
    'Create staff records from a CSV file. The preview validates every row before anything is written.',
  'import.step1': '1. Upload the file',
  /*
   * These are the header spellings the parser actually accepts, not a loose description.
   *
   * `COLUMN_ALIASES` in `apps/server/src/staff/import.ts` was Malay-first and knew `employeeno` but
   * not `Staff No.`; the English aliases were added so this sentence is true. If a name here changes,
   * that map has to change with it.
   */
  'import.step1.columns':
    'Recognised columns: Staff No., Name, NRIC, Phone, Email, Department, Location, PIN, Date of Birth, Citizenship. With the Monthly Salary permission also: Salary, Marital Status, Spouse Working, Number of Children, EPF No., SOCSO No., Tax No., Bank, Account No. Only Staff No. and Name are required.',
  'import.pick': 'Choose a CSV file',
  'import.template': 'Download the template',
  // The example name is a real Malaysian naming pattern and stays as it is.
  'import.commas':
    'Names containing a comma need quoting. This parser handles them because Malaysian names often contain one — “Ali bin Abu, Dr” would break under a plain separator.',
  'import.error.read': 'Could not read the file',
  'import.error.status': 'Failed ({status})',
  'import.error.start': 'Could not start the import',

  'import.preview.count': '{count} lines read',
  'import.preview.subtitle':
    'Nothing is written at this stage. The line numbers match what Excel shows.',
  'import.preview.search': 'Search Staff No. or name…',
  'import.preview.empty': 'No lines match.',
  'import.state.create': 'To be created',
  'import.state.existing': 'Already exists',
  'import.state.problem': 'Error',
  'import.column.line': 'Line',
  'import.problem': '{field}: {message}',
  // The column names as `import.step1.columns` lists them, which are spellings the parser accepts.
  'import.field.employeeNo': 'Staff No.',
  'import.field.fullName': 'Name',
  'import.field.icNo': 'NRIC',
  'import.field.phone': 'Phone',
  'import.field.email': 'Email',
  'import.field.department': 'Department',
  'import.field.location': 'Location',
  'import.field.doorPin': 'PIN',
  'import.field.basicSalary': 'Salary',
  'import.field.dateOfBirth': 'Date of Birth',
  'import.field.citizenship': 'Citizenship',
  'import.field.maritalStatus': 'Marital Status',
  'import.field.spouseWorking': 'Spouse Working',
  'import.field.childrenCount': 'Number of Children',
  'import.field.epfNo': 'EPF No.',
  'import.field.socsoNo': 'SOCSO No.',
  'import.field.taxNo': 'Tax No.',
  'import.field.bankName': 'Bank',
  'import.field.bankAccount': 'Account No.',
  'import.field.header': 'Header row',
  'import.field.row': 'Line',
  'import.newRefs': 'The following departments and locations will be created automatically:',
  'import.newRefs.departments': 'Departments: {names}',
  'import.newRefs.locations': 'Locations: {names}',

  'import.step2': '2. Choose terminals and start',
  'import.step2.subtitle':
    'Can be skipped. Staff will be created in the directory but cannot scan until they are assigned to a terminal and have a face enrolled.',
  'import.devices': 'Enrol to terminals',
  'import.commit': 'Import {count} staff',
  'import.commit.hint': 'Staff are created in the directory, then sent to the terminals chosen.',
  'import.commit.hint.existing': '{count} lines already in the directory are skipped, not overwritten.',
  'import.blocked.problems': '{count} lines still have errors. Fix them in the file and upload it again.',
  'import.allExisting': 'Every row in the file already exists in the directory.',

  'import.step3': '3. Progress',
  'import.step3.subtitle':
    'The import runs in the background and is safe to repeat — existing rows are skipped, not overwritten.',
  'import.status.running': 'Running',
  'import.status.done': 'Finished',
  'import.status.failed': 'Failed',
  'import.progress.aria': 'Import progress',
  'import.stat.created': 'Created',
  'import.stat.skipped': 'Skipped',
  'import.stat.pushed': 'To terminals',
  // What the counter counts, which is not what its label implies. See the registry.
  'import.stat.pushed.hint':
    'Writes that were recorded. A terminal that collects its own commands only holds the person after its next poll, so this is not a count of terminals that have confirmed.',
  'import.stat.pushFailed': 'Failed to terminals',
  'import.failures.count': '{count} terminal deliveries failed',
  'import.failures.column.terminal': 'Terminal',
  'import.failures.column.error': 'Error',
  'import.failures.hint':
    'Use the resync button on the staff record once the terminal can be reached.',
  'import.done':
    'Import finished. Next step: enrol faces on the Face & Card Enrolment screen — the staff created cannot scan until then.',
};

/**
 * Batch 3c: reading a terminal's own user list.
 *
 * Its own export rather than part of the mapping batch above, so whoever translates the terminal
 * tab is not reading past the bulk-import wording to find it.
 */
export const EN_LABELS_TERMINAL_ROSTER: Partial<Record<LabelKey, string>> = {
  'terminalRoster.unavailable.protocol':
    'The {protocol} protocol cannot be asked for its user list. That terminal reports to us and we cannot ask it anything, so there is no list to read — not an empty one.',
  'terminalRoster.unavailable.connector':
    'This terminal is reached through a site connector, which carries commands and does not answer reads. Its user list cannot be read from here.',
  'terminalRoster.unavailable.noDriver':
    'There is no driver for this terminal’s protocol, so its user list cannot be read.',
  'terminalRoster.pull.busy': 'A read of this terminal is already running.',

  /*
   * The directory's tab strip, which is `staff.*` in the registry and sits here anyway.
   *
   * The strip exists because of this tab, so whoever translates the tab should read its name in the
   * same place. Which export a key sits in is a convenience for the translator; the registry key is
   * what binds it.
   */
  'staff.tabs.aria': 'Staff directory sections',
  'staff.tab.directory': 'Directory',
  'staff.tab.terminal': 'From Terminal',

  'terminalRoster.subtitle':
    'Who the terminal holds in its own user list, read at one moment in time. This is a terminal reading, not a staff record — it is replaced whole by the next read, and nothing here becomes staff until somebody accepts it.',

  'terminalRoster.device.count': '{count} terminals',
  'terminalRoster.device.subtitle':
    'Read one terminal, then review its list. Reading writes nothing to the terminal and creates nobody.',
  'terminalRoster.device.search': 'Search terminal, address or location…',
  'terminalRoster.device.empty': 'No active terminals registered.',

  'terminalRoster.column.readAt': 'Read at',
  'terminalRoster.column.people': 'In the list',
  'terminalRoster.never': 'Not read yet',

  'terminalRoster.row.pull': 'Read the terminal’s user list',
  'terminalRoster.row.open': 'Open the list that was read',

  'terminalRoster.status.pending': 'Reading',
  'terminalRoster.status.succeeded': 'Read',
  'terminalRoster.status.failed': 'Read failed',
  'terminalRoster.failed.reason': 'The last read failed: {error}',

  'terminalRoster.people.count': '{count} people in the {device} list',
  'terminalRoster.people.subtitle':
    'Read {when}. Names come from the terminal and can be edited at the keypad — they are a search hint, not a match.',
  'terminalRoster.people.empty': 'This terminal reported an empty user list.',
  'terminalRoster.empty': 'This terminal has never been read.',
  'terminalRoster.back': 'Back to the terminal list',

  'terminalRoster.chip.unmatched': 'Not yet mapped',
  'terminalRoster.chip.matched': 'Already mapped',

  'terminalRoster.row.accept': 'Map to a staff record that already exists',
  'terminalRoster.row.createStaff': 'Open a new staff form — nothing is saved until you submit',
  'terminalRoster.row.alreadyMapped': 'Already mapped to {name}',

  'terminalRoster.pull.title': 'Read the {device} user list',
  'terminalRoster.pull.note':
    'The read runs in the background: a full unit holds up to 1500 people, and reading it over the hospital link takes longer than any browser request can wait for. You can close this page — the read carries on.',
  'terminalRoster.pull.supersedes':
    'This read {emphasis} the previous reading for this terminal. Mappings already accepted are unaffected — they stay in Terminal ID Mapping.',
  'terminalRoster.pull.supersedes.emphasis': 'replaces entirely',
  'terminalRoster.pull.started': 'The {device} read is running. It appears here once it finishes.',
  'terminalRoster.pull.error': 'The read could not be started',
};

/** Batch 4a: shifts and working-hour patterns, leave applications and leave types. */
export const EN_LABELS_SCHEDULE: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Working-hour patterns
  // ---------------------------------------------------------------------------
  'shifts.title': 'Shifts',
  'shifts.subtitle':
    'A working-hour pattern decides when somebody is supposed to be at work. A shift gives that pattern a code to use on the calendar.',
  'shifts.tabs.aria': 'Schedule definitions',
  'shifts.tab.patterns': 'Working-Hour Patterns',
  'shifts.tab.shifts': 'Shifts',

  'shifts.pattern.count': '{count} working-hour patterns',
  'shifts.pattern.subtitle':
    '{overnight} cross midnight. Each pattern can hold several time blocks — needed for split shifts.',
  'shifts.pattern.add': 'Add Pattern',
  'shifts.pattern.search': 'Search pattern name…',
  'shifts.pattern.empty': 'No working-hour patterns yet.',
  'shifts.pattern.error.load': 'Could not load patterns',
  'shifts.pattern.removed': 'Pattern “{name}” removed.',
  'shifts.pattern.saved': 'Pattern “{name}” saved.',
  'shifts.pattern.column.name': 'Name',
  'shifts.pattern.column.kind': 'Kind',
  'shifts.pattern.column.blocks': 'Time blocks',
  'shifts.pattern.column.dailyHours': 'Hours per day',
  'shifts.pattern.column.staff': 'Staff',
  'shifts.pattern.column.shifts': 'Shifts',
  'shifts.pattern.overnight': 'overnight',
  'shifts.pattern.row.edit': 'Update pattern',
  'shifts.pattern.row.remove': 'Remove pattern',
  'shifts.pattern.row.locked': '{staff} staff and {shifts} shifts still reference it',
  'shifts.pattern.row.expand': 'pattern detail',

  'shifts.block.column.block': 'Block',
  'shifts.block.column.start': 'Start',
  'shifts.block.column.end': 'End',
  'shifts.block.column.break': 'Break',
  'shifts.block.column.graceBefore': 'Tolerance before',
  'shifts.block.column.graceAfter': 'Tolerance after',
  'shifts.block.nextDay': '+1 day',

  // The times stay as digits; the rule is that the night is filed against the day it starts.
  'shifts.pattern.detail.overnight':
    'This pattern crosses midnight. A 22:00–07:00 shift is filed against the work date it starts on, not the date it ends — otherwise one night of work would split across two days in every report.',
  'shifts.pattern.remove.title': 'Remove pattern “{name}”?',
  'shifts.pattern.remove.body': 'No staff or shifts reference it, so it is safe to remove.',
  'shifts.pattern.dialog.edit': 'Update working-hour pattern',
  'shifts.pattern.dialog.create': 'Add working-hour pattern',
  'shifts.pattern.dialog.description': 'Time blocks decide what attendance is measured against.',
  'shifts.pattern.dialog.blocks': 'Time blocks',
  'shifts.pattern.dialog.blockLabel': 'Block {order}',
  'shifts.pattern.dialog.removeBlock': 'Remove block {order}',
  'shifts.pattern.field.description': 'Description',
  'shifts.pattern.dialog.break': 'Break (min)',
  'shifts.pattern.dialog.endsNextDay': 'Ends the next day',
  'shifts.pattern.dialog.endsNextDay.hint': 'Filed against the date this block starts.',
  'shifts.pattern.dialog.graceBefore': 'Tolerance before (min)',
  'shifts.pattern.dialog.graceAfter': 'Tolerance after (min)',
  'shifts.pattern.dialog.addBlock': 'Add block',
  'shifts.dialog.active': 'Active',
  'shifts.pattern.dialog.active.hint':
    'An inactive pattern is not offered for new shifts. Staff and shifts that already refer to it are unchanged.',
  'shifts.shift.dialog.active.hint':
    'An inactive shift is not offered on the work calendar. Days already rostered with it are unchanged.',
  'shifts.pattern.dialog.overlapWarning':
    'Tolerance windows cannot overlap between blocks. If they do, one scan can satisfy two blocks and the choice becomes dependent on processing order. The server will refuse it.',
  'shifts.pattern.blocksChanged':
    'The time blocks changed. Run an attendance recompute for the affected dates so older records reflect the new rule.',

  // ---------------------------------------------------------------------------
  // Shifts
  // ---------------------------------------------------------------------------
  'shifts.shift.count': '{count} shifts',
  'shifts.shift.subtitle':
    'The short codes used on the work calendar. Each one references a working-hour pattern.',
  'shifts.shift.add': 'Add Shift',
  'shifts.shift.search': 'Search shift code or name…',
  'shifts.shift.empty': 'No shifts yet.',
  'shifts.shift.error.load': 'Could not load shifts',
  'shifts.shift.removed': 'Shift “{code}” removed.',
  'shifts.shift.saved': 'Shift “{code}” saved.',
  'shifts.shift.needPattern':
    'Create a working-hour pattern first — a shift references a pattern to know its hours, so it cannot exist without one.',
  'shifts.shift.column.code': 'Code',
  'shifts.shift.column.name': 'Name',
  'shifts.shift.column.pattern': 'Working-hour pattern',
  'shifts.shift.column.hours': 'Hours',
  'shifts.shift.column.rosterDays': 'Days scheduled',
  'shifts.shift.row.edit': 'Update shift',
  'shifts.shift.row.remove': 'Remove shift',
  'shifts.shift.row.locked': '{count} calendar days still use it',
  'shifts.shift.remove.title': 'Remove shift “{code}”?',
  'shifts.shift.remove.body': 'No calendar days use it, so it is safe to remove.',
  'shifts.shift.dialog.edit': 'Update shift',
  'shifts.shift.dialog.create': 'Add shift',
  'shifts.shift.dialog.description': 'The short code and colour that appear on the work calendar.',
  // Example codes. Short enough to stay as they are in either language.
  'shifts.shift.dialog.code.hint': 'e.g. P, M, N',
  'shifts.shift.dialog.colour': 'Colour',

  // ---------------------------------------------------------------------------
  // Leave applications
  // ---------------------------------------------------------------------------
  'leave.title': 'Leave Applications',
  'leave.subtitle':
    'Approval writes the leave days to the work calendar and recomputes attendance — without that, somebody whose leave was approved is still reported absent.',
  'leave.tab.types': 'Leave Types',

  /*
   * "surfaces as a complaint, not as a bug" is the whole sentence's purpose — it says why this rule
   * is worth having rather than what the rule is.
   */
  'leave.request.subtitle':
    'Rest days and public holidays do not count against the entitlement — charging annual leave for a Sunday is the kind of error that surfaces as a complaint, not as a bug.',
  'leave.request.add': 'New Application',
  'leave.request.search': 'Search name, staff no. or reason…',
  'leave.request.empty': 'No applications match these filters.',
  'leave.request.error.load': 'Could not load applications',
  'leave.filter.allTypes': 'All leave types',
  'leave.column.staff': 'Staff',
  'leave.column.type': 'Leave type',
  'leave.column.period': 'Period',
  'leave.column.days': 'Days',
  'leave.column.status': 'Status',
  'leave.column.appliedAt': 'Applied',
  'leave.row.unpaid': 'unpaid',
  'leave.row.approve': 'Approve — writes the leave days to the calendar',
  'leave.row.reject': 'Reject with a reason',
  'leave.row.cancelApproved': 'Cancel — removes the leave days from the calendar',
  'leave.row.cancelPending': 'Cancel the application',
  'leave.row.expand': 'application detail',
  'leave.detail.paid': 'Paid',
  'leave.detail.paid.yes': 'Yes',
  'leave.detail.paid.no': 'No',
  'leave.detail.period': '{from} to {to}',
  'leave.detail.workingDays': 'Working days charged',
  'leave.detail.decidedAt': 'Decided',
  'leave.detail.decidedAt.pending': 'Not yet',
  'leave.detail.requestId': 'Application ID',
  'leave.detail.reasonHeading': 'Reason given',
  'leave.detail.decisionNote': 'Decision note: {note}',
  'leave.detail.notRestored': 'is not',
  // `{emphasis}` carries the phrase above, already wrapped in a <strong>.
  'leave.detail.replacedRoster':
    'This approval replaced a shift already on the calendar. If the application is cancelled, the original shift {emphasis} restored — the calendar keeps no history of what was replaced.',

  'leave.new.title': 'New leave application',
  'leave.new.description':
    'Choose the staff member, the leave type and the period. Working days are counted automatically.',
  'leave.new.searchStaff': 'Search staff',
  'leave.new.searchStaff.placeholder': 'Name or staff no.',
  'leave.new.searching': 'Searching',
  'leave.new.noMatch': 'No staff match.',
  'leave.new.change': 'Change',
  'leave.new.type': 'Leave type',
  'leave.new.type.annual': '{code} — {name} ({days} days/year)',
  'leave.new.type.unlimited': '{code} — {name} (no limit)',
  // Leading space and separator are deliberate: this clause is appended to the option above.
  'leave.new.type.unpaidSuffix': '· unpaid',
  'leave.new.portion': 'Duration',
  'leave.new.portion.full': 'Full day or more',
  'leave.new.portion.am': 'Half day: morning',
  'leave.new.portion.pm': 'Half day: afternoon',
  'leave.new.portion.hint': 'A half day covers one date only and is charged 0.5 days.',
  'leave.new.portion.date': 'Date',
  'leave.halfDay.am': 'morning',
  'leave.halfDay.pm': 'afternoon',
  'leave.new.noBackdated': 'This type cannot be applied for against a date that has already passed.',
  'leave.new.reason': 'Reason (optional)',
  'leave.new.reason.placeholder': 'Context for whoever approves it',
  'leave.new.submit': 'Record the application',
  'leave.new.error': 'Could not record the application',
  'leave.new.saved': '{days}-day application for {name} recorded ({status}).',
  'leave.new.saved.applied':
    '{days}-day application for {name} recorded ({status}) — {roster} calendar days written and attendance recomputed.',

  'leave.quote.workingDays': 'Working days',
  'leave.quote.restDays': 'Rest days skipped',
  'leave.quote.holidays': 'Public holidays skipped',
  'leave.quote.entitlement': 'Entitlement',
  'leave.quote.unlimited': 'No limit',
  'leave.quote.perYear': '{days} days/year',
  'leave.quote.taken': 'Already taken',
  'leave.quote.remaining': 'Remaining after this',
  'leave.quote.noWorkingDays':
    'This range has no working days — it is all rest days or public holidays. There is nothing to apply for.',
  'leave.quote.overlap':
    'There is already a {status} application overlapping this period. Two applications over the same day write the same calendar row, and the second will overwrite the first without warning.',
  'leave.quote.wouldExceed':
    'This exceeds the annual entitlement. It can still be recorded — some organisations allow it as an advance — but the balance will go negative.',
  'leave.quote.backdated':
    'The start date has passed and this leave type does not allow backdated applications.',

  'leave.decision.approve.title': 'Approve a leave application',
  'leave.decision.reject.title': 'Reject a leave application',
  'leave.decision.description': '{name} · {code} · {days} days',
  'leave.decision.applicantReason': 'Applicant’s reason: {reason}',
  'leave.decision.approveWarning':
    'Approving writes {days} leave days to the work calendar and recomputes attendance for that period. Shifts already set on those days will be replaced.',
  'leave.decision.rejectWarning':
    'A rejection requires a written reason. Without one the applicant has nothing to act on, and a later dispute has nothing to refer to.',
  'leave.decision.note.approve': 'Note (optional)',
  'leave.decision.note.reject': 'Reason for rejection',
  'leave.decision.note.approve.placeholder': 'Context for the record',
  'leave.decision.note.reject.placeholder': 'Required — what the applicant needs to know',
  'leave.decision.submit.approve': 'Approve',
  'leave.decision.submit.reject': 'Reject',
  'leave.decision.error': 'Could not save the decision',
  'leave.decision.rejected': '{name}’s application rejected.',
  'leave.decision.approved': '{name}’s leave approved — {roster} days written to the calendar',
  'leave.decision.signedSubject': '{name}’s leave',
  // Mid-sentence clauses, appended to the line above. The leading comma is part of each.
  'leave.decision.approved.replaced': ', {count} shifts replaced',
  'leave.decision.approved.skipped': ', {count} rest days/public holidays skipped',
  'leave.decision.approved.recomputed': ', {count} attendance records recomputed.',

  'leave.cancel.title': 'Cancel a leave application',
  'leave.cancel.notRestored': 'is not restored',
  // `{emphasis}` carries the phrase above, already wrapped in a <strong>.
  'leave.cancel.approvedWarning':
    'The leave days will be removed from the calendar and attendance recomputed. The shift that was there before approval {emphasis} — the calendar keeps no history of what was replaced, so set the shift again by hand if it is needed.',
  'leave.cancel.pendingNote':
    'This application has not been approved, so there is nothing on the calendar to remove.',
  'leave.cancel.note': 'Reason (optional)',
  'leave.cancel.submit': 'Cancel the application',
  'leave.cancel.error': 'Could not cancel',
  'leave.cancel.done': '{name}’s application cancelled.',
  'leave.cancel.done.removed':
    '{name}’s application cancelled — {count} leave days removed from the calendar and attendance recomputed.',

  // ---------------------------------------------------------------------------
  // Leave types
  // ---------------------------------------------------------------------------
  'leave.type.count': '{count} leave types',
  'leave.type.subtitle':
    'The seeded entitlements are the statutory minimum as a starting point, not policy — every organisation adjusts them.',
  'leave.type.add': 'Add Type',
  'leave.type.empty': 'No leave types yet.',
  'leave.type.error.load': 'Could not load leave types',
  'leave.type.removed': 'Leave type “{code}” removed.',
  'leave.type.saved': 'Leave type “{code}” saved.',
  'leave.type.column.code': 'Code',
  'leave.type.column.name': 'Name',
  'leave.type.column.entitlement': 'Entitlement',
  'leave.type.column.paid': 'Paid',
  'leave.type.column.backdated': 'Backdated',
  'leave.type.column.approval': 'Needs approval',
  'leave.type.unlimited': 'no limit',
  'leave.type.days': '{days} days',
  /*
   * `leave.type.yes`/`no`/`allowed`/`autoApprove` and `leave.type.inactive` were here.
   *
   * They were words in cells. The column now renders a `BoolMark` or a `Badge`, so the wording moved to
   * the keys that name what is being answered — `leave.type.paid.no` is 'Unpaid', not 'no'. The status
   * column reads `app.status.inactive` like every other screen, because the idiom rendering it became
   * the same one.
   */
  'leave.type.row.edit': 'Update leave type',
  'leave.type.row.remove': 'Remove leave type',
  /*
   * `leave.type.backdatedNote` was here — a banner under the table explaining why sick and emergency
   * leave allow past dates. It repeated the checkbox hint inside the dialog, which is where the
   * decision is actually made, so the key was dropped rather than translated twice.
   */
  'leave.type.dialog.edit': 'Update leave type',
  'leave.type.dialog.create': 'Add leave type',
  // Malaysian leave codes in common use. They stay as they are.
  'leave.type.dialog.code.hint': 'e.g. AL, MC, EL',
  'leave.type.dialog.annualDays': 'Entitlement per year (days)',
  'leave.type.dialog.annualDays.hint':
    'Zero means no limit — the balance is not the control for that category, as with unpaid leave.',
  'leave.type.dialog.paid': 'Paid leave',
  'leave.type.dialog.paid.hint':
    'An unpaid day still clears the absent status, but payroll needs to be able to tell them apart.',
  'leave.type.dialog.backdated': 'Allow backdated applications',
  'leave.type.dialog.backdated.hint':
    'Needed for sick and emergency leave — both are filed after the fact.',
  'leave.type.dialog.approval': 'Requires approval',
  'leave.type.dialog.approval.hint':
    'When off, an application is approved immediately and the calendar is written at the moment it is recorded.',
};

/** Batch 4b: overtime, claims and expenses. */
export const EN_LABELS_REQUESTS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Overtime
  // ---------------------------------------------------------------------------
  /*
   * The second sentence is the design, stated to the person using the screen: the reviewer is not
   * being asked to verify that the overtime happened. The engine already measured that.
   */
  'overtime.title': 'Overtime Applications',
  'overtime.subtitle':
    'The hours come from scans the attendance engine already measured, not from a typed number. The question a reviewer answers is whether it was authorised, not whether it happened.',
  'overtime.tab.rates': 'Rates',

  // Malaysian statutory day categories. "Public holiday" is the official English term.
  'overtime.dayType.weekday': 'Ordinary working day',
  'overtime.dayType.restDay': 'Rest day',
  'overtime.dayType.holiday': 'Public holiday',
  'overtime.dayType.holidayRestDay': 'Public holiday falling on a rest day',

  'overtime.status.pending': 'Pending',
  'overtime.status.approved': 'Approved',
  'overtime.status.rejected': 'Rejected',
  // Withdrawn by the applicant, not cancelled by an administrator.
  'overtime.status.cancelled': 'Withdrawn',

  'overtime.column.requestNo': 'Application No.',
  'overtime.column.staff': 'Staff',
  'overtime.column.workDate': 'Work Date',
  'overtime.column.dayType': 'Day Type',
  'overtime.column.hours': 'Hours',
  'overtime.column.rate': 'Rate',
  'overtime.column.amount': 'Amount',
  'overtime.hours.claimed': '{claimed} of {measured}',
  'overtime.empty': 'No overtime applications in this range.',
  'overtime.error.load': 'Could not load the overtime application list.',
  'overtime.action.new': 'Record Overtime',
  'overtime.action.cancel': 'Withdraw',
  'overtime.action.view': 'View',
  'overtime.note.paidByPayroll':
    'Approved overtime is paid on the payslip of the period that holds its work date, at the amount fixed at approval, with no EPF, SOCSO, EIS or LINDUNG. Only staff with a basic salary get a payslip. Overtime approved after that period\'s payslips are approved is not added automatically and has to be paid by hand in the next period.',
  /*
   * The statutory instrument keeps its official English title so it can be looked up. The second
   * sentence is the reason pending applications count against the cap.
   */
  'overtime.note.cap':
    'Overtime is capped at 104 hours a month under the Employment (Limitation of Overtime Work) Regulations 1980. Pending applications count against that cap, otherwise a dozen separate applications would each clear it one at a time.',

  'overtime.new.title': 'Record Overtime',
  'overtime.new.description':
    'Choose the staff member and the date first. The claimable hours come from what the engine measured for that day.',
  'overtime.new.workDate': 'Work date',
  'overtime.new.minutes': 'Minutes claimed',
  'overtime.new.minutesHint':
    'May be less than measured when only part of it was authorised. It cannot be more.',
  'overtime.new.task': 'Task or project',
  'overtime.new.reason': 'Reason',
  'overtime.new.submit': 'Submit',

  'overtime.quote.heading': 'That day',
  'overtime.quote.measured': 'Measured from scans',
  'overtime.quote.hourlyRate': 'Hourly rate',
  'overtime.quote.hourlyRateHint': 'Monthly salary ÷ 26 ÷ 8, per s.60I of the Employment Act 1955.',
  'overtime.quote.multiplier': 'Multiplier',
  'overtime.quote.estimate': 'Estimate',
  'overtime.quote.estimateHint': 'An estimate only. The reviewer is who confirms the rate.',
  'overtime.quote.monthUsed': 'This month',
  'overtime.quote.monthUsedValue': '{used} of {cap} hours',
  'overtime.quote.noneMeasured':
    'No overtime was measured on that date, so there is nothing to claim.',
  'overtime.quote.noSalary':
    'This staff member has no monthly salary recorded. The hourly rate is derived from it, so the application cannot be priced.',
  'overtime.quote.statutoryFloor':
    'No rate is configured for that day type, so the statutory minimum is being used for now.',
  'overtime.quote.holiday': 'Public holiday: {name}',

  'overtime.decide.title': 'Decide {requestNo}',
  'overtime.decide.description':
    'Approving sets the amount payable, because approving is when the rate is chosen.',
  'overtime.decide.ratePlaceholder': 'Choose a rate',
  'overtime.decide.note': 'Note',
  'overtime.decide.noteRequired': 'A rejection requires a written reason.',
  'overtime.decide.approve': 'Approve',
  'overtime.decide.reject': 'Reject',
  'overtime.decide.willPay': 'Will pay: {amount}',
  'overtime.decide.mismatch':
    'The rate chosen is not for that day type. It is allowed, but it should be deliberate.',

  /*
   * "silently pay a public holiday at the weekday rate" is the failure this paragraph exists to
   * prevent, and it has to survive translation intact.
   */
  'overtime.rates.subtitle':
    'One rate per day type gives a default answer. The day type is not decoration — rates are looked up by it, so a rate with the wrong day type will silently pay a public holiday at the ordinary rate.',
  'overtime.rates.column.code': 'Code',
  'overtime.rates.column.name': 'Name',
  'overtime.rates.column.dayType': 'Day Type',
  'overtime.rates.column.multiplier': 'Multiplier',
  'overtime.rates.column.used': 'Used',
  'overtime.rates.default': 'Default',
  'overtime.rates.empty': 'No rates configured.',
  'overtime.rates.shortfall': '{actual}× below the {floor}× minimum',
  /*
   * The reasoning is deliberate and unusual, so it is kept whole: an organisation genuinely
   * underpaying must be able to record what it pays, because a screen that refuses is how the
   * shortfall reaches the payslip unrecorded.
   */
  'overtime.rates.shortfallNote':
    'A rate below the Employment Act minimum is stated rather than blocked. An organisation that genuinely pays less must be able to record what it pays — a screen that stays silent is how that shortfall reaches the payslip.',
  'overtime.rates.action.new': 'Add Rate',
  'overtime.rates.form.code': 'Code',
  'overtime.rates.form.name': 'Name',
  'overtime.rates.form.description': 'Description',
  'overtime.rates.form.dayType': 'Day type',
  'overtime.rates.form.multiplier': 'Multiplier',
  'overtime.rates.form.isDefault': 'Default rate for this day type',
  'overtime.rates.form.floorHint': 'The statutory minimum for this day type is {floor}×.',

  // ---------------------------------------------------------------------------
  // Claims
  // ---------------------------------------------------------------------------
  'claim.title': 'Claim Applications',
  'claim.subtitle':
    'A rated category computes its own total from a quantity — the rate is the control. A flat category takes the figure from the receipt.',
  'claim.tab.types': 'Claim Types',
  'claim.status.pending': 'Pending',
  'claim.status.approved': 'Approved',
  'claim.status.rejected': 'Rejected',
  'claim.status.cancelled': 'Withdrawn',
  'claim.column.requestNo': 'Claim No.',
  'claim.column.staff': 'Staff',
  'claim.column.type': 'Type',
  'claim.column.incurredOn': 'Date Incurred',
  'claim.column.amount': 'Claimed',
  'claim.column.approved': 'Approved',
  'claim.column.receipt': 'Receipt',
  'claim.empty': 'No claims in this range.',
  'claim.error.load': 'Could not load the claim list.',
  'claim.action.new': 'Record Claim',
  'claim.action.view': 'View',
  'claim.action.cancel': 'Withdraw',
  'claim.receipt.present': 'Attached',
  'claim.receipt.missing': 'None',
  /*
   * `claim.receipt.required` was here — an amber badge reading 'Required' in the claim-types Receipt
   * column. Now that a receipt is demanded per line, that column carries `claim.types.receipt.yes`,
   * which states the rule in full: 'A receipt is required on every line'.
   */
  'claim.receipt.open': 'Open the receipt',
  'claim.receipt.upload': 'Upload a receipt',
  'claim.receipt.remove': 'Remove the receipt',
  'claim.receipt.hint':
    'PDF, PNG, JPEG or WEBP, maximum 4 MB. The file type is determined from its bytes, not from its name.',
  'claim.receipt.locked':
    'A receipt cannot be changed after a decision — it is the evidence the decision was made against.',
  'claim.receipt.uploaded': 'Receipt uploaded.',
  /*
   * The second half explains the two-step flow: file first, attach after. A failed upload must not
   * discard everything already typed.
   */
  'claim.note.receipt':
    'A category that requires a receipt cannot be approved without one. A claim can be filed first and the receipt attached afterwards — a failed upload should not discard everything already typed.',
  'claim.note.paidByPayroll':
    'Approved does not mean paid. Approved items are paid back by the next payroll run, with no EPF, SOCSO, EIS or LINDUNG, and marked paid once that period is paid.',

  'claim.new.title': 'Record Claim',
  'claim.new.description':
    'Choose the type first — a rated category asks for a quantity, not an amount.',
  'claim.new.type': 'Claim type',
  'claim.new.incurredOn': 'Date the cost was incurred',
  'claim.new.quantity': 'Quantity ({unit})',
  'claim.new.quantity.hint': 'Computed total: {amount}',
  'claim.new.amount': 'Amount (RM)',
  'claim.new.submit': 'Submit',
  'claim.new.cap': 'Cap for this category: {cap}',
  'claim.new.detail': 'Description',
  'claim.new.receiptNext':
    'After submitting, attach the receipt to that claim row. Without a receipt it cannot be approved.',

  'claim.decide.title': 'Decide {requestNo}',
  'claim.decide.description':
    'It can be approved at a lower amount — a receipt above the category cap is approved at the cap.',
  'claim.decide.claimed': 'Claimed',
  'claim.decide.approvedAmount': 'Amount approved (RM)',
  'claim.decide.approvedAmount.hint':
    'Leave it unchanged to approve in full. A lower figure means part of it was not allowed, and the note should say why.',
  'claim.decide.note': 'Note',
  'claim.decide.noteRequired': 'A rejection requires a written reason.',
  'claim.decide.approve': 'Approve',
  'claim.decide.reject': 'Reject',
  'claim.decide.noReceipt':
    'This category requires a receipt and none is attached. The approval will be refused.',

  /*
   * `claim.types.title` was here. The section heading is the count now — `claim.types.count`, '9 claim
   * types' — because a heading that repeats the name of the tab above it spends a line saying nothing,
   * and the figure it displaced had been sitting in a note underneath.
   */
  'claim.types.subtitle':
    'A per-unit rate is what makes a category rated: the applicant enters a quantity and the server computes the total. Leave it blank for categories that take the figure from the receipt.',
  'claim.types.column.code': 'Code',
  'claim.types.column.name': 'Name',
  'claim.types.column.rate': 'Rate',
  'claim.types.column.cap': 'Cap',
  'claim.types.column.receipt': 'Receipt',
  'claim.types.column.used': 'Used',
  'claim.types.flat': 'Flat',
  'claim.types.empty': 'No claim types configured.',
  'claim.types.action.new': 'Add Type',
  'claim.types.form.title': 'Claim Type',
  'claim.types.form.code': 'Code',
  'claim.types.form.name': 'Name',
  'claim.types.form.description': 'Description',
  'claim.types.form.rate': 'Rate per unit (RM)',
  'claim.types.form.rate.hint': 'Leave blank for a flat category.',
  'claim.types.form.unit': 'Unit name',
  'claim.types.form.unit.hint': 'km, days, nights. Required when a rate is set.',
  'claim.types.form.cap': 'Cap per claim (RM)',
  'claim.types.form.cap.hint': 'Leave blank for no cap.',
  'claim.types.form.requiresReceipt': 'Requires a receipt',

  // ---------------------------------------------------------------------------
  // Expenses
  // ---------------------------------------------------------------------------
  'expense.title': 'Expense Applications',
  'expense.subtitle':
    'Money staff paid out of pocket and are claiming back. There are no rates here — the receipt is the basis for the amount, so it is never optional.',
  'expense.tab.categories': 'Categories',
  'expense.column.requestNo': 'Application No.',
  'expense.column.payee': 'Paid To',
  'expense.column.category': 'Category',
  'expense.empty': 'No expense applications in this range.',
  'expense.error.load': 'Could not load the expense list.',
  'expense.action.new': 'Record Expense',
  'expense.note.receipt':
    'An expense cannot be approved without a receipt. It can be filed first and the receipt attached afterwards — a failed upload should not discard everything already typed.',
  'expense.new.title': 'Record Expense',
  'expense.new.description':
    'The amount comes from the receipt. Choose the receipt file here — it is uploaded as soon as the expense is recorded.',
  'expense.new.category': 'Category',
  'expense.new.payee': 'Paid to',
  'expense.new.payee.hint':
    'A receipt with no payee named is hard to check against a bank statement.',
  'expense.decide.noReceipt':
    'No receipt is attached. An expense cannot be approved without one — the receipt is the basis for the amount.',
  'expense.categories.subtitle':
    'A per-application cap only. No rates — an expense category classifies a cost, it does not price it.',
  'expense.categories.empty': 'No categories configured.',
  'expense.categories.action.new': 'Add Category',
};

/** Batch 5a: the permission catalogue and the self-service profile. */
export const EN_LABELS_PERMISSIONS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Permission screen names
  //
  // These are read inside the role matrix, where the prefix before the colon is the page and the part
  // after it is the tab. Keeping that shape is what lets forty rows be scanned by section.
  // ---------------------------------------------------------------------------
  'perm.screen.dashboard': 'Home',
  'perm.screen.staff.departments': 'Departments',
  'perm.screen.staff.locations': 'Locations',
  'perm.screen.schedule.workPatterns': 'Working-Hour Patterns',
  'perm.screen.schedule.shifts': 'Shifts',
  'perm.screen.settings.general': 'General Settings: General',
  'perm.screen.settings.translation': 'General Settings: Translation',
  'perm.screen.settings.backup': 'General Settings: Backup & Restore',
  'perm.screen.settings.maintenance': 'General Settings: Maintenance & Cache',
  'perm.screen.settings.integration.email': 'Integrations: Email',
  'perm.screen.settings.integration.sms': 'Integrations: SMS',
  'perm.screen.settings.integration.telegram': 'Integrations: Telegram',
  'perm.screen.settings.integration.api': 'Integrations: API & Webhooks',
  'perm.screen.settings.integration.holidays': 'Integrations: Public Holidays',
  'perm.screen.settings.security': 'Security',
  'perm.screen.settings.users.admin': 'Users: Administrators',
  'perm.screen.settings.users.staff': 'Users: Staff',
  'perm.screen.settings.users.apps': 'Users: Apps',
  'perm.screen.settings.logs.activity': 'Logs: Activity',
  'perm.screen.settings.logs.audit': 'Logs: Audit',

  // ---------------------------------------------------------------------------
  // Custom permission actions
  //
  // Each note says what the grant lets somebody do, in the terms of the consequence rather than the
  // mechanism. A matrix of forty screens is ticked quickly, and the note is the only thing slowing a
  // tick that should not be made.
  // ---------------------------------------------------------------------------
  'perm.action.resync': 'Sync Terminal',
  'perm.action.resync.note': 'Push the staff record to the terminals again',
  'perm.action.import': 'Import Users',
  'perm.action.import.note': 'Pull the user list from a terminal',
  'perm.action.template': 'Download Template',
  'perm.action.download': 'Download',
  'perm.action.download.note': 'The dump file contains every attendance record',
  'perm.action.recompute': 'Recompute',
  'perm.action.recompute.note': 'Rebuild attendance records from the raw log',
  'perm.action.purge': 'Purge Aged Data',
  'perm.action.purge.note':
    'Deletes scan logs past the retention period. Cannot be undone.',
  'perm.action.maintenanceMode': 'Maintenance Mode',
  'perm.action.maintenanceMode.note':
    'Refuses every operator request. Terminal pushes are still accepted.',
  'perm.action.clearCache': 'Clear Cache',
  'perm.action.clearCache.note':
    'Forces the configuration to be re-read and the terminal clients to shake hands again',
  'perm.action.test.connection': 'Test Connection',
  'perm.action.sync.push': 'Sync & Push',
  'perm.action.clock': 'Set Clock',
  'perm.action.clock.note': 'A wrong clock corrupts every record after it',
  'perm.action.test.email': 'Send Test',
  'perm.action.test': 'Test',
  'perm.action.test.webhook': 'Send Test Webhook',
  'perm.action.sync': 'Sync',
  'perm.action.reset': 'Reset Password',
  'perm.action.unbind': 'Unbind Device',
  'perm.action.rotate': 'Rotate Secret',
  'perm.action.terminalConfig': 'Terminal Settings',
  'perm.action.terminalConfig.note':
    'Verification mode, door-open duration, and opening a door remotely — separate from Edit',
  'perm.action.configure': 'Module Settings',
  'perm.action.configure.note':
    'Types, approval chain and notifications — not the applications themselves',
  'perm.action.salary': 'Monthly Salary',
  'perm.action.salary.note':
    'Read and write salary. Separate from Edit — it prices every overtime claim.',

  // ---------------------------------------------------------------------------
  // Permission notes
  // ---------------------------------------------------------------------------
  'perm.note.attendance.records':
    'Records are generated by the engine, so there is no manual create or delete.',
  'perm.note.attendance.rawLog': 'Cannot be altered by anybody, including a Super Admin.',
  'perm.note.attendance.exceptions': 'Approve = mark resolved.',
  'perm.note.attendance.justifications':
    'Reasons are submitted by staff themselves through the mobile app, so there is no Create action. Approve = accept, reject, or send back.',
  'perm.note.staff.biometrics': 'A face is replaced, not edited — so there is no Edit action.',
  'perm.note.schedule.roster':
    'Setting a shift overwrites the same day, so it is Edit rather than Create.',
  'perm.note.schedule.leave':
    'Approval writes the leave days to the calendar and recomputes attendance.',
  'perm.note.reports.payroll':
    'This export becomes pay. It states the exceptions that are still unresolved.',
  'perm.note.settings.backup':
    'Restore is deliberately not here — it is a command run on the server.',
  'perm.note.settings.devices':
    'Delete is separate from Edit, and it only succeeds while no scan, punch, exception or staff mapping refers to that terminal.',
  'perm.note.settings.integration.email':
    'Sending a test sends a real email through the configured relay.',
  'perm.note.settings.integration.api':
    'Creating a token means issuing a credential that can read staff data from outside the system.',
  'perm.note.settings.security': 'Login and password policy for the whole system.',
  'perm.note.settings.users.admin':
    'An administrator account can alter the attendance of thousands of people.',
  'perm.note.settings.users.apps': 'A client must be suspended before it can be removed.',
  'perm.note.settings.logs.audit': 'Append-only. There is no path to alter or remove an entry.',
  'perm.note.hr.overtime':
    'The hours come from scans the engine already measured, not from the number applied for.',
  'perm.note.hr.applicants':
    'Applicant data is an outsider’s data — deleting means deleting outright.',
  'perm.action.offerSend': 'Send',
  'perm.action.offerSend.note': 'Send the letter to the candidate and open the answer link',
  'perm.note.hr.offerLetters': 'Anyone who can open this screen can see the salary offered.',
  'perm.note.staff.checklists': 'People given a task can tick it with View alone.',
  'perm.note.staff.complaints':
    'Opens the screen only. Complaints are shown only to accounts appointed as handlers in Complaint Settings, and never to the person complained about.',
  'perm.note.staff.complaintSettings':
    'Manages categories and appoints handlers. Nobody can appoint themselves, and every appointment is recorded.',
  'perm.note.schedule.roomBookings':
    'Staff book for themselves from My pages without this. Create: book on behalf of someone else. Edit: cancel anyone\'s booking.',
  'perm.note.hr.training':
    'Sessions, participants and attendance. Issuing certificates needs Create on Staff Certificates.',
  'perm.note.hr.claims':
    'Module Settings controls the claim types and their rates — that is what decides the price, separate from approving one claim.',
  'perm.note.hr.expenses':
    'An expense cannot be approved without a receipt — the receipt is the basis for the amount, not the category’s choice.',
  'perm.note.hr.kpiResults':
    'Results are a fact separate from the review that produced them.',
  'perm.note.hr.payrollPeriods':
    'A period consumes the Payroll Export; it does not count hours itself.',
  'perm.note.hr.loans':
    'Somebody’s outstanding debt — more restricted than the salary itself.',

  // ---------------------------------------------------------------------------
  // My Profile
  // ---------------------------------------------------------------------------
  'profile.title': 'My Profile',
  'profile.subtitle':
    'Your own details. What HR manages is shown but cannot be edited here.',
  'profile.error.load': 'Could not load the profile',
  'profile.saved': 'Profile updated.',
  'profile.header.subtitle': '{employeeNo} · {roleName}',
  'profile.twoFactor.on': '2FA ON',
  'profile.twoFactor.off': '2FA OFF',

  'profile.group.photo': 'Profile Photo',
  'profile.photo.label': 'Picture',
  'profile.photo.hint':
    'PNG, JPEG or WEBP up to {kilobytes} KB. The file type is determined from its first bytes, not its name.',
  'profile.photo.uploading': 'Uploading',
  'profile.photo.alt': 'Current profile photo',
  'profile.photo.replace': 'Replace the picture',
  'profile.photo.choose': 'Choose a picture',
  'profile.photo.size': '{kilobytes} KB',
  'profile.photo.tooLarge': 'The {size} KB file exceeds the {limit} KB limit.',
  'profile.photo.error.upload': 'Upload failed',
  'profile.photo.error.remove': 'Could not remove the photo',
  /*
   * Stated under the control because a file input holds a handle to something on disk rather than a
   * value in the form, and carrying it through a save that might fail on another field is how an
   * upload silently does not happen.
   */
  'profile.photo.savedImmediately':
    'Saved as soon as it is chosen, not by the save button below.',

  'profile.group.basic': 'Basic Information',
  'profile.group.basic.subtitle':
    'The phone number and email here are for being contacted, not for signing in.',
  'profile.position': 'Position',
  // A Malaysian public service grade. `U29` is the grade code and stays as it is.
  'profile.position.placeholder': 'e.g. Community Nurse U29',
  'profile.position.hint':
    'Typed in by hand. There is no picklist — the range of positions here is too wide for a list that would ever be complete.',
  'profile.phone': 'Phone no.',
  'profile.phone.hint': 'For SMS notifications if that channel is switched on.',
  'profile.contactEmail': 'Contact email',
  'profile.contactEmail.hint':
    'Optional, and separate from the login email. Changing it does not change how you sign in.',

  'profile.group.address': 'Address',
  'profile.group.address.subtitle': 'All typed in. No lists of states, cities or postcodes.',
  'profile.address1': 'Address line 1',
  'profile.address2': 'Address line 2',
  'profile.city': 'City',
  'profile.state': 'State',
  'profile.postcode': 'Postcode',
  'profile.country': 'Country',

  /*
   * Per-account language.
   *
   * The system default sets the language everybody opens in; this overrides it for one person.
   * Stored on the account rather than in `localStorage` so the choice follows the person to
   * every device.
   */
  'profile.group.language': 'Language',
  'profile.group.language.subtitle':
    'The language you read this interface in. Your own choice, not an organisation setting.',
  'profile.language': 'Interface language',
  'profile.language.hint':
    'Only languages that are already on offer are listed. A label that has not been translated is shown in Malay, so a screen is never blank.',
  'profile.language.followDefault': 'Follow the system default ({name})',
  'profile.language.followDefault.unknown': 'Follow the system default',
  // The em dash is the separator from the source, and stays.
  'profile.language.option.source': '{name} — source language',
  /*
   * The last clause is the reason this note exists.
   *
   * CSV headers and email bodies are written in the source wording because they are generated
   * with no reader whose language could be consulted — timers, cron, and files opened
   * elsewhere. Unstated, somebody who changes language and then opens an export reads the
   * translation as broken.
   */
  'profile.language.note':
    'Only your own screens change. Colleagues carry on seeing their own language, and {emphasis} — both are generated with no reader whose language could be consulted.',
  'profile.language.note.emphasis':
    'export file headers and notification emails do not change',
  'profile.language.appliesOnSave': 'Takes effect once you press save below.',
  'profile.language.onlyOne':
    'Only one language is on offer on this installation, so there is nothing to choose. Languages are added under Settings › General › Translation.',

  'profile.group.managed': 'Managed by HR',
  'profile.group.managed.subtitle': 'Contact HR if anything here is wrong.',
  'profile.group.managed.readOnly': 'read-only',
  'profile.managed.employeeNo': 'Employee no.',
  'profile.managed.fullName': 'Full name',
  'profile.managed.icNo': 'NRIC',
  'profile.managed.department': 'Department',
  'profile.managed.location': 'Location',
  'profile.managed.hireDate': 'Start date',
  'profile.managed.basicSalary': 'Monthly salary',
  'profile.managed.loginEmail': 'Login email',
  'profile.managed.roleName': 'Role',
  'profile.managed.lastLogin': 'Last sign-in',
  /*
   * The two `{...}` slots carry the emphasised field names below. The final clause — "which is why
   * this is not a form" — is the sentence that turns a read-only card from an oversight into a
   * decision, and it has to survive.
   */
  'profile.managed.note':
    '{employeeNo} is the key between this system and every terminal, and {department} feeds the payroll report subtotals. If either could be retyped here, one department’s pay figures could change with nobody approving it — which is why this is not a form.',
  'profile.managed.note.employeeNo': 'Employee no.',
  'profile.managed.note.department': 'department',
  'profile.managed.salaryNote':
    '{salary} is the only input to your overtime hourly rate — salary ÷ 26 ÷ 8, per s.60I of the Employment Act 1955. Editing it here would mean repricing your own overtime claims, so it is displayed rather than typed.',
  'profile.managed.salaryNote.emphasis': 'Monthly salary',

  'profile.group.credentials': 'Terminal Credentials',
  'profile.group.credentials.subtitle': 'What is enrolled on the devices, not the photo above.',
  'profile.credentials.count': '{count} enrolled',
  'profile.credentials.face': 'Face',
  'profile.credentials.fingerprint': 'Fingerprint',
  'profile.credentials.card': 'Card',
  // `{emphasis}` carries the negation below, already wrapped in a <strong>.
  'profile.credentials.note':
    'The profile photo above {emphasis} your face template. That template lives on the terminal and is what you scan with; the profile photo is only the picture beside your name on screen. Changing one does not change the other.',
  'profile.credentials.note.emphasis': 'is not',
  'profile.credentials.none':
    'You have no credentials on any terminal, so you cannot scan at all. Contact HR to be enrolled.',

  'profile.dirty': 'There are unsaved changes.',
  'profile.clean': 'No changes.',
  'profile.action.save': 'Update profile',
  'profile.action.cancel': 'Cancel',

  'profile.password.title': 'Change Password',
  'profile.password.subtitle':
    'All three fields are required. Ignore this section if you do not want to change it.',
  'profile.password.group': 'Password',
  'profile.password.hint':
    'Minimum {count} characters, as set in the system security policy.',
  'profile.password.current': 'Current password',
  'profile.password.current.hint':
    'Required. A session left open on an unlocked machine should not be enough to lock its owner out.',
  'profile.password.new': 'New password',
  'profile.password.confirm': 'Confirm the new password',
  'profile.password.tooShort': 'At least {min} characters ({current} so far)',
  'profile.password.mismatch': 'The two do not match',
  /*
   * `{emphasis}` carries the phrase below. The second sentence is the point: you are not signed out
   * by your own successful change, which would otherwise read as the change having failed.
   */
  'profile.password.otherSessions':
    'Changing your password signs out {emphasis} that signed in with the old one. This session stays — you are not signed out by your own action.',
  'profile.password.otherSessions.emphasis': 'every other device',
  'profile.password.error': 'Could not change the password',
  'profile.password.action': 'Change password',
};

/** Batch 5b: role management and the permission matrix editor. */
export const EN_LABELS_ROLES: Partial<Record<LabelKey, string>> = {
  'roles.section.subtitle':
    'Every account holds one role. That role is what decides what can be seen and what can be changed.',
  'roles.action.new': 'New Role',
  'roles.search': 'Search role name or description…',
  'roles.empty': 'No roles match these filters.',
  'roles.error.load': 'Could not load roles',
  'roles.notice.removed': 'Role “{name}” removed.',
  'roles.column.name': 'Role name',
  'roles.column.description': 'Description',
  'roles.column.accounts': 'Users',
  'roles.column.permissions': 'Permissions',
  'roles.row.view': 'View the permission matrix',
  'roles.row.edit': 'Edit the role',
  'roles.row.remove': 'Remove the role',
  'roles.row.locked': '{count} accounts still use it',
  'roles.row.expand': 'permission summary',
  'roles.coverage.aria': '{granted} of {total} permissions granted',
  'roles.detail.systemRole': 'System role',
  'roles.detail.updated': 'Updated',
  'roles.detail.id': 'Role ID',
  'roles.viewOnly.heading': 'Can view but not change ({count})',
  'roles.remove.title': 'Remove role “{name}”?',
  'roles.remove.safe': 'No accounts use this role, so it is safe to remove.',

  'roles.editor.error.notFound': 'Role not found.',
  'roles.editor.error.load': 'Could not load the matrix',
  'roles.editor.error.save': 'Could not save the role',
  'roles.editor.back.aria': 'Back to the role list',
  'roles.editor.clearAll': 'Clear All',
  'roles.editor.selectAll': 'Select All',
  'roles.editor.details': 'Role details',
  'roles.editor.affected': '{count} accounts affected',
  'roles.editor.name': 'Role name *',
  // Example role names. Malay job titles become their English equivalents.
  'roles.editor.name.placeholder': 'e.g. Ward Clerk, HR Supervisor',
  'roles.editor.name.locked':
    'A system role’s name cannot be changed — other processes reference it.',
  'roles.editor.description': 'Description (optional)',
  'roles.editor.description.placeholder': 'A short summary of this role',
  'roles.editor.status': 'Status',
  'roles.editor.status.warning': 'Accounts holding this role will not be able to sign in.',
  'roles.editor.matrix.title': 'Permission Matrix',
  // The leading dash is the symbol shown in a cell, not punctuation. It has to stay a dash.
  'roles.editor.matrix.subtitle':
    'Tick the permissions for each screen. — means the action does not apply. The columns after the divider are screen-specific actions.',
  'roles.editor.matrix.granted': '{granted} / {total} granted',
  'roles.editor.matrix.caption':
    'Permission matrix: one row per screen, one column per action',
  'roles.editor.matrix.column.screen': 'Screen',
  'roles.editor.matrix.column.others': 'Others',
  'roles.editor.matrix.column.fullRow': 'Whole row',
  'roles.editor.section.clear': 'Clear the section',
  'roles.editor.section.select': 'Select the section',
  'roles.editor.screen.planned': 'Not built yet',
  'roles.editor.checkbox.aria': '{action} — {screen}',
  'roles.editor.notApplicable': 'Does not apply',
  'roles.editor.row.clear': 'Clear',
  'roles.editor.row.all': 'All',
  'roles.editor.fullAccess':
    'This role would have full access, the same as Super Admin. Every account holding it could alter the attendance and pay of thousands of people.',
  'roles.editor.hint':
    'Permissions are enforced on the server for every request, not only by hiding menu entries.',
};

/** Batch 5c: user accounts, staff accounts and app clients. */
export const EN_LABELS_USERS: Partial<Record<LabelKey, string>> = {
  // Sent by the server as `noteKey` on a create/rotate reply, so these read as consequences.
  'users.create.needs2fa': 'An administrator account must set up 2FA before it can sign in.',
  'users.apps.secret.issued':
    'Record this secret now — it is stored as a hash and cannot be shown again.',
  'users.apps.secret.rotated': 'The old secret is no longer valid. Record this new one now.',

  'users.title': 'Users',
  'users.subtitle': 'Manage system accounts and the roles given to them.',
  'users.tab.admin': 'Administrators',
  'users.tab.staff': 'Staff',
  'users.tab.apps': 'Apps',
  'users.error.load': 'Could not load accounts',
  'users.error.status': 'Could not change the status',
  'users.error.create': 'Could not create the account',
  'users.error.update': 'Could not update the account',
  'users.error.password': 'Could not set the password',

  'users.section.admin.subtitle':
    'Admin panel logins. What each one can do comes from the role assigned to it.',
  'users.section.staff.subtitle':
    'Self-service logins for staff. Personal data is managed under Staff › Staff List.',
  'users.action.newAdmin': 'New Administrator',
  'users.action.newStaff': 'New Staff Account',
  'users.search': 'Search email, staff name or staff no.…',
  'users.filter.roles': 'All roles',
  'users.empty.admin': 'No administrator accounts match these filters.',
  'users.empty.staff':
    'No staff accounts match. Create accounts for staff who need to use the check-in app.',
  'users.column.email': 'Email',
  'users.column.role': 'Role',
  'users.column.twoFactor': '2FA',
  'users.column.lastLogin': 'Last sign-in',
  'users.column.staff': 'Staff',
  'users.column.device': 'Device',
  'users.locked': 'Locked',
  'users.twoFactor.on': 'On',
  'users.twoFactor.off': 'Not set up',
  'users.noDepartment': 'No department',
  'users.staffInactive': 'Staff inactive',
  'users.device.unclaimed': 'Not claimed',
  'users.never': 'Never',
  'users.action.edit': 'Change the role and status',
  'users.action.reset': 'Reset the password',
  'users.action.reactivate': 'Reactivate the account',
  'users.action.suspend': 'Suspend the account',
  'users.action.remove': 'Remove the account',
  'users.action.suspendFirst': 'Suspend it first before it can be removed',
  'users.expand': 'account detail',
  'users.suspended': '{email} suspended. Sessions in progress have been ended.',
  'users.reactivated': '{email} reactivated.',
  'users.removed': 'Account {email} removed.',
  'users.suspend.title': 'Suspend the account {email}?',
  'users.suspend.body':
    'Sessions in progress end immediately, and this account cannot sign in until it is reactivated. Its record and audit trail stay.',
  'users.suspend.submit': 'Suspend',

  'users.detail.staffName': 'Staff name',
  'users.detail.employeeNo': 'Staff no.',
  'users.detail.department': 'Department',
  'users.detail.role': 'Role',
  'users.detail.created': 'Created',
  'users.detail.appCheckIn': 'App check-in',
  'users.detail.appCheckIn.allowed': 'Allowed',
  'users.detail.appCheckIn.denied': 'Not allowed',
  'users.detail.boundDevice': 'Bound device',
  'users.detail.boundDevice.value': '{id} ({when})',
  'users.detail.failedLogins': 'Failed sign-ins',
  'users.detail.failedLogins.none': 'None',
  'users.detail.failedLogins.count': '{count} failed attempts',
  'users.detail.lockedUntil': 'Locked until',
  'users.detail.accountId': 'Account ID',
  'users.detail.staffInactiveWarning':
    'This staff record is inactive but its account can still sign in. Suspend the account too.',
  'users.remove.title': 'Remove account {email}?',
  'users.remove.suspended':
    'This account is already suspended, so it is safe to remove. The audit trail stays — the actor’s name is stored as text on every past entry.',

  // ---------------------------------------------------------------------------
  // App clients
  // ---------------------------------------------------------------------------
  'users.apps.subtitle':
    'An application build, not a person. Its token acts on behalf of one staff member and is limited to that person’s records.',
  'users.apps.action.add': 'New App Client',
  'users.apps.error.load': 'Could not load app clients',
  'users.apps.error.create': 'Could not create the client',
  'users.apps.error.update': 'Could not update the client',
  'users.apps.search': 'Search name or client ID…',
  /*
   * The last clause is the operational instruction: suspend or rotate rather than waiting for every
   * phone to be reinstalled.
   */
  'users.apps.clientNote':
    'The phone app signs in with this Client ID; its platform and minimum version are enforced, and suspending the client stops sign-in and token refresh from that build. The secret is not used by the phone app, because anything built into an app can be read from its installation file.',
  'users.apps.empty': 'No app clients. Create one when the check-in app is ready.',
  'users.apps.column.name': 'Name',
  'users.apps.column.platform': 'Platform',
  'users.apps.column.minVersion': 'Minimum version',
  'users.apps.noLimit': 'No limit',
  'users.apps.action.edit': 'Change the minimum version',
  'users.apps.edit.title': 'Minimum version: {name}',
  'users.apps.updated': '{name} updated.',
  'users.apps.action.rotate': 'Rotate the secret',
  'users.apps.action.reactivate': 'Reactivate the client',
  'users.apps.action.suspend': 'Suspend the client',
  'users.apps.action.remove': 'Remove the client',
  'users.apps.expand': 'client detail',
  'users.apps.suspended': '{name} suspended. Tokens already issued are no longer accepted.',
  'users.apps.reactivated': '{name} reactivated.',
  'users.apps.removed': '{name} removed.',
  'users.apps.suspend.title': 'Suspend the client “{name}”?',
  'users.apps.suspend.body':
    'Tokens already issued to this app are no longer accepted, so every phone using it stops immediately until the client is reactivated.',
  'users.apps.rotate.title': 'Rotate the secret of “{name}”?',
  'users.apps.rotate.body':
    'The new secret is shown once. The old one stops being valid as soon as this is confirmed, so builds still holding it need updating with the new one.',
  'users.apps.rotate.submit': 'Rotate secret',
  'users.apps.detail.updated': 'Updated',
  'users.apps.detail.secret': 'Secret',
  'users.apps.detail.secret.value': 'Stored as a hash — cannot be shown',
  'users.apps.remove.title': 'Remove client “{name}”?',
  'users.apps.remove.body':
    'This client is already suspended, so no phone still depends on it. The client ID cannot be reused.',

  // ---------------------------------------------------------------------------
  // Creating accounts
  // ---------------------------------------------------------------------------
  'users.create.admin': 'New administrator',
  'users.create.staff': 'New staff account',
  'users.create.description': 'Choose the staff member first. One person can only have one account.',
  'users.create.description.staff':
    'Choose the staff member first. One person can only have one account, and a staff account starts as Pending until that person claims it from their phone.',
  'users.create.searchStaff.hint':
    'Active staff only. Anyone who already has an account is marked and cannot be chosen.',
  'users.create.taken': 'Already has an account: {email}',
  'users.create.email': 'Login email',
  'users.create.role': 'Role',
  'users.create.role.option': '{name} ({granted}/{total})',
  'users.create.password': 'Initial password',
  'users.create.password.hint': 'Minimum {count} characters.',
  'users.create.password.short': '{count} more characters needed',
  'users.create.allowAppCheckIn': 'Allow check-in through the app',
  'users.create.allowAppCheckIn.hint':
    'Only relevant once this person’s location has coordinates and a geofence radius. Without those there is nothing to verify a position against.',
  'users.create.adminWarning':
    'An administrator account can alter the attendance records of thousands of people. Give it only to somebody who genuinely needs it.',
  'users.create.submit': 'Create account',
  'users.created': 'Account for {name} created.',

  'users.edit.status': 'Status',
  'users.edit.status.active': 'Active',
  'users.edit.status.pending': 'Pending',
  'users.edit.status.suspended': 'Suspended',
  'users.edit.status.warning': 'Sessions in progress will be ended immediately.',
  'users.edit.resetBinding': 'Release the device binding',
  'users.edit.resetBinding.hint':
    'Needed when a phone is replaced or lost. One account can only be bound to one device — two bindings for one person is a sign of a shared login.',
  'users.updated': 'Account {email} updated.',

  'users.reset.title': 'Reset the password',
  'users.reset.description': '{email} · {name}',
  'users.reset.password': 'New password',
  'users.reset.password.hint':
    'Minimum {count} characters. Deliver it through a channel other than this account’s email.',
  'users.reset.warning':
    'Every session for this account will be ended and its lock cleared. The password value is never recorded in the audit log — only the fact that it was changed.',
  'users.reset.submit': 'Reset',
  'users.reset.done': '{email}’s password has been reset. All of their sessions have been ended.',

  'users.apps.create.title': 'New app client',
  'users.apps.create.name': 'Name',
  // Hospital Sibu is a proper noun; Android is the platform name.
  'users.apps.create.name.placeholder': 'e.g. Hospital Sibu Check-In (Android)',
  'users.apps.create.platform': 'Platform',
  'users.apps.create.minVersion': 'Minimum version',
  'users.apps.create.minVersion.hint':
    'Builds older than this are refused. The lightest way to force an update when the check-in rules change.',
  'users.apps.create.submit': 'Create',
  'users.apps.secret.title': 'App client secret',
  'users.apps.secret.clientId': 'Client ID',
  'users.apps.secret.secret': 'Client secret',
};

/** Batch 6a: general configuration, the security policy, backup and restore. */
export const EN_LABELS_SETTINGS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // General configuration
  // ---------------------------------------------------------------------------
  'settings.title': 'General Settings',
  'settings.subtitle':
    'Settings that can be changed while the system is running. Values fixed at installation are shown read-only.',
  'settings.tabs.aria': 'Setting groups',
  'settings.tab.general': 'General',
  'settings.tab.backup': 'Backup & Restore',
  'settings.tab.maintenance': 'Maintenance & Cache',
  'settings.translation.title': 'Translation',
  'settings.error.load': 'Could not load settings',
  'settings.notice.saved': 'Settings saved.',
  'settings.save': 'Save',

  'settings.general.title': 'General',
  'settings.general.subtitle':
    'The names, formats and visual identity that appear on screens, reports and the payroll export.',
  'settings.general.hint':
    'The logo and favicon are saved as soon as they are uploaded, not by this button.',

  'settings.org.group': 'Organisation',
  'settings.org.name': 'Organisation name',
  'settings.org.name.hint': 'Appears on every report and on the payroll export header.',
  // A proper noun.
  'settings.org.name.placeholder': 'Hospital Sibu',
  'settings.dedup.label': 'Repeat scan window',
  'settings.dedup.hint':
    'A second scan inside this period is not counted twice. People often scan again when a terminal beeps late.',
  'settings.dedup.unit': 'seconds',

  'settings.datetime.group': 'Date & Time',
  'settings.datetime.subtitle': 'How dates and clocks are written throughout the application.',
  'settings.datetime.summary': '{format} · {clock}',
  'settings.datetime.clock24': '24-hour',
  'settings.datetime.clock12': '12-hour',
  /*
   * The distinction matters: this setting decides how a value is written, not which day a scan is
   * counted against. That comes from `ORG_TIMEZONE`.
   */
  'settings.datetime.note':
    'The timezone used for calculation comes from the environment file and is shown below. What is here only decides how values are written, not which day a scan counts against.',
  'settings.dateFormat.label': 'Date format',
  'settings.dateFormat.option': '{pattern} ({sample})',
  'settings.timeFormat.label': 'Time format',
  'settings.timeFormat.hint': 'Duty rosters are usually written in 24-hour, so that is the default.',
  'settings.timeFormat.option': '{clock} ({sample})',
  'settings.timeFormat.note':
    'Takes effect immediately once saved. Calendar dates such as holiday dates are unaffected — they have no time in them.',
  'settings.weekStart.label': 'Week starts',

  'settings.branding.group': 'Logo & Favicon',
  'settings.branding.subtitle':
    'Uploaded to this installation, not referenced from an external CDN.',
  'settings.branding.logo': 'Organisation logo',
  'settings.branding.logo.hint':
    'Appears on the sign-in screen and on reports. PNG or JPEG, around 64px tall.',
  'settings.branding.favicon': 'Favicon',
  'settings.branding.favicon.hint': 'The browser tab icon. PNG or ICO, 32×32 or 48×48.',
  /*
   * `{refusal}` carries the SVG clause below. The reason is kept: an SVG is an XML document that can
   * carry a script, and it would be served from this application's own origin.
   */
  'settings.branding.formats':
    'PNG, JPEG, WEBP or ICO, up to {limit}. The file type is determined from its first bytes, not from its name. {refusal} — it is an XML document that can carry a script, and it would be served from the same origin as this application.',
  'settings.branding.formats.refusal': 'SVG is not accepted',
  'settings.branding.offline':
    'Uploads are stored on this server. A LAN installation may have no internet access, and a logo that fails to load makes a report look broken.',

  'settings.upload.busy': 'Uploading',
  'settings.upload.empty': 'Not uploaded yet',
  'settings.upload.replace': 'Replace',
  'settings.upload.choose': 'Choose a file',
  'settings.upload.currentAlt': 'Current {label}',
  'settings.upload.tooLarge': 'The {size} file exceeds the {limit} limit.',
  'settings.upload.error': 'Upload failed',

  'settings.env.group': 'Fixed at Installation',
  'settings.env.subtitle':
    'These come from the environment file and need a restart to change.',
  'settings.env.connectorMode': 'Connector mode',
  // Stored values the operator chose literally. They stay as they are.
  'settings.env.connectorMode.direct': 'direct (LAN)',
  'settings.env.connectorMode.agent': 'agent (cloud)',
  'settings.env.timezone': 'Organisation timezone',
  'settings.env.driftWarn': 'Clock warning threshold',
  'settings.env.syncInterval': 'Terminal sync interval',
  'settings.env.seconds': '{count}s',
  'settings.env.require2fa': 'Admin 2FA',
  'settings.env.require2fa.on': 'required',
  'settings.env.require2fa.off': 'not required',
  'settings.env.ingestPath': 'Ingest path',
  'settings.discard': 'Discard',
  'settings.state.saved': 'All changes saved',
  'settings.state.invalid': 'Enter the repeat scan window first',
  'settings.state.check': 'Fix the fields marked in red first',
  'settings.unit.seconds': 'seconds',
  'settings.state.incomplete': 'Fill in every field marked *',
  'settings.datetime.example': 'Reports will show {sample}',
  'settings.upload.hint': 'Click the box to choose a picture. It is saved straight away.',
  'settings.upload.pick': 'Choose a picture: {label}',
  'settings.upload.delete': 'Delete: {label}',
  'settings.upload.deleted': 'Deleted',
  'settings.upload.undo': 'Undo',
  'settings.upload.done': 'Saved',
  'settings.server.group': 'Server',
  'settings.server.clock.hint': 'How far a terminal clock may drift before a warning appears.',
  'settings.server.twoFactor.on': 'Required',
  'settings.server.twoFactor.off': 'Optional',
  'settings.brands.group': 'Terminal brands',
  'settings.brands.hint': 'How each brand sends its scans to this server. Terminals at a site with its own connector go through that connector instead.',
  'settings.brands.name': 'Brand',
  'settings.brands.status': 'Status',
  'settings.brands.path': 'Receiving address',
  'settings.brands.scans': 'Scans',
  'settings.brands.clock': 'Clock check',
  'settings.brands.supported': 'Supported',
  'settings.brands.unsupported': 'Not supported yet',
  'settings.brands.reconciled': 'Sent at once, rechecked every {seconds} s',
  'settings.brands.pushed': 'Sent by the terminal, checks in every {seconds} s',
  'settings.brands.clock.yes': 'Yes',
  'settings.brands.clock.no': 'Not available',
  'settings.brands.none': 'None',
  'settings.env.no2fa':
    'Admin 2FA is off. One administrator account can alter the attendance records of thousands of people — switch {flag} on before the system goes into real use.',

  // ---------------------------------------------------------------------------
  // Security policy
  // ---------------------------------------------------------------------------
  'security.error.load': 'Could not load the security settings',
  'security.saved': 'Security policy saved. In force within a few seconds.',

  'security.group.posture': 'Current Posture',
  'security.group.posture.subtitle': 'Read straight from the database each time this screen opens.',
  'security.posture.locked': 'Accounts locked right now',
  'security.posture.failed': 'Failed sign-ins (24 hours)',
  'security.posture.tokens': 'Active API tokens',
  'security.posture.expiring': 'Tokens expiring within 14 days',
  'security.posture.webhooks': 'Webhooks currently failing',

  'security.group.login': 'Sign-in & Passwords',
  'security.group.login.subtitle':
    'Read on every sign-in attempt and every password change.',
  /*
   * "no server restart is needed" is the claim being made. These were once hardcoded, and the note
   * exists so nobody assumes they still are.
   */
  'security.maxFailedLogins': 'Attempts before lockout',
  'security.maxFailedLogins.hint':
    'Minimum 3. A single attempt would lock somebody out of their own account over one typo.',
  'security.lockoutMinutes': 'Lockout duration',
  'security.lockoutMinutes.hint':
    'How long an account is refused after the attempt limit is reached. A lock expires on its own; nobody has to clear it.',
  'security.passwordMinLength': 'Minimum password length',
  'security.passwordMinLength.hint':
    'Enforced at account creation and on every password change, including by an administrator.',
  /*
   * The consequence clause is the argument against forcing an immediate reset, and it is the reason
   * the rule applies only at the next change.
   */
  'security.passwordMinLength.note':
    'A minimum length does not check existing passwords. It takes effect at the next change — forcing 5000 people to change immediately would produce five thousand passwords written on sticky notes.',

  'security.group.tokens': 'API Tokens',
  'security.tokenDefaultDays': 'Default validity',
  'security.tokenDefaultDays.hint':
    'The value suggested when a new token is issued. Zero means no expiry.',
  'security.rotationGraceHours': 'Rotation grace period',
  'security.rotationGraceHours.hint':
    'How long the old token stays valid after a rotation, so a deployment can pick up the new value without a window of failure.',
  // `{emphasis}` carries the phrase below, already wrapped in a <strong>.
  'security.rotation.note':
    'There is no automatic rotation, and that is a deliberate decision. Rotating a static credential on a timer breaks every integration holding it with nobody being told. This grace period is for a rotation {emphasis}, which means somebody knows it happened and can update the receivers.',
  'security.rotation.note.emphasis': 'somebody pressed',

  'security.group.env': 'Fixed at Deploy',
  'security.env.require2fa': 'Admin 2FA required',
  'security.env.sessionTtl': 'Session lifetime',
  'security.env.sessionTtl.value': '{hours} hours',
  'security.env.connectorMode': 'Connector mode',
  'security.env.nodeEnv': 'Environment',
  /*
   * "a control that silently does nothing" is the failure mode this explains, and it is worse than
   * having no control at all.
   */
  'security.env.note':
    'These values are read once when the server starts. Making them editable here would produce a control that silently does nothing — the screen would say one thing and the running server another. Change them in {envFile}, then restart.',
  // `{emphasis}` carries the env var name below. `REQUIRE_ADMIN_2FA` is an identifier and stays.
  'security.env.no2fa':
    '{emphasis} That is fine for development and not for production: one leaked password is enough for full access, including the power to issue API tokens. Switch it on before this system goes into real use.',
  'security.env.no2fa.emphasis': 'REQUIRE_ADMIN_2FA is off.',
  'error.login.totpRequired': 'A 2FA code is required',
  'error.login.totpInvalid': 'The 2FA code is not valid',
  'error.login.totpSetupRequired': 'An admin account must set up 2FA before signing in',
  'security.group.twoFactor': 'Two-Factor Authentication (2FA)',
  'security.group.twoFactor.subtitle': 'Whether admin accounts must have 2FA to sign in. Staff accounts do not use 2FA.',
  'security.twoFactor.mode': '2FA for admin accounts',
  'security.twoFactor.mode.hint': 'Required: an admin account without 2FA cannot sign in. Optional: an account without 2FA signs in with its password only; an account that has 2FA is still asked for its code and can turn it off itself in Profile.',
  'security.twoFactor.mode.required': 'Required for admin accounts',
  'security.twoFactor.mode.optional': 'Optional',
  'security.twoFactor.source.environment': 'Not chosen on this screen yet, so the server environment file decides: {mode}.',
  'security.twoFactor.source.setting': 'Chosen on this screen.',
  'security.twoFactor.warning': 'Without 2FA, an account is protected by its password only. The sign-in attempt limit and account lockout still apply.',
  'security.twoFactor.requiredWarning': 'If Required, admin accounts without 2FA will not be able to sign in. There is no screen for setting up 2FA; a system administrator does it.',
  'security.twoFactor.saved': '2FA setting saved.',
  'security.twoFactor.refuse.selfLockout': 'Your own account has no 2FA. If 2FA were made Required you could not sign in again to change it. Ask an admin who has 2FA to make this change.',
  'security.env.require2faDefault': '2FA default from the environment file',
  'settings.env.twoFactorOptional': '2FA is optional: admin accounts without 2FA sign in with their password only. This is set under Settings › Integrations › Security.',
  'profile.group.twoFactor': 'Two-Factor Authentication (2FA)',
  'profile.twoFactor.status.on': '2FA is on for this account: sign-in asks for a code from the authenticator app.',
  'profile.twoFactor.status.off': 'This account has no 2FA: sign-in needs the password only.',
  'profile.twoFactor.requiredNote': '2FA is required for admin accounts, so it cannot be turned off here.',
  'profile.twoFactor.password': 'Current password',
  'profile.twoFactor.disable': 'Turn off 2FA',
  'profile.twoFactor.disable.hint': 'Once turned off, sign-in needs the password only. To set up 2FA again, contact the system administrator.',
  'profile.twoFactor.disabled': '2FA turned off. The next sign-in needs the password only.',
  'profile.twoFactor.refuse.locked': 'This account is temporarily locked after too many attempts. Try again later.',
  'profile.twoFactor.refuse.none': 'This account has no 2FA to turn off.',
  'profile.twoFactor.refuse.required': '2FA is required for admin accounts, so it cannot be turned off.',
  'profile.twoFactor.refuse.password': 'The current password is not correct.',
  'users.twoFactor.reset': 'Reset 2FA',
  'users.twoFactor.reset.title': 'Reset 2FA for {email}?',
  'users.twoFactor.reset.body': 'Codes from the old authenticator app will no longer be accepted. This change is recorded in the audit log.',
  'users.twoFactor.reset.bodyRequired': '2FA is now Required: this account will not be able to sign in until a system administrator sets up 2FA again.',
  'users.twoFactor.reset.submit': 'Reset 2FA',
  'users.twoFactor.reset.done': '2FA for {email} has been reset.',
  'users.twoFactor.refuse.self': 'You cannot reset your own 2FA here. Turn it off in Profile, which asks for your password.',
  'users.twoFactor.refuse.none': 'This account has no 2FA to reset.',

  'security.action.reset': 'Back to defaults',
  'security.unit.attempts': 'attempts',
  'security.unit.minutes': 'minutes',
  'security.unit.characters': 'characters',
  'security.unit.hours': 'hours',
  'security.unit.days': 'days',

  // ---------------------------------------------------------------------------
  // Backup & restore
  // ---------------------------------------------------------------------------
  'backup.subtitle': 'Where dumps are stored, when they are taken, and how long they are kept.',
  'backup.run.action': 'Back Up Now',
  'backup.run.busy': 'Backing up…',
  'backup.error.load': 'Could not read the backup list',
  'backup.error.savePolicy': 'Could not save the schedule',
  'backup.error.run': 'Backup failed',
  'backup.notice.removed': '{name} removed.',
  'backup.run.result': '{name} ({size}) finished in {seconds}s.',
  'backup.run.pruned': '{count} older files removed under the retention limit.',
  'backup.run.note':
    'Copy this file off this machine. A backup sitting on the same disk does not help when it is the disk that fails.',
  'backup.tool.missing':
    '{tool} was not found on this server. Install the MySQL client tools, or schedule backups outside the application — until then no backup can be taken from this screen, including a scheduled one.',
  'backup.empty.warning':
    'There are no backups yet. This database is the only place the attendance history exists, and it is what computes pay.',
  'backup.stale.warning':
    'The newest backup is {days} days old. If the database were lost today, that is how much work would go with it.',

  'backup.auto.group': 'Automatic Backup',
  'backup.auto.subtitle': 'One dump a day, checked every hour.',
  'backup.auto.summary.on': 'Daily at {time}',
  'backup.auto.summary.off': 'Off',
  /*
   * The mechanism is stated because it decides the behaviour somebody will observe: a missed hour is
   * skipped, not caught up.
   */
  'backup.auto.note':
    'Checked every hour and compared against the last run rather than fired by a timer at a set moment — so it survives a server restart. If the server is down through the chosen hour, that day’s dump is skipped, not caught up.',
  'backup.schedule.label': 'Schedule',
  'backup.schedule.hint':
    'Off by default. An installation that has not made a backup decision does not fill itself with dumps.',
  'backup.schedule.switch': 'Take one dump every day',
  'backup.hour.label': 'Hour',
  'backup.hour.hint': 'Pick an hour when nobody is scanning. The server’s local time.',
  'backup.hour.aria': 'Backup hour',
  'backup.keep.label': 'How many files to keep',
  'backup.keep.hint':
    'The oldest file is removed after a new dump succeeds, not before — a failed dump must not reduce the number of copies on hand.',
  'backup.keep.aria': 'Number of files kept',
  'backup.keep.unit': 'files',
  'backup.keep.minimum': 'Minimum 2',
  'backup.policy.save': 'Save the schedule',
  'backup.policy.saved': 'Backup schedule saved.',
  'backup.policy.hint':
    'Saves the schedule only. A lower retention removes old files on the next run, not now.',
  'backup.run.unavailable': 'mysqldump was not found on this server',

  'backup.destination.group': 'Storage Destination',
  'backup.destination.summary': 'local disk',
  'backup.destination.directory': 'Directory',
  'backup.destination.fileCount': 'File count',
  'backup.destination.spaceUsed': 'Space used',
  'backup.destination.last': 'Last backup',
  'backup.destination.never': 'Never',
  /*
   * `{sameDisk}` carries the emphasised phrase below. The whole paragraph is kept: it explains why
   * automatic off-host push is absent rather than pending, which is a different claim.
   */
  'backup.destination.warning':
    'Dumps are stored on {sameDisk} as the database. Automatic push to FTP, SFTP or cloud storage has not been built: these files contain every attendance record and every password hash, so sending them to an external host unattended would require that host’s credentials stored here and would add one more way a 2 a.m. job can fail. Until that is built properly, download the files off this machine regularly.',
  'backup.destination.warning.sameDisk': 'the same disk',

  'backup.files.count': '{count} backup files',
  'backup.files.subtitle':
    'Newest first. Download them off this machine — a backup on a disk that failed does not help.',
  'backup.files.empty': 'No backup files yet.',
  'backup.column.file': 'File',
  'backup.column.size': 'Size',
  'backup.row.newest': 'Newest',
  'backup.row.download': 'Download {name}',
  'backup.row.remove': 'Remove {name}',
  'backup.row.onlyCopy': 'This is the only backup — run a new one first',

  'backup.restore.title': 'Restore',
  'backup.restore.subtitle': 'Deliberately not run from this screen.',
  'backup.restore.warning':
    'A restore overwrites current data. Stop the server first, otherwise scans arriving during the restore are lost without trace.',
  'backup.restore.lead': 'Run these commands on the server after stopping the application:',
  'backup.remove.title': 'Remove a backup file?',
  'backup.remove.body':
    '{name} will be removed from disk. If you do not already have a copy off this machine, it is gone.',
};

/** Batch 6b: maintenance mode, caches, recompute, retention and system health. */
export const EN_LABELS_MAINTENANCE: Partial<Record<LabelKey, string>> = {
  'maintenance.subtitle': 'Maintenance mode, logs, caches and system state.',
  'maintenance.state.under': 'Under maintenance',
  'maintenance.state.operating': 'Operating',

  // ---------------------------------------------------------------------------
  // Maintenance mode
  // ---------------------------------------------------------------------------
  'maintenance.mode.group': 'Maintenance Mode',
  'maintenance.mode.subtitle': 'Refuses operator screens while work is carried out.',
  'maintenance.mode.on': 'On',
  'maintenance.mode.off': 'Off',
  /*
   * `{never}` carries the emphasised word. The middle clause is the reason ingest is exempt: a scan
   * the terminal cannot deliver is not retried, it leaves the device's internal log and is gone.
   */
  'maintenance.mode.ingestNote':
    'Terminal pushes are {never} refused, even while this mode is on. A scan that cannot be delivered is not retried by the device — it leaves its internal log and is lost. Attendance recording continues throughout maintenance.',
  'maintenance.mode.ingestNote.never': 'never',
  'maintenance.mode.enable': 'Switch the mode on',
  'maintenance.mode.enable.hint':
    'Takes effect immediately once saved. The check itself is cached for 15 seconds, so a change made directly in the database takes that long.',
  'maintenance.mode.enable.switch': 'Refuse operator requests',
  'maintenance.mode.message': 'Message',
  'maintenance.mode.message.hint':
    'Shown to anybody trying to use the system while this mode is on.',
  'maintenance.mode.message.placeholder':
    'The system is under maintenance. Attendance recording at the terminals is unaffected.',
  'maintenance.mode.allowIps': 'Permitted addresses',
  // The CIDR and wildcard forms are literal syntax and stay as they are.
  'maintenance.mode.allowIps.hint':
    'Comma-separated. Exact addresses, CIDR, or a starred tail such as 192.168.1.*',
  'maintenance.mode.allowIps.loopback':
    'Loopback is matched in both forms, so {ipv4} covers {ipv6} as well.',
  /*
   * The consequence is the point: the way back is through the database, so the server refuses a save
   * that would cause it.
   */
  'maintenance.mode.lockoutWarning':
    'Your own address must be in this list before the mode can be switched on — otherwise you lock yourself out, and the way back is only through the database. The server refuses a save that would cause it.',

  // ---------------------------------------------------------------------------
  // Debug & logs
  // ---------------------------------------------------------------------------
  'maintenance.log.group': 'Debug & Logs',
  'maintenance.log.subtitle': 'What is written to the Activity Log, and how long it is kept.',
  'maintenance.log.summary': '{level} · {days} days',
  'maintenance.log.level': 'Minimum level',
  'maintenance.log.level.hint':
    'Entries below this level are not written at all, so a quieter level genuinely is cheaper.',
  'maintenance.log.level.aria': 'Minimum log level',
  // The level names stay: they sit beside raw log output that uses the same words.
  'maintenance.log.level.debug': 'DEBUG — everything',
  'maintenance.log.level.info': 'INFO — default',
  'maintenance.log.level.warn': 'WARN — only what needs attention',
  /*
   * `{warn}` and `{error}` carry the level names. The quoted question is the reason those two cannot
   * be discarded, and the final clause names what such a control would actually be.
   */
  'maintenance.log.floorNote':
    'No option can discard {warn} or {error}. Those are the entries that answer “who deleted a month of scans”, and a control that could dispose of them is not a verbosity control.',
  'maintenance.log.retention': 'Activity log retention',
  'maintenance.log.retention.hint': 'Entries older than this are removed during the daily sweep.',
  'maintenance.log.retention.unit': 'days',
  'maintenance.log.retention.minimum': 'Minimum 7',
  // `{emphasis}` carries the sentence below.
  'maintenance.log.auditNote':
    '{emphasis} Two tables on purpose: the Activity Log is a running commentary that grows without limit, the Audit Log is the record of what changed and it is kept.',
  'maintenance.log.auditNote.emphasis': 'The Audit Log is not trimmed.',
  'maintenance.save': 'Save settings',
  'maintenance.save.hint':
    'Saving with the mode switched on will refuse every operator screen immediately.',

  // ---------------------------------------------------------------------------
  // Cache management
  // ---------------------------------------------------------------------------
  'maintenance.cache.title': 'Cache Management',
  'maintenance.cache.subtitle': 'Diagnostic actions, not repairs.',
  /*
   * Each parenthesis is the consequence of clearing that cache, which is why none of the three is
   * offered. Dropping them would leave three unexplained absences.
   */
  'maintenance.cache.leftAlone':
    'Three other caches are left alone deliberately: the API rate-limit counters (clearing them would let a caller reset its own limit), the Digest nonce store (it would reopen the replay window on the ingest path), and the bulk import job map (a running import would lose its place).',
  'maintenance.cache.config': 'Configuration cache',
  'maintenance.cache.config.detail':
    'API configuration, security policy, maintenance mode and log level. All of them expire on their own within 1–30 seconds, so this only shortens that.',
  'maintenance.cache.devices': 'Terminal clients',
  'maintenance.cache.devices.detail':
    'Forces every terminal to shake hands again. This is the one that genuinely helps after a terminal has been rebooted or its credentials changed.',
  'maintenance.cache.all': 'Clear everything',
  'maintenance.cache.all.detail': 'Both of the above in one action.',
  'maintenance.cache.action': 'Clear',
  'maintenance.cache.error': 'Could not clear the cache',
  'maintenance.cache.result': 'Cleared: {items}.',
  'maintenance.cache.item.apiConfig': 'API configuration',
  'maintenance.cache.item.securityPolicy': 'security policy',
  'maintenance.cache.item.maintenanceMode': 'maintenance mode',
  'maintenance.cache.item.logLevel': 'log level',
  'maintenance.cache.item.deviceClients': 'terminal clients',
  'maintenance.cache.note.config':
    'The configuration cache expires on its own within 1–30 seconds, so this only shortens that.',
  'maintenance.cache.note.devices': 'Terminal clients will shake hands again on the next request.',

  // ---------------------------------------------------------------------------
  // Recompute
  // ---------------------------------------------------------------------------
  'maintenance.recompute.title': 'Recompute Attendance',
  'maintenance.recompute.subtitle': 'Rebuilds attendance records from the raw scan log.',
  /*
   * This is the system's founding principle in one paragraph, so it is translated whole rather than
   * shortened to what the button does.
   */
  'maintenance.recompute.note':
    'This is why the scan log is stored immutably: after a terminal clock is corrected, a shift rule changes, or an ID mapping is fixed, the records can be regenerated with no original data lost. Running it twice gives the same result.',
  'maintenance.recompute.action': 'Recompute',
  'maintenance.recompute.result':
    '{records} records rebuilt for {staff} staff, {exceptions} exceptions raised.',
  'maintenance.recompute.error': 'Recompute failed',
  'maintenance.recompute.futureNote':
    'Future dates are ignored — a day that has not happened cannot be an absence.',

  // ---------------------------------------------------------------------------
  // Retention
  // ---------------------------------------------------------------------------
  'maintenance.retention.title': 'Data Retention & Automatic Purge',
  'maintenance.retention.subtitle':
    'How long scan logs are kept, and when aged ones are removed.',
  'maintenance.retention.purge': 'Purge now',
  'maintenance.retention.purge.busy': 'Purging…',
  'maintenance.retention.error.load': 'Could not read the retention policy',
  'maintenance.retention.error.purge': 'Purge failed',
  'maintenance.retention.error.trim': 'Could not trim the log',
  'maintenance.retention.policy.group': 'Retention Policy',
  'maintenance.retention.policy.summary': '{months} months · {schedule}',
  'maintenance.retention.policy.summary.auto': 'auto {time}',
  'maintenance.retention.policy.summary.manual': 'manual',
  'maintenance.retention.raw': 'Keep raw scan logs for',
  'maintenance.retention.raw.hint': 'This log is the evidence for pay already issued.',
  'maintenance.retention.months': 'months',
  'maintenance.retention.raw.floor':
    'Minimum {months} months — a month that has been purged cannot be recomputed',
  'maintenance.retention.pictures.minimum': 'Minimum 1',
  'maintenance.retention.pictures': 'Clear picture references after',
  'maintenance.retention.pictures.hint':
    'Pictures live on the terminal, not on this server. The terminal overwrites them itself, so this only removes links that were already going to fail.',
  'maintenance.retention.auto': 'Automatic purge',
  'maintenance.retention.auto.hint':
    'Off by default. While it is off, nothing is removed even once the retention period has passed.',
  'maintenance.retention.auto.switch': 'Run the purge every day',
  'maintenance.retention.hour': 'Hour it runs',
  'maintenance.retention.hour.hint':
    'The purge runs in batches and stops after a minute, so it does not hold the database — the remainder continues on the next pass. The activity log is trimmed in the same pass.',
  'maintenance.retention.hour.aria': 'Purge hour',
  'maintenance.retention.policy.save': 'Save the policy',

  'maintenance.retention.preview.group': 'What Would Be Removed Now',
  'maintenance.retention.preview.subtitle':
    'Computed against real data, before anything is removed.',
  'maintenance.retention.preview.total': 'Total scan logs stored',
  'maintenance.retention.preview.oldest': 'Oldest record',
  'maintenance.retention.preview.cutoff': 'Cut-off date',
  'maintenance.retention.preview.lastPurge': 'Last purge',
  'maintenance.retention.preview.never': 'Never',
  // `{punches}` is a conditional clause that carries its own leading space and full stop.
  'maintenance.retention.due':
    '{scans} would be removed permanently, and {pictures} picture references cleared.{punches}',
  'maintenance.retention.due.scans': '{count} scan logs',
  // The leading space belongs to this clause: it is appended mid-sentence.
  'maintenance.retention.due.punches':
    '{count} punches would lose their link to the evidence — the attendance records themselves remain, but that month can no longer be recomputed.',
  'maintenance.retention.nothingDue':
    'No data is past the retention period. Nothing would be removed.',
  'maintenance.retention.auditNote':
    'Every purge is recorded in both the Activity Log and the Audit Log with its cut-off date and totals, so a gap in the scan log can be explained later.',
  'maintenance.retention.trim': 'Trim the activity log now',
  'maintenance.retention.trim.hint':
    'Uses the retention period set above. The Audit Log is not touched.',
  'maintenance.retention.trim.result':
    '{count} activity log entries before {cutoff} removed.',
  'maintenance.retention.trim.note':
    'The Audit Log is not touched — it is the permanent record of what changed.',
  'maintenance.retention.purge.result':
    '{scans} scan logs removed, {pictures} picture references cleared, {links} exception links released in {seconds}s.',
  'maintenance.retention.purge.incomplete':
    'The single-pass time limit was reached. Run it again to continue with the remainder.',
  'maintenance.retention.confirm.title': 'Permanently remove aged data?',
  'maintenance.retention.confirm.body':
    '{count} scan logs before {cutoff} will be removed. This cannot be undone and no backup is taken first.',
  'maintenance.retention.confirm.note':
    'Run a backup first if you are not certain. After this, a pay dispute for that month can no longer be answered from the terminal log.',
  'maintenance.retention.confirm.submit': 'Yes, remove them',

  // ---------------------------------------------------------------------------
  // Recent logs & system health
  // ---------------------------------------------------------------------------
  'maintenance.recentLogs.title': 'Recent System Logs',
  'maintenance.recentLogs.subtitle': 'The last 25 entries. Full filters are under Settings › Logs.',
  'maintenance.recentLogs.empty': 'No entries.',

  'maintenance.health.title': 'System Health',
  'maintenance.health.subtitle': 'Measured, not read from the configuration.',
  'maintenance.health.error': 'Could not read the system health',
  'maintenance.health.database': 'Database',
  'maintenance.health.database.ok': 'Connected · {latency}ms',
  'maintenance.health.database.fail': 'Failed',
  'maintenance.health.storage': 'File storage',
  'maintenance.health.storage.ok': 'Writable',
  'maintenance.health.storage.fail': 'Not writable',
  'maintenance.health.mode': 'Maintenance mode',
  'maintenance.health.backup': 'Backup',
  'maintenance.health.backup.value': '{count} files · {days} days ago',
  'maintenance.health.backup.scheduled': 'Scheduled',
  'maintenance.health.backup.unscheduled': 'Not scheduled',
  'maintenance.health.email': 'Email (SMTP)',
  'maintenance.health.email.value': '{count} active profiles',
  'maintenance.health.logs': 'Activity log',
  'maintenance.health.logs.value': '{count} entries',
  'maintenance.health.logs.detail': 'Audit {audit} · {days} days retention',
  'maintenance.health.memory': 'Memory',
  'maintenance.health.memory.value': '{used} / {total}',
  // RSS and Node are technical identifiers.
  'maintenance.health.memory.detail': 'RSS {rss} · Node {version}',
  'maintenance.health.uptime': 'Process uptime',
  'maintenance.health.orphans': 'Unreferenced branding files',
  'maintenance.health.orphans.detail': 'Left over from earlier uploads',
  // `h` for days and `j` for hours in the source become `d` and `h`.
  'maintenance.uptime.days': '{days}d {hours}h',
  'maintenance.uptime.hours': '{hours}h {minutes}m',
  'maintenance.uptime.minutes': '{minutes}m',
};

/** Batch 7a: the Integrations shell, email profiles, SMS and Telegram. */
export const EN_LABELS_CHANNELS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Integrations shell
  // ---------------------------------------------------------------------------
  'integration.title': 'Integrations',
  'integration.subtitle':
    'Outbound channels for notifications and external access. Credentials are encrypted before storage and are never shown again.',
  'integration.tabs.aria': 'Integration channels',
  'integration.tab.email': 'Email',
  'integration.tab.sms': 'SMS',
  'integration.tab.telegram': 'Telegram',
  'security.twoFactor.without': 'Active admin accounts without 2FA',
  'security.range': 'Between {min} and {max}. Default: {value}.',
  'api.enable': 'Enable the public API',
  'integration.tab.webhooks': 'Webhooks',
  'integration.tab.tokens': 'API Tokens',
  'integration.tab.access': 'API',
  'integration.tab.security': 'Security',
  'integration.tab.holidays': 'Public Holidays',
  'integration.notice.saved': 'Integration settings saved.',
  /*
   * `{emphasis}` carries the mode line below. The point of the paragraph is that a LAN installation
   * keeps recording attendance when the line drops, so these channels are additions rather than
   * dependencies.
   */
  'integration.lan.note':
    '{emphasis} Every channel below needs the internet. A LAN installation is designed so attendance keeps working when the line drops — treat these channels as additions, not as something to rely on. Attendance recording itself does not depend on them.',
  'integration.lan.note.emphasis': 'Current mode: direct (LAN).',

  'integration.holiday.title': 'Public holiday source',
  'integration.holiday.subtitle':
    'Public holidays affect pay, so the list is entered and checked by a person.',
  'integration.holiday.managed':
    'The actual list is managed under {link}. Sarawak holidays differ from other states and Islamic holiday dates can move on a late announcement.',
  'integration.holiday.managed.link': 'Schedule › Public Holidays',
  /*
   * Four keys were here: `autoOff`, `warning`, `url` and `url.hint` — a notice saying automatic import
   * was not switched on, plus a text box for a feed URL that nothing read.
   *
   * The tab now syncs from the gazette for the states that are ticked, so the notice describes a state
   * the screen is no longer in, and the URL box was a control pointing at nothing. The consequence that
   * made the warning worth having is still stated, in `integration.holiday.offices.warning`, against
   * the choice it actually applies to.
   */
  'integration.holiday.timezone': 'Calculation timezone: {timezone}',

  // ---------------------------------------------------------------------------
  // Email profiles
  // ---------------------------------------------------------------------------
  'emailProfile.subtitle':
    'The SMTP profiles used for system email. Each notification sends through the profile that matches it — HR notices from HR, support tickets from Support.',
  'emailProfile.error.load': 'Could not load email profiles',
  'emailProfile.error.save': 'Could not save the profile',
  'emailProfile.error.test': 'Could not run the test',
  'emailProfile.created': 'Profile “{name}” created. Send a test to confirm it works.',
  'emailProfile.saved': 'Profile “{name}” saved.',
  'emailProfile.removed': 'Profile “{name}” removed.',
  'emailProfile.test.sent': 'Test email sent to {recipient}.',
  'emailProfile.test.failed': 'The test failed.',
  'emailProfile.select': 'Choose a profile:',
  'emailProfile.action.add.aria': 'Add an email profile',
  'emailProfile.none':
    'No email profiles yet. Press {newButton} to add the first one. Until a profile is configured and tested, no system email can be sent.',

  'emailProfile.group.sender': 'Profile & Sender',
  'emailProfile.group.sender.new': 'New profile — not saved yet.',
  'emailProfile.key': 'Profile key',
  'emailProfile.key.hintNew':
    'Used in code to select this profile. Cannot be changed once saved.',
  'emailProfile.key.hint': 'Used in code to select this profile. Cannot be changed.',
  'emailProfile.name': 'Profile name',
  'emailProfile.fromName': 'Sender name',
  'emailProfile.fromName.hint': 'The name recipients see.',
  'emailProfile.fromEmail': 'Sender email',
  'emailProfile.replyTo': 'Reply-to',
  'emailProfile.replyTo.hint':
    'Optional. Where replies should go if not to the sender address.',
  'emailProfile.status': 'Status',
  'emailProfile.status.hint':
    'An inactive profile is skipped, and anything that needs it stops sending.',
  'emailProfile.status.switch': 'This profile is active',

  'emailProfile.group.smtp': 'SMTP Server',
  'emailProfile.provider': 'Provider',
  'emailProfile.provider.hint':
    'Choosing a provider fills in the host, port and encryption below.',
  'emailProfile.host': 'Host',
  'emailProfile.port': 'Port',
  'emailProfile.port.hint': '587 for TLS, 465 for SSL, 25 for none.',
  'emailProfile.encryption': 'Encryption',
  /*
   * The reason it is stored explicitly rather than inferred: relays genuinely run on non-standard
   * ports, and a guess produces a handshake error nobody can read.
   */
  'emailProfile.encryption.hint':
    'Stored explicitly rather than guessed from the port — relays are genuinely configured on non-standard ports, and a guess produces a handshake error nobody can read.',
  'emailProfile.timeout': 'Timeout',
  'emailProfile.timeout.hint': 'Seconds to wait for the server to answer.',
  'emailProfile.maxRetries': 'Maximum attempts',
  'emailProfile.maxRetries.hint':
    'Only transient failures are retried. A rejected password is rejected the same way on every attempt.',

  'emailProfile.group.auth': 'Authentication',
  'emailProfile.authenticate': 'Authenticate',
  'emailProfile.authenticate.hint':
    'Switch off for an internal relay that authorises by source address.',
  'emailProfile.authenticate.switch': 'Sign in to the SMTP server',
  'emailProfile.username': 'Username',
  'emailProfile.password': 'Password',
  'emailProfile.password.hint':
    'Encrypted before storage and never returned to the browser.',
  'emailProfile.password.stored': 'Stored — leave blank to keep it',

  'emailProfile.group.test': 'Test This Profile',
  /*
   * The last clause names the failure that actually happens in practice — the relay refusing the
   * sender address — which is why verifying credentials is not enough.
   */
  'emailProfile.group.test.subtitle':
    'Sends a real email. Verifying the credentials alone does not prove the relay will accept this sender address — that is what genuinely fails in practice.',
  'emailProfile.test.lastResult': 'Last result',
  'emailProfile.test.recipient': 'Recipient',
  'emailProfile.test.recipient.hint': 'Leave blank to send to {address}.',
  'emailProfile.test.recipient.aria': 'Test recipient',
  'emailProfile.test.submit': 'Send test',
  'emailProfile.test.inactive':
    'This profile is inactive, so testing is disabled. Switch the status on above and save before testing — otherwise the test would pass against something that will not send anyway.',
  // `{emphasis}` carries the word below, already wrapped in a <strong>.

  'emailProfile.remove.title': 'Remove profile “{name}”?',
  'emailProfile.remove.body':
    'Any notification that selects {key} will stop sending, and it stops silently. If you only want to pause it, switch its status off instead.',
  'emailProfile.remove.submit': 'Remove profile',

  // ---------------------------------------------------------------------------
  // SMS via Infobip
  // ---------------------------------------------------------------------------
  // Infobip is the gateway's name and stays throughout.
  'sms.title': 'SMS via Infobip',
  'sms.error.load': 'Could not load the SMS settings',
  'sms.error.clear': 'Could not remove the key',
  'sms.error.test': 'Could not run the test',
  'sms.saved': 'SMS settings saved.',
  'sms.cleared':
    'API key removed. The channel was switched off at the same time — it cannot send without a key.',
  'sms.test.sent': 'Test SMS sent.',
  'sms.test.failed': 'The test failed.',
  // The portal path and the scope name are Infobip's own wording and stay.
  'sms.hint':
    'Get an API key from the Infobip portal: Account Settings › API Keys, with the {scope} scope. The base URL is unique to your account — it is not {wrongHost}.',
  'sms.apiKey': 'API key',
  'sms.apiKey.hint': 'Encrypted before storage and never returned to the browser.',
  'sms.apiKey.aria': 'Infobip API key',
  'sms.apiKey.stored': 'Stored — leave blank to keep it',
  'sms.apiKey.clear': 'Remove the stored key',
  'sms.baseUrl': 'Base URL',
  'sms.baseUrl.hint': 'The Infobip API host unique to your account.',
  'sms.senderId': 'Sender ID',
  'sms.senderId.hint':
    'A sender registered with Infobip — a short code or alphanumeric. During a trial, use ServiceSMS.',
  /*
   * The failure mode is the point: the API accepts it, the carrier drops it, and there is no error
   * anywhere to find.
   */
  'sms.senderId.note':
    'An unregistered sender ID is accepted by the API and then dropped by the carrier — with no error anywhere. Confirm it is registered on your Infobip account.',
  'sms.group.triggers': 'Notification Triggers',
  'sms.group.triggers.subtitle':
    'System events that send an SMS to the phone number of the staff member concerned.',
  'sms.triggers.count': '{count} selected',
  'sms.disabled.hint':
    'The channel is off: settings are saved but no SMS is sent, including by the triggers above.',
  'sms.group.test': 'Send a Test SMS',
  'sms.group.test.subtitle':
    'Sends a real message through Infobip. It is billed like any other SMS.',
  'sms.test.lastResult': 'Last result',
  'sms.test.phone': 'Phone number',
  // The Malaysian dialling forms are literal examples and stay as digits.
  'sms.test.phone.hint': 'Include the country code. 012… is converted to 6012… automatically.',
  'sms.test.phone.aria': 'Test phone number',
  'sms.test.message': 'Message',
  'sms.test.message.aria': 'Test message',
  'sms.test.default': 'This is a test SMS from Pin TAMs, Hospital Sibu.',
  'sms.test.submit': 'Send test',
  'sms.segments.characters': '{count}/{limit} characters',
  'sms.segments.billed': '{count} segments billed',
  // GSM is the character-set standard and stays.
  'sms.segments.unicode': 'contains non-GSM characters, so the limit drops to 70',
  'sms.test.mustEnable':
    'Switch the channel on and save before testing — a test that passes against a disabled channel confirms something that will not send anyway.',

  // ---------------------------------------------------------------------------
  // Telegram
  // ---------------------------------------------------------------------------
  'telegram.title': 'Telegram Notifications',
  'telegram.error.load': 'Could not load the Telegram settings',
  'telegram.error.clear': 'Could not remove the token',
  'telegram.error.verify': 'Could not verify the token',
  'telegram.error.test': 'Could not run the test',
  'telegram.saved.unverified':
    'Settings saved. The bot name could not be read — verify the token to get it.',
  'telegram.saved.withBot': 'Settings saved. Bot: @{username}',
  'telegram.cleared':
    'Bot token removed. The channel was switched off at the same time — it cannot send without a token.',
  'telegram.verify.ok': 'The token is valid. Bot: {name}',
  'telegram.verify.failed': 'The token could not be verified.',
  'telegram.test.sent': 'Test message sent.',
  'telegram.test.failed': 'The test failed.',
  // `{botFather}` carries @BotFather; the two channel slots carry the example forms.
  'telegram.hint':
    'Message {botFather} to create a bot and get its token. Add that bot to your channel as an administrator, then use the channel name ({channelName}) or its numeric ID ({channelId}).',
  'telegram.botToken': 'Bot token',
  'telegram.botToken.hint':
    'Encrypted before storage. Anybody holding it can send as this bot.',
  'telegram.botToken.stored': 'Stored — leave blank to keep it',
  'telegram.botToken.clear': 'Remove the stored token',
  'telegram.botUsername': 'Bot username',
  'telegram.botUsername.hint':
    'Read from Telegram when the token is verified, not typed in.',
  'telegram.botUsername.none': '— not verified —',
  'telegram.chatId': 'Channel ID',
  'telegram.chatId.hint':
    'Where messages are posted. The bot must be an administrator of that channel.',
  'telegram.ownerUserId': 'Owner user ID',
  // `/start` is a Telegram command and stays.
  'telegram.ownerUserId.hint':
    'Optional. A numeric Telegram ID for direct alerts. A bot cannot start a conversation until that person sends it /start.',
  'telegram.ownerUsername': 'Owner username',
  'telegram.ownerUsername.hint': 'Optional. For reference only.',
  'telegram.group.triggers': 'Notification Triggers',
  'telegram.group.triggers.subtitle':
    'System events that post a message to the Telegram channel.',
  'telegram.triggers.count': '{count} selected',
  'telegram.disabled.hint':
    'The channel is off: settings are saved but no message is sent, including by the triggers above.',
  'telegram.group.test': 'Test the Connection',
  'telegram.test.lastResult': 'Last result',
  'telegram.action.verify': 'Verify the bot token',
  'telegram.action.send': 'Send to the channel',
  /*
   * The two slots carry the button names. The last sentence is the diagnostic this paragraph exists
   * for: a valid token that cannot post means the bot was never made a channel administrator.
   */
  'telegram.test.note':
    '{verify} only proves the token is valid — it sends nothing. {send} proves the bot is genuinely allowed to post there. A valid token that fails to post means the bot has not been made a channel administrator.',
  'telegram.test.note.verify': 'Verify the token',
  'telegram.test.note.send': 'Send to the channel',
};

/** Batch 7b: public API configuration, API tokens, and the shared notification triggers. */
export const EN_LABELS_API: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Public API configuration
  // ---------------------------------------------------------------------------
  'api.error.load': 'Could not load the API configuration',
  'api.notice.saved.on': 'Configuration saved. The public API is now answering requests.',
  'api.notice.saved.off':
    'Configuration saved. The public API is off — every one of its endpoints answers 404.',
  /*
   * `{emphasis}` carries the refusal below. The guard genuinely rejects this combination with a 409,
   * so the wording has to say it will not be saved rather than merely warn about it.
   */
  'api.wideOpen':
    'This combination {emphasis}: enabled, no token required, and no IP whitelist means the entire staff directory is open to anything that can reach this port. Switch on “Require a token”, or restrict it to specific addresses.',
  'api.wideOpen.emphasis': 'will not be saved',
  'api.access.group': 'Access',
  // `{code}` carries the status code.
  'api.access.note':
    'When it is off, every endpoint answers {code} rather than 403. An endpoint that admits it exists is an endpoint worth trying again with a longer word list.',
  'api.requireToken': 'Require a token',
  'api.requireToken.hint':
    'Without this, anybody who can reach this port can read. Only reasonable behind an IP whitelist on an isolated VLAN.',
  'api.requireToken.switch': 'Every request must carry a token',
  'api.logRequests': 'Log every request',
  'api.logRequests.hint':
    'Rejections are always logged even with this off — this setting only controls the noise from successful traffic.',
  'api.logRequests.switch': 'Record successful requests',
  'api.baseUrl': 'Base address',
  'api.baseUrl.hint': 'The path callers should target.',
  'api.endpoints.group': 'Available Endpoints',
  'api.endpoints.subtitle': 'Read-only, and small on purpose.',
  'api.endpoints.privacy':
    'NRIC numbers, phone numbers, email addresses and leave reasons are not sent: that is personal data with no stated purpose here.',
  // Lowercase prose, sits inside a scope line.
  'api.scope.anyToken': 'any valid token',
  'api.rate.group': 'Rate Limit & IP Filter',
  'api.rate.subtitle': 'Counted per token where there is one, per address otherwise.',
  // Mid-sentence clause: keeps its own leading space and separator.
  'api.rate.enable': 'Limit the request rate',
  'api.rate.perMinute': 'Requests per minute',
  'api.rate.perMinute.hint':
    'One noisy integration cannot consume everyone else’s allowance, because the count is tied to the token and not to the address.',
  'api.rate.perMinute.unit': 'per minute',
  'api.whitelist': 'IP whitelist',
  'api.whitelist.hint':
    'One address or CIDR per line, IPv4 or IPv6. Empty means no address restriction.',
  'api.whitelist.count':
    '{count} entries. Addresses outside this list receive 404, not 403 — an address that is not allowed should not learn the endpoint exists.',
  'api.cors.group': 'CORS',
  'api.cors.subtitle': 'Origins allowed to call from inside a browser.',
  /*
   * The two slots carry phrases already wrapped in <strong>. The last sentence is the whole point:
   * CORS is not a control, and reading it as one leaves the API open while looking configured.
   */
  'api.cors.note':
    'CORS is enforced by the {browser}, not by this server. It restricts pages running in somebody’s browser and does nothing at all to a server-to-server caller. This is {notAccessControl} — the token and the IP whitelist above are the controls.',
  'api.cors.note.browser': 'browser',
  'api.cors.note.notAccessControl': 'not access control',
  'api.cors.allowAll': 'Allow all origins',
  'api.cors.allowAll.hint': 'Sends Access-Control-Allow-Origin: *',
  'api.cors.origins': 'Allowed origins',
  'api.cors.origins.hint':
    'One per line, scheme and host with no path. Example: https://portal.hospital.local',
  'api.install.mode': 'Connection mode',
  'api.install.mode.hint': 'Set in the environment file, not here.',
  /*
   * Stated rather than assumed because it changes what every setting above is worth: on a LAN
   * install the API is not reachable from outside to begin with.
   */
  'api.install.mode.lanNote':
    'On a LAN installation this API is only reachable from inside the hospital network to begin with. That changes what every setting above is worth, so it is stated rather than assumed.',

  // ---------------------------------------------------------------------------
  // API tokens
  // ---------------------------------------------------------------------------
  'token.rotate.title': 'Rotate the token “{name}”?',
  'token.rotate.body':
    'A new token is issued with the same scopes and shown once. {prefix} keeps working for {hours} more hours, then is refused.',
  'token.rotate.submit': 'Rotate token',
  'token.revoke.title': 'Revoke the token “{name}”?',
  'token.revoke.body':
    'Every integration holding {prefix} is refused on its next request. Revoking cannot be undone — issue a new token if the integration is still needed.',
  'token.revoke.submit': 'Revoke token',
  'token.create.days': 'Valid for (days)',
  'token.subtitle':
    'One token per integration. The value is shown once, when it is issued.',
  'token.action.new': 'New Token',
  'token.search': 'Search a name or prefix…',
  'token.empty':
    'No tokens. Issue one when an integration genuinely needs to read this data.',
  'token.error.load': 'Could not load the tokens',
  'token.error.create': 'Could not create the token',
  'token.notice.revoked':
    '{prefix} revoked. The next request carrying that token is refused.',
  'token.notice.removed': '{prefix} removed.',
  /*
   * `{rotate}` carries the word below. The last clause is the reason rotation exists as its own
   * action: a lost token cannot be read back, so replacing it is the only remedy.
   */
  'token.hashNote':
    'Stored as a SHA-256 hash, so a database dump does not hand over API access and the value cannot be read back even by an administrator. If a token goes missing, {rotate} — that is why rotation exists as an action of its own.',
  'token.hashNote.rotate': 'rotate it',
  'token.column.name': 'Name',
  'token.column.scopes': 'Scopes',
  'token.column.lastUsed': 'Last used',
  'token.column.expires': 'Expires',
  'token.row.neverUsed': 'Never used',
  'token.row.noExpiry': 'No expiry',
  'token.row.rotate':
    'Rotate token — a replacement is issued, the old one stays valid through the grace period',
  'token.row.rotate.blocked': 'Only an active token can be rotated',
  'token.row.revoke': 'Revoke token — takes effect immediately',
  'token.row.revoke.done': 'This token is already revoked',
  'token.row.remove': 'Remove the token row',
  'token.row.remove.blocked': 'Revoke it first before it can be removed',
  'token.row.expand': 'token details',
  'token.detail.requests': 'Total requests',
  'token.detail.lastIp': 'Last address',
  'token.detail.rate': 'Rate this minute',
  'token.detail.rate.none': 'No requests',
  'token.detail.rate.count': '{count} requests',
  'token.detail.rotatedAt': 'Rotated at',
  'token.detail.rotatedTo': 'Replaced by',
  'token.detail.graceEnds': 'Grace period ends',
  'token.detail.revokedAt': 'Revoked',
  'token.detail.scopes': 'Scopes',
  'token.reveal.new': 'New API token',
  'token.reveal.rotated': 'Replacement token',
  'token.reveal.label': 'Token',
  'token.reveal.note.new':
    'This is the only time this value is shown. No endpoint returns it again.',
  'token.reveal.note.rotated':
    'The old token is still valid through the grace period. Update your integration before it ends.',
  'token.reveal.note.rotated.until':
    'The old token stays valid until {until}. Update your integration before then — after that it is refused.',
  // The two slots carry the header forms; they are masks and stay as they are.
  'token.reveal.hint': 'Send it as {bearer} or {apiKey}.',
  'token.remove.title': 'Remove token "{name}"?',
  /*
   * The argument against removing the row: the activity log still names the prefix, so deleting the
   * row leaves entries nobody can explain.
   */
  'token.remove.body':
    'This token is already revoked, so no integration can still use it. Removing its row loses the record of what it was allowed to do, while the activity log still refers to prefix {prefix}.',
  'token.create.title': 'New API token',
  'token.create.description': 'Read-only scopes. No write scope is offered.',
  'token.create.submit': 'Issue token',
  'token.create.name': 'Name',
  'token.create.name.hint':
    'Who this token is for. A clear name is the only way to know what breaks when you revoke it.',
  'token.create.name.placeholder': 'e.g. HR Portal — attendance reads',
  'token.create.validity.hint':
    'A token with no expiry stays valid until somebody revokes it by hand, including after whoever issued it has moved on.',
  'token.create.neverExpires': 'No expiry date',
  'token.create.scopes.chosen': '{count} selected',
  /*
   * `{view}` and `{export}` carry the scope action names. The reason is the second sentence: a write
   * scope would let a token change attendance with nobody attached to the change.
   */
  'token.create.scopes.note':
    'Only {view} and {export} are offered. A write scope would let a token change attendance with nobody attached to that change, and the audit trail is built on there always being somebody.',
  // The dash belongs to this label, not to the caller that joins the two halves.
  'token.scope.label': '{screen} — {action}',

  // ---------------------------------------------------------------------------
  // Notification triggers, shared by the SMS, Telegram and webhook channels
  // ---------------------------------------------------------------------------
  'trigger.leave.requested': 'New leave request',
  'trigger.leave.requested.detail':
    'Applicant name, leave type, the dates, and how many working days are charged.',
  'trigger.leave.approved': 'Leave approved',
  'trigger.leave.approved.detail':
    'Who was approved, by whom, and how many calendar days were written to the roster.',
  'trigger.leave.rejected': 'Leave rejected',
  'trigger.leave.rejected.detail':
    'The rejection reason is included — it is the only thing the applicant can act on.',
  'trigger.leave.cancelled': 'Leave cancelled',
  'trigger.leave.cancelled.detail':
    'Includes the reminder that the original shifts are not restored.',
  'trigger.attendance.exception': 'Attendance exception',
  'trigger.attendance.exception.detail':
    'A day the engine could not resolve. Prone to noise — one faulty terminal can generate hundreds in a day.',
  'trigger.device.offline': 'Terminal lost connection',
  'trigger.device.offline.detail':
    'Current scans are not received until the connection returns.',
  'trigger.device.clockDrift': 'Terminal clock drifted',
  'trigger.device.clockDrift.detail':
    'The one fault that corrupts every record without producing an error anywhere. Worth switching on.',
  'trigger.payroll.exported': 'Payroll export generated',
  'trigger.payroll.exported.detail':
    'Who generated it, which period, and how many exceptions are still unresolved.',
  'trigger.notWired': 'not wired yet',
  'trigger.overtime.approved': 'Overtime approved',
  'trigger.overtime.approved.detail':
    'The rate chosen and the amount payable. A mid-level approval says still pending, not approved.',
  'trigger.overtime.rejected': 'Overtime rejected',
  'trigger.overtime.rejected.detail': 'The rejection reason is included.',
  'trigger.claim.approved': 'Claim approved',
  'trigger.claim.approved.detail':
    'The approved amount, which can be less than what was claimed when a category cap applies.',
  'trigger.claim.rejected': 'Claim rejected',
  'trigger.claim.rejected.detail': 'The rejection reason is included.',
  'trigger.expense.approved': 'Expense approved',
  'trigger.expense.approved.detail':
    'Includes the payee name, so the payment can be checked against the bank statement.',
  'trigger.expense.rejected': 'Expense rejected',
  'trigger.expense.rejected.detail': 'The rejection reason is included.',
  'trigger.applicant.offered': 'Job offer approved',
  'trigger.applicant.offered.detail':
    'Sent to the candidate, not to staff. A mid-level approval says still pending — an offer that is not fully approved has not been made.',
  'trigger.applicant.rejected': 'Application unsuccessful',
  'trigger.applicant.rejected.detail':
    'The wording matters: the recipient is an outsider.',
  'trigger.payroll.paid': 'Salary paid',
  'trigger.payroll.paid.detail':
    'One message to each person paid, with net pay and the payslip number. Raised when a period is marked paid, not when it is approved — approval does not move money.',
  'trigger.payroll.awardDecided': 'Bonus or commission decided',
  'trigger.payroll.awardDecided.detail':
    'The amount, the period that will pay it, and the decision note.',
  'trigger.payroll.lendingApproved': 'Loan or advance approved',
  'trigger.payroll.lendingApproved.detail':
    'The monthly instalment and the first deduction date — a deduction that appears without warning reads as a mistake.',
  'trigger.kpi.reviewAssigned': 'Review assigned',
  'trigger.kpi.reviewAssigned.detail':
    'To the reviewer: who needs reviewing, which template, and the due date.',
  'trigger.kpi.finalised': 'Review finalised',
  'trigger.kpi.finalised.detail':
    'To the person reviewed: the score, the grade, and the reviewer’s name.',
  'trigger.justification.decided': 'Attendance justification decided',
  'trigger.justification.decided.detail':
    'To the staff member who submitted the reason: approved, rejected, or sent back for correction. There is no notification for submissions — supervisors see a live count on the menu, and one message per submission would arrive dozens at a time at the start of the month.',
};

/** Batch 7c: outbound webhook subscriptions, signing secrets and the delivery log. */
export const EN_LABELS_WEBHOOK: Partial<Record<LabelKey, string>> = {
  'webhook.regenerate.title': 'Generate a new key for “{name}”?',
  'webhook.regenerate.body':
    'The old key stops being valid at once. The receiver refuses every delivery until it is updated with the new key, which is shown once.',
  'webhook.regenerate.submit': 'Generate new key',
  'webhook.subtitle':
    'Events pushed out to your URL, signed so the receiver can prove they came from here.',
  'webhook.action.add': 'New Webhook',
  'webhook.error.load': 'Could not load the webhooks',
  'webhook.error.test': 'Could not run the test',
  'webhook.error.status': 'Could not change the status',
  'webhook.error.save': 'Could not save the webhook',
  'webhook.error.deliveries': 'Could not load the log',
  // Chips are uppercased by CSS in Malay too; the words stay uppercase here.
  'webhook.chip.active': 'ACTIVE',
  'webhook.chip.off': 'DISABLED',
  'webhook.chip.broken': 'AUTO-DISABLED',
  'webhook.search': 'Search a name or URL…',
  /*
   * The four slots carry the header name, its format, the signed material and the tolerance. The last
   * clause is the reason the timestamp is inside the signed material rather than beside it.
   */
  'webhook.signature':
    'Every request carries {header} in the form {format}, an HMAC-SHA256 over {payload}. The timestamp sits inside the signed material, so a captured request expires after {seconds} seconds — a signature over the body alone is still correct when replayed a month later. Compare it in constant time.',
  'webhook.empty':
    'No webhooks. Add one when an external system needs to know when something happens here.',
  'webhook.column.name': 'Name',
  'webhook.column.events': 'Events',
  'webhook.column.lastSent': 'Last sent',
  'webhook.status.autoOff': 'AUTO-DISABLED',
  'webhook.status.active': 'ACTIVE',
  'webhook.status.off': 'DISABLED',
  'webhook.failures': '{count} consecutive failures',
  'webhook.never': 'Never',
  'webhook.action.test': 'Send a signed test event',
  'webhook.action.edit': 'Edit webhook',
  'webhook.action.regenerate':
    'Generate a new signing secret — the old one stops working immediately',
  'webhook.action.disable': 'Disable webhook',
  'webhook.action.enable': 'Re-enable webhook',
  'webhook.action.remove': 'Remove webhook',
  'webhook.expand': 'delivery log',
  'webhook.test.ok': '{name}: the receiver answered HTTP {status} in {duration}ms.',
  'webhook.test.failed': '{name}: failed on attempt {attempt} — {reason}',
  'webhook.test.unknownReason': 'reason unknown',
  'webhook.enabled': '{name} enabled. The failure count was cleared.',
  'webhook.disabled': '{name} disabled. No events are sent to it.',
  'webhook.removed': '{name} removed.',
  /*
   * `{noRetry}` and `{retried}` carry the two retry rules. The auto-disable reasoning is the last
   * sentence and is the point: an endless retry loop looks like an outbound scan.
   */
  'webhook.retry.note':
    'A {noRetry} — the receiver understood the request and refused it, so sending it three more times only produces three more entries in their log. {retried} After 20 consecutive failures the subscription disables itself: an endless retry loop against a host that has been gone a week is indistinguishable from an outbound scan, and the receiver’s firewall notices first.',
  'webhook.retry.note.noRetry': '4xx is not retried',
  'webhook.retry.note.retried': '5xx and network failures are retried three times.',
  'webhook.secret.titleNew': 'Webhook signing secret',
  'webhook.secret.titleRegenerated': 'New signing secret',
  'webhook.secret.label': 'Signing secret',
  'webhook.secret.noteNew':
    'This is the only time this secret is shown. The receiver needs it to verify the signature; if it is lost, generate a new one.',
  'webhook.secret.noteRegenerated':
    'The old secret no longer works. Your receiver will reject every delivery until it is updated with this value.',
  'webhook.secret.hint':
    'Store it on your receiver, not here. It is encrypted before storage and is not returned by any endpoint.',
  'webhook.remove.title': 'Remove webhook "{name}"?',
  'webhook.remove.body':
    'Its delivery log goes with it. If you only want to stop it for a while, disable the subscription instead — the log stays and the signing secret does not change.',
  'webhook.detail.subscribed': 'Subscribed to',
  'webhook.detail.recent': 'Recent deliveries',
  'webhook.detail.loading': 'Loading…',
  'webhook.detail.none': 'No deliveries yet.',
  'webhook.detail.error': 'ERROR',
  'webhook.detail.attempt': 'attempt {count}',
  'webhook.detail.duration': '{ms}ms',
  'webhook.form.titleNew': 'New webhook',
  'webhook.form.titleEdit': 'Edit "{name}"',
  'webhook.form.description':
    'The URL is checked before it is saved, and checked again on every delivery.',
  'webhook.form.name': 'Name',
  'webhook.form.name.hint': 'Which system receives this.',
  'webhook.form.name.aria': 'Webhook name',
  'webhook.form.name.placeholder': 'e.g. HR Portal — leave updates',
  'webhook.form.url': 'Receiver URL',
  'webhook.form.url.hint':
    'https is required for public addresses. http is only allowed to private ranges, where the traffic does not leave the site.',
  'webhook.form.active': 'Active',
  'webhook.form.active.hint':
    'When switched off, the subscription stays but nothing is sent.',
  'webhook.form.active.switch': 'Webhook is active',
  // `{address}` carries the metadata endpoint address, which is a literal and stays.
  'webhook.form.ssrf':
    'Host names are resolved through DNS before being accepted, rather than matched as text. A check over the URL text can be bypassed by any name pointing at {address} — the cloud metadata endpoint that hands instance credentials to anybody who asks, with no authentication.',
  'webhook.form.events': 'Events',
  'webhook.form.events.count': '{count} selected',
  'webhook.form.submitNew': 'Create webhook',
};

/** Batch 8a: recruitment — job postings, applicants, offers and hiring. */
export const EN_LABELS_RECRUIT: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Job postings
  // ---------------------------------------------------------------------------
  'recruit.posting.title': 'Job Postings',
  'recruit.posting.subtitle':
    'A posting is created as a draft. Publishing is a separate action, and closing is not deleting — applicants still need to name the posting they applied for.',
  'recruit.posting.status.draft': 'Draft',
  'recruit.posting.status.published': 'Published',
  'recruit.posting.status.closed': 'Closed',
  'recruit.posting.column.code': 'Code',
  'recruit.posting.column.title': 'Position',
  'recruit.posting.column.department': 'Department',
  'recruit.posting.column.positions': 'Vacancies',
  'recruit.posting.column.applicants': 'Applicants',
  'recruit.posting.column.opened': 'Opened',
  'recruit.posting.column.closes': 'Closes',
  'recruit.posting.filled': '{hired} of {positions}',
  'recruit.posting.empty': 'No job postings.',
  'recruit.posting.error.load': 'The posting list could not be loaded.',
  'recruit.posting.action.new': 'New Posting',
  'recruit.posting.action.publish': 'Publish',
  'recruit.posting.action.close': 'Close posting',
  'recruit.posting.action.edit': 'Edit posting',
  'recruit.posting.action.delete': 'Remove posting',
  'recruit.posting.action.view': 'View',
  /*
   * The arrows are the lifecycle drawn as a diagram and stay as arrows. The last clause is the reason
   * closing is one-way: reopening would extend a closing date some candidates were already told had
   * passed.
   */
  'recruit.posting.note.forward':
    'A posting’s lifecycle only moves forward: draft → published → closed. A closed posting is not reopened, because that would extend a closing date some candidates have already been told has passed.',
  'recruit.posting.note.locked':
    'A closed posting cannot be edited — candidates applied on the basis of what it said.',
  'recruit.posting.form.code': 'Posting code',
  'recruit.posting.form.code.hint':
    'Short and fixed — this is what a candidate quotes on the phone.',
  'recruit.posting.form.jobTitle': 'Position',
  'recruit.posting.form.department': 'Department',
  'recruit.posting.form.location': 'Location',
  'recruit.posting.form.positions': 'Number of vacancies',
  'recruit.posting.form.employmentType': 'Employment type',
  'recruit.posting.form.salaryMin': 'Minimum salary (RM)',
  'recruit.posting.form.salaryMax': 'Maximum salary (RM)',
  'recruit.posting.form.salary.hint': 'Leave both blank if the range is not advertised.',
  'recruit.posting.form.openedOn': 'Opening date',
  'recruit.posting.form.closesOn': 'Closing date',
  'recruit.posting.form.closesOn.hint': 'Leave blank for a posting with no closing date.',
  'recruit.posting.form.summary': 'Summary of duties',
  'recruit.posting.form.requirements': 'Requirements',
  'recruit.employment.permanent': 'Permanent',
  'recruit.employment.contract': 'Contract',
  'recruit.employment.temporary': 'Temporary',
  'recruit.employment.internship': 'Internship',

  // ---------------------------------------------------------------------------
  // Applicants
  // ---------------------------------------------------------------------------
  'recruit.applicant.title': 'Applicants',
  'recruit.applicant.subtitle':
    'A candidate is an outsider, not a staff member — they have no employee number, department or attendance. Hiring one creates a staff record from data that is already here.',
  'recruit.applicant.status.new': 'New',
  'recruit.applicant.status.screening': 'Screening',
  'recruit.applicant.status.interview': 'Interview',
  'recruit.applicant.status.offered': 'Offered',
  'recruit.applicant.status.hired': 'Hired',
  // Deliberately softer than "Rejected": the person reading it is an outsider.
  'recruit.applicant.status.rejected': 'Unsuccessful',
  'recruit.applicant.status.withdrawn': 'Withdrawn',
  'recruit.applicant.column.applicantNo': 'Applicant No.',
  'recruit.applicant.column.name': 'Name',
  'recruit.applicant.column.posting': 'Posting',
  'recruit.applicant.column.contact': 'Contact',
  'recruit.applicant.column.interview': 'Interview',
  'recruit.applicant.column.staff': 'Staff Record',
  'recruit.applicant.empty': 'No applicants.',
  'recruit.applicant.error.load': 'The applicant list could not be loaded.',
  'recruit.applicant.action.new': 'Record Applicant',
  'recruit.applicant.action.advance': 'Advance stage',
  'recruit.applicant.action.hire': 'Hire as staff',
  'recruit.applicant.action.delete': 'Remove applicant',
  'recruit.applicant.action.view': 'View',
  // The quoted word is the stage a candidate would be told, and stays quoted.
  'recruit.applicant.note.offer':
    'An offer is made through the approval flow, not by changing the stage. Until the last level signs off, the candidate stays at the interview stage — telling them “offered” before that is an offer that has not been made.',
  'recruit.applicant.note.delete':
    'Removing an applicant deletes an outsider’s personal data outright, along with the trail of decisions about them. It cannot be undone.',
  'recruit.applicant.note.hired':
    'The staff record is created as INACTIVE. Activate it after enrolling biometrics on a terminal — an active staff member who cannot scan is reported absent from the first day.',
  'recruit.applicant.form.title': 'Record Applicant',
  'recruit.applicant.form.posting': 'Posting',
  'recruit.applicant.form.posting.hint': 'Only published postings accept applications.',
  'recruit.applicant.form.fullName': 'Full name',
  'recruit.applicant.form.icNo': 'NRIC number',
  'recruit.applicant.form.icNo.hint':
    'Not required to apply, but required before being hired.',
  'recruit.applicant.form.email': 'Email',
  'recruit.applicant.form.phone': 'Phone',
  'recruit.applicant.form.coverNote': 'Application note',

  // ---------------------------------------------------------------------------
  // Stage changes, offer decisions and hiring
  // ---------------------------------------------------------------------------
  'recruit.advance.title': 'Advance {applicantNo}',
  'recruit.advance.description':
    'Only the stages the pipeline allows are shown. Unsuccessful and withdrawn are final states.',
  'recruit.advance.status': 'New stage',
  'recruit.advance.interviewAt': 'Interview date and time',
  'recruit.advance.note': 'Note',
  'recruit.advance.note.required': 'A rejection requires a written reason.',
  'recruit.decide.title': 'Offer decision — {applicantNo}',
  'recruit.decide.description':
    'Approving means offering the position. Vacancies are checked first, because offering a post that is already filled is a promise somebody has to take back.',
  'recruit.decide.approve': 'Approve offer',
  'recruit.decide.reject': 'Reject',
  'recruit.hire.title': 'Hire {name} as staff',
  'recruit.hire.description':
    'Name, NRIC, email and phone are carried over from the application. You supply the employee number — it is the key to every terminal and has to match the organisation’s numbering.',
  'recruit.hire.employeeNo': 'Employee no.',
  'recruit.hire.hireDate': 'Start date',
  'recruit.hire.position': 'Position',
  'recruit.hire.position.hint': 'Leave blank to use the posting title.',
  'recruit.hire.department': 'Department',
  'recruit.hire.location': 'Location',
  'recruit.hire.submit': 'Create staff record',
  'recruit.hire.done': '{name} created as staff {employeeNo}, inactive.',

  // ---------------------------------------------------------------------------
  // Archive and settings
  // ---------------------------------------------------------------------------
  'recruit.archive.title': 'Recruitment Archive',
  'recruit.archive.subtitle':
    'Closed postings together with their applicants, kept separately so the active list stays readable.',
  'recruit.archive.tab.postings': 'Closed Postings',
  'recruit.archive.tab.applicants': 'Applicants',
  'recruit.settings.title': 'Recruitment Settings',
  'recruit.settings.subtitle':
    'Who signs off an offer, and what a candidate is told. The wording matters here — the recipient is an outsider, not a staff member.',
};

/** Batch 8b: the approval chain, notifications and email templates shared by every HR module. */
export const EN_LABELS_HR: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Approval chain
  // ---------------------------------------------------------------------------
  /*
   * `hr.approval.title` was here — 'Approval Flow', which is the name of the tab it sat under. The
   * section heading is the rung count now ('3 approval levels'), a figure that had been exiled to a
   * note below the table.
   */
  'hr.approval.subtitle':
    'Who signs off, and in what order. With no levels configured, a single decision settles a request — that is the default behaviour and it stays that way.',
  'hr.approval.tab': 'Approval Flow',
  'hr.approval.column.level': 'Level',
  'hr.approval.column.approver': 'Approver',
  'hr.approval.column.kind': 'Type',
  'hr.approval.column.note': 'Note',
  'hr.approval.kind.account': 'User',
  'hr.approval.kind.role': 'Role',
  'hr.approval.empty': 'No levels configured. A single decision settles a request.',
  'hr.approval.empty.hint':
    'Add a level to require more than one signature. The first level decides first, and only the last level approves the request.',
  'hr.approval.action.add': 'Add Level',
  'hr.approval.action.up': 'Up',
  'hr.approval.action.down': 'Down',
  'hr.approval.action.remove': 'Remove level',
  'hr.approval.action.suspend': 'Suspend level',
  'hr.approval.action.resume': 'Activate level',
  'hr.approval.suspended': 'Suspended',
  'hr.approval.suspended.note':
    'A suspended level is skipped entirely — the chain becomes shorter rather than stuck at a level with nobody in it.',
  'hr.approval.blocked': '{count} requests are already part-way through this chain',
  /*
   * Both failure modes are named because they are the reason the edit is refused at all: removing a
   * level approves those requests retroactively, adding one asks a level to sign after the request has
   * already passed it.
   */
  'hr.approval.blocked.note':
    'A request that is already part-signed cannot have its levels moved. Removing a level would approve it retroactively; adding one would ask that level to sign after the request has already passed it. Settle or reject those first.',
  'hr.approval.chainLength': 'Chain: {count} levels',
  'hr.approval.chainLength.none': 'Chain: one step',
  'hr.approval.form.title': 'Approval Level',
  'hr.approval.form.by': 'Signed off by',
  'hr.approval.form.byAccount': 'A specific user',
  'hr.approval.form.byRole': 'Anybody with a role',
  'hr.approval.form.byRole.hint':
    'A level that names a role keeps working when people change. A level that names a person is more precise but stalls when they leave.',
  'hr.approval.form.account': 'User',
  'hr.approval.form.role': 'Role',
  'hr.approval.form.note': 'Note',
  'hr.approval.form.note.hint': 'For a level whose purpose is not obvious from its name.',
  'hr.approval.form.candidates.empty':
    'No user or role holds the Approve permission for this module. Grant that permission under Settings › Users › Roles first — a level naming somebody who cannot approve will block every request that reaches them.',
  'hr.approval.form.override':
    'Holders of the Module Settings permission can bypass this order. That is the recovery path when an approver leaves — without it, requests stall forever.',
  'hr.approval.trail.title': 'Decision History',
  'hr.approval.trail.level': 'Level {level}',
  'hr.approval.trail.approved': 'Approved',
  'hr.approval.trail.rejected': 'Rejected',
  'hr.approval.trail.empty': 'No decisions yet.',
  'hr.approval.progress': 'Level {level} of {total}',

  'hr.approval.selfOnly': 'Level {levels} can only be signed by the applicant, which is not allowed. Set another approver in the approval workflow.',
  // ---------------------------------------------------------------------------
  // Notifications
  // ---------------------------------------------------------------------------
  'hr.notify.title': 'Notifications',
  'hr.notify.subtitle':
    'Who is told about a decision. The channels themselves — email, SMS, Telegram — are configured under Settings › Integrations; this decides when this module speaks.',
  'hr.notify.tab': 'Notifications',
  'hr.notify.applicant': 'Notify the applicant',
  'hr.notify.applicant.hint': 'When their request is approved or rejected.',
  'hr.notify.approver': 'Notify the next approver',
  'hr.notify.approver.hint': 'When a request reaches their level.',
  'hr.notify.everyLevel': 'Notify at every level',
  // The quoted word is what the applicant would read, and stays quoted.
  'hr.notify.everyLevel.hint':
    'Off by default. Telling somebody “approved” at level 1 of 3 tells them something that is not true — the request is still pending and can still be rejected.',
  'hr.notify.everyLevel.notApplicable':
    'No effect while this module is a single step. Add levels under Approval Flow first.',
  'hr.notify.cc': 'Copy to',
  'hr.notify.cc.hint': 'One address copied on every decision. Leave blank for none.',
  'hr.notify.saved': 'Notification settings saved.',
  /*
   * The last clause is the honest limitation: there is no outbox, so a gateway that is down at the
   * moment of the decision loses the message.
   */
  'hr.notify.channels':
    'A notification is a side effect of something that has already succeeded, so it never fails the decision. There is no outbox — if the gateway is down when the decision is made, the message is lost.',
  'hr.notify.profile': 'Email profile',
  'hr.notify.profile.hint':
    'Which profile sends this module’s email. Configured under Settings › Integrations › Email. Empty means this module does not send email at all.',
  'hr.notify.profile.none': 'None — do not send email',
  'hr.notify.profile.empty':
    'No email profile is configured yet. Create one under Settings › Integrations › Email first — without one there is no sender to name, and email cannot be sent.',
  'hr.notify.profile.inactive': '(inactive)',
  'hr.notify.profile.notSending':
    'This module does not send email. SMS and Telegram still work if those channels are switched on.',

  // ---------------------------------------------------------------------------
  // Email templates
  // ---------------------------------------------------------------------------
  'hr.template.tab': 'Email Templates',
  'hr.template.title': 'Email Templates',
  'hr.template.subtitle':
    'The words each notification carries. Stored as data rather than code — so changing one sentence is not a release.',
  'hr.template.event.submitted': 'Request received',
  'hr.template.event.levelApproved': 'Approved at an intermediate level',
  'hr.template.event.approved': 'Fully approved',
  'hr.template.event.rejected': 'Rejected',
  'hr.template.event.cancelled': 'Withdrawn',
  'hr.template.event.awaitingApprover': 'Awaiting your approval',
  'hr.template.audience.applicant': 'To the applicant',
  'hr.template.audience.approver': 'To the approver',
  'hr.template.customised': 'Customised',
  'hr.template.default': 'Default',
  'hr.template.disabled': 'Disabled',
  'hr.template.column.event': 'Event',
  'hr.template.column.subject': 'Subject',
  'hr.template.column.state': 'State',
  'hr.template.empty': 'No notification events for this module.',
  'hr.template.action.edit': 'Edit template',
  'hr.template.action.revert': 'Revert to default',
  'hr.template.action.preview': 'Preview',
  'hr.template.form.subject': 'Subject',
  'hr.template.form.body': 'Email body',
  'hr.template.form.enabled': 'Send email for this event',
  'hr.template.form.placeholders': 'Fields you can use',
  'hr.template.form.placeholders.hint':
    'Click to insert. A field this module cannot fill is refused when you save — that is the only moment the mistake is cheap.',
  'hr.template.form.unknown': 'Unknown fields: {names}',
  'hr.template.preview.title': 'Preview',
  'hr.template.preview.hint':
    'Rendered on the server with sample values, through the same substitution that sends real email. No email is sent.',
  'hr.template.saved': 'Template saved.',
  'hr.template.reverted': 'Template reverted to the default.',
  // Outlook is a product name and stays.
  'hr.template.note.paragraphs':
    'A blank line becomes a paragraph. There is no other formatting — a decision notice needs paragraphs and nothing else, and every extra capability is one more way the email renders differently in Outlook.',
  'hr.template.event.payslipReady': 'Payslip ready',
  'hr.template.event.awardApproved': 'Bonus or commission approved',
  'hr.template.event.awardCancelled': 'Bonus or commission cancelled',
  'hr.template.event.lendingApproved': 'Loan or advance approved',
  'hr.template.event.reviewAssigned': 'Review assigned to a reviewer',
  'hr.template.event.appraisalFinalised': 'Review finalised',
};

/** Batch 8c: the report builder. */
export const EN_LABELS_BUILDER: Partial<Record<LabelKey, string>> = {
  'builder.status.open': 'Unresolved',
  'builder.status.resolved': 'Resolved',
  'builder.title': 'Report Builder',
  /*
   * The reason no custom formulas are offered: a second calculation engine would produce numbers that
   * disagree with the attendance engine's, with no way to tell which is right.
   */
  'builder.subtitle':
    'Choose a dataset, the columns, and how to group them. There are no custom formulas here — every column is a value that is already stored, so this report does not become a second calculation engine.',
  'builder.tabs.aria': 'Datasets',
  'builder.error.fields': 'Could not read the field list',
  'builder.error.run': 'Could not generate the report',
  'builder.error.export': 'Could not export the report',
  'builder.run': 'Generate preview',
  'builder.columns': 'Columns',
  'builder.columns.full': 'The {max} column limit has been reached',
  'builder.groupBy': 'Group by',
  'builder.groupBy.none': 'None',
  'builder.limit': 'Preview limit',
  'builder.limit.rows': '{count} rows',
  // `{totals}` is a mid-sentence clause that carries its own leading space or leading full stop.
  'builder.grouped.note':
    'Grouped: each row becomes one group with a record count{totals}. Grouping is calculated over the rows that were read, not the whole database.',
  'builder.grouped.withTotals': 'and totals for the {count} numeric columns selected',
  'builder.grouped.noNumeric':
    '. No numeric column is selected, so only the count is shown — pick a column such as minutes worked to get totals',
  'builder.needColumn': 'Choose at least one column before generating.',
  'builder.search.exceptions': 'Search an exception type…',
  'builder.filter.allStatuses': 'All statuses',
  'builder.stale':
    'The selection changed after this table was generated. Generate it again before reading it.',
  // Names the button, so this has to match `builder.run` exactly.
  'builder.empty.notRun': 'Not generated yet. Choose columns and press Generate preview.',
  'builder.empty.noMatch': 'No rows match these filters.',
  'builder.truncated':
    'The {limit} row limit was reached, so this is a part and not the whole{grouped}. Narrow the period or the filters, or export — the file takes more rows than this preview.',
  'builder.truncated.grouped': '. The totals in each group are partial too',
  'builder.count': '{count} rows',
  'builder.count.truncated': 'First {count} rows — not the whole',
  'builder.count.notRun': 'Not generated yet',
  'builder.export.hint':
    'The preview reads up to the limit chosen. An export takes up to 20,000 rows and says inside the file if that limit was reached.',
  'builder.export': 'Export CSV',
};

/** Batch 8d: the language list and the translation editor — the screen that translates the labels. */
export const EN_LABELS_TRANSLATION: Partial<Record<LabelKey, string>> = {
  'translation.subtitle': 'The languages the interface can be displayed in.',
  'translation.action.add': 'Add Language',
  'translation.empty': 'No languages.',
  'translation.error.load': 'Could not load the language list',
  'translation.error.status': 'Could not change the status',
  'translation.error.default': 'Could not change the default language',
  'translation.notice.enabled': '{name} enabled.',
  'translation.notice.disabled': '{name} disabled. The interface returns to the source language.',
  'translation.notice.default':
    '{name} is now the default language — this is the language every user opens.',
  'translation.notice.added': '{name} added. It stays inactive until you enable it.',
  'translation.notice.removed': '{name} removed.',
  'translation.notice.removed.withTranslations':
    '{name} removed along with {count} translations.',
  'translation.count': '{count} languages',
  'translation.numbers.group': 'Diagnostics',
  'translation.numbers.label': 'Show label numbers',
  'translation.numbers.hint':
    'Stamps a number on every label across the interface, so a label can be found without hunting through screens. Switches itself off when the browser tab is closed.',
  'translation.numbers.state.on': 'Shown',
  'translation.numbers.state.off': 'Hidden',
  // The three slots carry the coloured sample badges.
  'translation.numbers.legend':
    'Label numbers are being shown across the interface. An amber {source} means it is still the source wording, a green {translated} means it has been translated, and {unregistered} means the label is not registered yet. This mode switches itself off when the browser tab closes.',
  'translation.column.language': 'Language',
  'translation.column.code': 'Code',
  'translation.column.translated': 'Labels translated',
  'translation.column.default': 'Default',
  'translation.row.isSource': 'Source language — its words come from the application code',
  'translation.row.all': 'All ({count})',
  'translation.row.progress': '{translated} / {total}',
  'translation.row.incomplete': 'incomplete',
  'translation.row.default': 'Default',
  'translation.row.viewSource': 'View labels — the source language cannot be edited',
  'translation.row.edit': 'Edit the {name} translation',
  'translation.row.alreadyDefault': '{name} is already the default language',
  'translation.row.needsActive':
    'Enable this language first — the default is the one every user opens',
  'translation.row.makeDefault': 'Make {name} the default language',
  'translation.row.sourceNameLocked': 'The source language name cannot be changed',
  'translation.row.rename': 'Rename language',
  'translation.row.sourceAlwaysActive': 'The source language is always active',
  'translation.row.defaultLocked':
    'This is the default language — make another one the default first',
  'translation.row.disable': 'Disable language',
  'translation.row.enable': 'Enable language',
  'translation.row.sourceUndeletable':
    'The source language cannot be removed — the labels are written in it',
  'translation.row.remove': 'Remove {name}',
  'translation.note.fallback':
    'An empty translation means that label falls back to the source language. No label will ever be blank on screen because it has not been translated.',
  'translation.add.title': 'Add language',
  'translation.add.description':
    'A language is added inactive until its translation is ready.',
  'translation.add.submit': 'Add',
  'translation.add.error': 'Could not add the language',
  'translation.field.name': 'Language name',
  'translation.field.name.hint': 'As it will appear in the list.',
  // Mask: the example is a language name and stays as it is.
  'translation.field.name.placeholder': 'English',
  'translation.field.code': 'Language code',
  'translation.field.code.hint':
    'Two letters, or two letters with a variant such as zh-Hans. It becomes part of the URL, so it cannot be changed afterwards.',
  'translation.field.code.placeholder': 'en',
  'translation.field.code.short': 'Code',
  'translation.field.code.locked': 'Cannot be changed.',
  'translation.rename.title': 'Rename "{name}"',
  'translation.rename.error': 'Could not rename it',
  'translation.remove.title': 'Remove language "{name}"?',
  'translation.remove.withTranslations':
    '{count} translations that have already been written will be removed with it.',
  'translation.remove.empty': 'No translations have been written for this language yet.',
  'translation.remove.hint':
    'If you only want to stop offering it, disable the language instead — its translations stay.',
  'translation.editor.error.load': 'Could not load the labels',
  'translation.editor.saved': '{count} translations saved.',
  'translation.editor.saved.cleared': '{count} translations saved, {cleared} cleared.',
  'translation.editor.subtitle': 'The Malay wording on the left, the translation on the right.',
  'translation.editor.subtitle.source':
    'The source language. Its words come from the application code and are not edited here.',
  'translation.editor.progress': '{done} / {total}',
  'translation.editor.back': 'Language list',
  'translation.editor.group': 'Labels',
  'translation.editor.group.subtitle':
    'The number beside each label is its ID, and it does not change.',
  'translation.editor.hint':
    'Leave it blank to use the Malay wording. An untranslated label will not be blank on screen.',
  'translation.editor.dirty': 'There are unsaved changes.',
  'translation.editor.clean': 'No changes.',
  'translation.editor.save': 'Save translations',
  'translation.editor.row.aria': 'Translation for {source}',
};

/** Batch 8e: the monthly summary and the payroll export. */
export const EN_LABELS_PAYROLL: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Monthly summary
  // ---------------------------------------------------------------------------
  'monthly.title': 'Monthly Summary',
  'monthly.subtitle':
    'Day counts and total minutes for each staff member, calculated from the attendance records.',
  'monthly.tabs.aria': 'Summary views',
  'monthly.tab.staff': 'Staff',
  'monthly.tab.departments': 'Departments',
  'monthly.count': '{count} staff',
  'monthly.period': '{month} · {days} calendar days in the period',
  'monthly.error.load': 'Could not generate the summary',
  'monthly.empty': 'No staff match these filters.',
  'monthly.stat.presentDays': 'Days present',
  'monthly.stat.presentDays.hint': 'of {total} days scheduled',
  'monthly.stat.lateDays': 'Days late',
  'monthly.stat.lateDays.hint': '{hours} accumulated',
  'monthly.stat.absentDays': 'Days absent',
  'monthly.stat.workedHours': 'Hours worked',
  // OT is the abbreviation used on the screens and stays.
  'monthly.stat.workedHours.hint': 'OT {hours}',
  'monthly.stat.incompleteDays': 'Incomplete days',
  'monthly.stat.incompleteDays.hint': 'usually a missing out-scan',
  'monthly.unresolved.count': '{count} unresolved exceptions',
  // `{emphasis}` and `{kinds}` are mid-sentence slots; `{link}` carries the navigation link.
  'monthly.unresolved.note':
    '{emphasis} in this period{kinds}. Hours worked for those days may be lower than they really are. Resolve them under {link} before using these figures.',
  'monthly.unresolved.link': 'Attendance › Problem Records',
  'monthly.column.staff': 'Staff',
  'monthly.column.department': 'Department',
  'monthly.column.present': 'Present',
  'monthly.column.late': 'Late',
  'monthly.column.absent': 'Absent',
  'monthly.column.onLeave': 'On leave',
  'monthly.column.workedHours': 'Hours worked',
  'monthly.column.overtime': 'OT',
  'monthly.row.expand': 'staff details',
  'monthly.byDept.count': '{count} departments',
  'monthly.byDept.subtitle':
    '{month} · sorted by days absent, the ones that most need attention at the top.',
  'monthly.byDept.empty': 'No departments.',
  'monthly.byDept.column.incomplete': 'Incomplete',
  'monthly.byDept.column.exceptions': 'Exceptions',
  'monthly.detail.scheduledDays': 'Days scheduled',
  'monthly.detail.presentDays': 'Days present',
  'monthly.detail.lateDays': 'Days late',
  'monthly.detail.absentDays': 'Days absent',
  'monthly.detail.incompleteDays': 'Incomplete days',
  'monthly.detail.leaveDays': 'Days on leave',
  'monthly.detail.restDays': 'Rest days',
  'monthly.detail.holidayDays': 'Public holidays',
  'monthly.detail.workedHours': 'Hours worked',
  'monthly.detail.lateMinutes': 'Minutes late',
  'monthly.detail.earlyLeaveMinutes': 'Minutes left early',
  'monthly.detail.overtimeHours': 'Overtime hours',
  'monthly.detail.exceptions': 'Unresolved exceptions',
  /*
   * The reading this note exists to prevent: no records looks like somebody who did not work, when it
   * almost always means somebody who could not scan at all.
   */
  'monthly.detail.noRecords':
    'Not one attendance record in this period. That usually means this person could not scan at all — not that they did not work. Check the biometrics and the terminal ID mapping.',
  'monthly.detail.openExceptions':
    '{count} unresolved exceptions for this person in this period. The hours worked above may be lower than they really are.',
  'monthly.detail.incompleteNote':
    '{count} incomplete days — almost always a missing out-scan. Fix the cause and run a recompute; do not edit the result.',

  // ---------------------------------------------------------------------------
  // Payroll export
  // ---------------------------------------------------------------------------
  // Matches `nav.reports.payroll`, which is already "Payroll Export".
  'payroll.title': 'Payroll Export',
  'payroll.subtitle':
    'One row per staff member: days scheduled, days present, and total minutes for the period chosen. Hours are exported as decimal hours, the form a payroll system accepts.',
  'payroll.period.withDays': '{from} to {to} · {days} calendar days',
  'payroll.staffCount': '{count} staff active in this period',
  'payroll.error.load': 'Could not read the payroll preview',
  'payroll.stat.scheduledDays': 'Days scheduled',
  'payroll.stat.scheduledDays.hint': 'excludes rest days and public holidays',
  'payroll.stat.presentDays': 'Days present',
  'payroll.stat.presentDays.hint': '{late} of them late',
  'payroll.stat.absentDays': 'Days absent',
  'payroll.stat.absentDays.hint': '{leave} days of approved leave',
  'payroll.stat.workedHours': 'Hours worked',
  'payroll.stat.workedHours.hint': '{decimal} decimal hours in the file',
  'payroll.stat.overtimeHours': 'Overtime hours',
  'payroll.stat.overtimeHours.hint': '{minutes} minutes late',
  'payroll.safe':
    'Every check passed. No exceptions outstanding, every active staff member has records, and no scan was recorded while a terminal clock had drifted.',
  'payroll.unsafe.count': '{failing} of {total} checks failed.',
  /*
   * `{emphasis}` carries the failure line. Exporting is allowed on purpose — payroll has a deadline —
   * and the warning is written into the file itself rather than only shown here.
   */
  'payroll.unsafe.note':
    '{emphasis} The export is still allowed — payroll has a deadline — and this warning is written as a comment row inside the CSV file. But the figures for the days involved may be lower than they really are.',
  'payroll.filter.previousMonth': 'Previous month',
  'payroll.filter.nextMonth': 'Next month',
  'payroll.filter.fromDate': 'From date',
  'payroll.filter.toDate': 'To date',
  'payroll.filter.between': 'to',
  'payroll.check.empty': 'No checks for this period.',
  'payroll.check.column.name': 'Check',
  'payroll.check.column.count': 'Count',
  'payroll.check.column.effect': 'Effect on the file',
  'payroll.check.unresolvedExceptions': 'Unresolved exceptions',
  'payroll.check.unresolvedExceptions.clear':
    'No exceptions outstanding in this period.',
  'payroll.check.staffWithoutRecords': 'Staff with no records at all',
  'payroll.check.staffWithoutRecords.clear':
    'Every active staff member has at least one record in this period.',
  'payroll.check.clockDrift': 'Scans taken while a terminal clock had drifted',
  'payroll.check.clockDrift.clear':
    'No scan was recorded while a terminal clock had drifted past the threshold.',
  'payroll.blocker.unresolvedExceptions':
    'Each one is a day the engine could not resolve. The most common is a missing checkout scan, which makes the day short — and the pay short.',
  'payroll.blocker.staffWithoutRecords':
    'Active staff without a single record in this period. It usually means they cannot scan at all, not that they did not work.',
  'payroll.blocker.clockDrift':
    'Scans recorded while a terminal clock had drifted past the threshold. Their timestamps inherit that error, and correcting the clock later does not correct these records.',
  'payroll.blocker.pendingOvertime':
    '{hours} hours of overtime in this period are still awaiting a decision. The export only carries what was approved, so those hours will not be paid until somebody decides them.',
  'payroll.check.status.clear': 'Passed',
  'payroll.check.status.failing': 'Needs attention',
  'payroll.check.open': 'Open {screen}',
  'payroll.check.breakdown': 'By type',
  // `{hash}` carries the "#" symbol. Excel and UTF-8 BOM are literal and stay.
  'payroll.export.hint':
    'The file carries a UTF-8 BOM so Excel does not mangle Malay names, and {hash} comment rows above the header stating the period, the staff count, and the exception warnings.',
  'payroll.export.zone': 'Days are cut in the {zone} timezone.',
  'payroll.exceptions.note':
    'Each one is a day the engine could not resolve on its own. Fix the cause and run a recompute — do not edit the result.',
  'payroll.export.submit': 'Export payroll CSV',
  'payroll.export.permission': 'Payroll Export › export',
  'payroll.export.denied':
    'You can read this preview but not generate it as a file. Ask for the {permission} permission if you need it.',
  'payroll.check.pendingOvertime': 'Overtime not yet decided',
  'payroll.check.pendingOvertime.clear':
    'Every overtime application in this period has been approved or rejected.',
};

/** Batch 9a: appraisal forms, appraisal periods, assignments, reviews and results. */
export const EN_LABELS_KPI: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Appraisal forms
  // ---------------------------------------------------------------------------
  'kpi.template.title': 'Appraisal Forms',
  // The 0–100 range uses an en dash, as in the source.
  'kpi.template.subtitle':
    'The competencies that are asked about and the weight of each. Every competency is scored 0–100 and the weight is its percentage, so they total 100.',
  'kpi.template.column.code': 'Code',
  'kpi.template.column.name': 'Name',
  'kpi.template.column.items': 'Competencies',
  'kpi.template.column.weight': 'Total Weight',
  'kpi.template.column.used': 'In use',
  'kpi.template.empty': 'No appraisal forms.',
  'kpi.template.error.load': 'The form list could not be loaded.',
  'kpi.template.action.new': 'New Form',
  'kpi.template.action.edit': 'Edit form',
  'kpi.template.action.delete': 'Remove form',
  'kpi.template.action.view': 'View',
  'kpi.template.weightOff': 'Totals {total}, not 100',
  'kpi.template.form.code': 'Code',
  'kpi.template.form.name': 'Name',
  'kpi.template.form.description': 'Description',
  'kpi.template.form.items': 'Competencies',
  'kpi.template.form.item.weight': 'Weight (%)',
  'kpi.template.form.item.add': 'Add competency',
  'kpi.template.form.item.remove': 'Remove',
  'kpi.template.form.total': 'Total: {total}%',
  'kpi.template.form.total.ok': 'Total: {total}% — correct',

  // ---------------------------------------------------------------------------
  // Appraisal periods
  // ---------------------------------------------------------------------------
  'kpi.period.title': 'Appraisal Periods',
  'kpi.period.subtitle':
    'The due date is when the appraisal is expected, not when the period ends. A January–June cycle is usually appraised in July.',
  'kpi.period.status.open': 'Open',
  'kpi.period.status.closed': 'Closed',
  'kpi.period.column.code': 'Code',
  'kpi.period.column.name': 'Name',
  'kpi.period.column.span': 'Period Appraised',
  'kpi.period.column.due': 'Due',
  'kpi.period.column.assignments': 'Appraisals',
  'kpi.period.column.outstanding': 'Not Submitted',
  'kpi.period.column.self': 'Self-assessment',
  'kpi.period.self.on': 'On',
  'kpi.period.self.off': 'Off',
  'kpi.period.self.turnOn': 'Ask staff to assess themselves first in this period',
  'kpi.period.self.turnOff': 'Stop asking for self-assessment in this period',
  'kpi.period.self.notice.on': 'Self-assessment is on for {code}. Staff see it on their Home page.',
  'kpi.period.self.notice.off': 'Self-assessment is off for {code}. Answers already sent are not deleted.',
  'kpi.period.self.failed': 'Self-assessment could not be changed.',
  'kpi.period.form.self': 'Ask staff to assess themselves first',
  'kpi.period.form.self.hint': 'Optional. Staff fill in their own scores and comments, and the reviewer sees them alongside. Staff scores do not count towards the final result.',
  'kpi.period.empty': 'No appraisal periods.',
  'kpi.period.error.load': 'The period list could not be loaded.',
  'kpi.period.action.new': 'New Period',
  'kpi.period.action.close': 'Close period',
  'kpi.period.action.delete': 'Remove period',
  'kpi.period.close.outstanding':
    '{count} appraisals have not been submitted. Closing the period now leaves them permanently without a grade.',
  'kpi.period.close.confirm': 'I understand — close it anyway',
  'kpi.period.form.code': 'Code',
  'kpi.period.form.name': 'Name',
  'kpi.period.form.from': 'Period appraised from',
  'kpi.period.form.to': 'To',
  'kpi.period.form.due': 'Appraisal due',
  'kpi.period.form.due.hint':
    'After the end of the period — earlier than that means appraising work that has not happened yet.',

  // ---------------------------------------------------------------------------
  // Assignments
  // ---------------------------------------------------------------------------
  'kpi.assignment.title': 'Appraisal Assignments',
  'kpi.assignment.subtitle':
    'Who is appraised, by whom, on which form. Nobody can appraise themselves, and one person can only be appraised once in a period.',
  'kpi.assignment.status.pending': 'Not Started',
  'kpi.assignment.status.inProgress': 'In Progress',
  'kpi.assignment.status.submitted': 'Submitted',
  'kpi.assignment.status.finalised': 'Finalised',
  'kpi.assignment.column.period': 'Period',
  'kpi.assignment.column.staff': 'Appraised',
  'kpi.assignment.column.template': 'Form',
  'kpi.assignment.column.progress': 'Progress',
  'kpi.assignment.column.score': 'Score',
  'kpi.assignment.column.grade': 'Grade',
  'kpi.assignment.progress': '{scored} of {total}',
  'kpi.assignment.empty': 'No assignments.',
  'kpi.assignment.error.load': 'The assignment list could not be loaded.',
  'kpi.assignment.action.new': 'Assign Appraisal',
  'kpi.assignment.action.open': 'Open form',
  'kpi.assignment.action.delete': 'Remove assignment',
  'kpi.assignment.form.period': 'Period',
  'kpi.assignment.form.template': 'Form',
  'kpi.assignment.form.reviewer': 'Reviewer',

  // ---------------------------------------------------------------------------
  // Filling in a review
  // ---------------------------------------------------------------------------
  'kpi.review.title': 'Appraisal Review',
  'kpi.review.subtitle':
    'Every competency is scored 0–100. The form can be saved part-finished; completeness is checked when it is submitted.',
  'kpi.review.filter.mine': 'My appraisals only',
  'kpi.review.form.title': 'Appraisal — {staffName}',
  'kpi.review.form.item': 'Competency',
  'kpi.review.form.score': 'Score (0–100)',
  'kpi.review.form.comment': 'Comment',
  'kpi.review.self.label': 'Staff self-assessment',
  'kpi.review.self.sent': 'The staff member sent a self-assessment on {when}, weighted total {total}. It is shown on each line for comparison only; the result comes from your scores.',
  'kpi.review.self.notSent': 'This period asks for self-assessment, but the staff member has not sent one yet. You do not need to wait.',
  'kpi.review.action.save': 'Save',
  'kpi.review.action.submit': 'Submit',
  'kpi.review.action.reopen': 'Reopen',
  'kpi.review.action.finalise': 'Finalise',
  'kpi.review.reopen.note': 'Reason for reopening',
  /*
   * The second clause is why answers survive a reopen: the reviewer is being asked to look again, not
   * to start from nothing.
   */
  'kpi.review.reopen.hint':
    'The score and grade are cleared, because showing a figure for an appraisal that is being changed would mislead. Answers already filled in stay — the reviewer is being asked to look again, not to start from scratch.',
  'kpi.review.note.reviewerOnly':
    'Only the assigned reviewer can fill in this form. The screen permission allows filling in appraisals; it does not decide which ones.',
  'kpi.review.note.locked':
    'A finalised appraisal cannot be changed — it is the record of the grade.',

  // ---------------------------------------------------------------------------
  // Results
  // ---------------------------------------------------------------------------
  'kpi.result.title': 'Appraisal Results',
  /*
   * The reason this is a separate screen with a separate permission: a grade carries a bonus, and the
   * people who may read one are not the people who may reopen the appraisal behind it.
   */
  'kpi.result.subtitle':
    'Finalised grades only. A separate screen with a separate permission: a grade carries a bonus, and the people who may read one are not the people who may reopen the appraisal behind it.',
  'kpi.result.column.period': 'Period',
  'kpi.result.column.staff': 'Staff',
  'kpi.result.column.department': 'Department',
  'kpi.result.column.score': 'Score',
  'kpi.result.column.grade': 'Grade',
  'kpi.result.column.finalised': 'Finalised',
  'kpi.result.empty': 'No finalised results.',
  'kpi.result.error.load': 'The results could not be loaded.',
};

/** Batch 9b: grade bands, the competency catalogue, form audits and the refusal messages. */
export const EN_LABELS_KPI_SETTINGS: Partial<Record<LabelKey, string>> = {
  'kpi.result.distribution': 'Grade distribution',
  'kpi.result.filter.grade': 'All grades',
  'kpi.result.filter.period': 'All periods',

  // ---------------------------------------------------------------------------
  // Grade bands
  // ---------------------------------------------------------------------------
  'kpi.grade.title': 'Performance Settings',
  /*
   * Both failure modes are named because they are what the coverage check exists to prevent: a gap
   * leaves a score with no grade, an overlap gives the same score different grades.
   */
  'kpi.grade.subtitle':
    'The grades and their score bands. The bands have to cover 0–100 exactly once — a gap means a score that gets no grade at all, and an overlap means the same score gets a different grade depending on the order it was read in.',
  'kpi.grade.column.code': 'Grade',
  'kpi.grade.column.name': 'Name',
  'kpi.grade.column.band': 'Score Band',
  'kpi.grade.column.bonus': 'Bonus',
  'kpi.grade.empty': 'No grades configured.',
  'kpi.grade.error.load': 'The grades could not be loaded.',
  'kpi.grade.action.add': 'New Grade',
  'kpi.grade.action.save': 'Save grade set',
  'kpi.grade.form.code': 'Code',
  'kpi.grade.form.name': 'Name',
  'kpi.grade.form.min': 'Minimum (%)',
  'kpi.grade.form.max': 'Maximum (%)',
  'kpi.grade.form.bonus': 'Bonus (months of basic salary)',
  'kpi.grade.form.bonus.hint':
    'Leave blank if this grade carries no bonus. The {max} month ceiling is a typo guard rather than policy — a stray zero turns one month into ten, and it only shows up after the payslips are generated.',
  'kpi.grade.note.set':
    'Grades are saved as one set because the bands are only valid together. Saving a single grade could leave a gap that stays invisible until somebody tries to submit an appraisal.',
  'kpi.review.filter.all': 'All appraisals',

  // ---------------------------------------------------------------------------
  // Competency catalogue
  // ---------------------------------------------------------------------------
  // The quoted example keeps the source's straight quotes.
  'kpi.competency.subtitle':
    'The wording every appraisal form picks from. One competency, one spelling — without a catalogue, "Communication" is typed ten times with ten spellings and nobody can ask what its average score is.',
  'kpi.competency.category.core': 'Core',
  'kpi.competency.category.functional': 'Functional',
  'kpi.competency.category.leadership': 'Leadership',
  'kpi.competency.category.core.hint': 'Applies to all staff, whatever their job.',
  'kpi.competency.category.functional.hint':
    'The work itself — procedures, equipment, area of duty.',
  'kpi.competency.category.leadership.hint': 'Only for those accountable for other people.',
  'kpi.competency.column.name': 'Competency',
  'kpi.competency.column.category': 'Category',
  'kpi.competency.column.used': 'In use',
  'kpi.competency.used': '{count} forms',
  'kpi.competency.used.none': 'Not used yet',
  'kpi.competency.empty': 'The catalogue is still empty.',
  'kpi.competency.error.load': 'The competency catalogue could not be loaded.',
  'kpi.competency.action.new': 'New Competency',
  'kpi.competency.action.edit': 'Edit competency',
  'kpi.competency.action.delete': 'Remove competency',
  'kpi.competency.form.name': 'Name',
  'kpi.competency.form.name.hint':
    'Trailing spaces and double spaces are stripped before saving — otherwise one extra space produces a second competency that reads identically.',
  'kpi.competency.form.category': 'Category',
  'kpi.competency.form.category.hint':
    'Groups the pick list only. It does not affect the arithmetic: a leadership competency at 10% is worth the same as a core competency at 10%.',
  'kpi.competency.form.description': 'Description',
  'kpi.competency.form.description.hint':
    'What a reviewer should be thinking about when scoring this row.',
  'kpi.competency.renamed':
    'Renamed. The {count} forms that ask about it were updated too; appraisals already created keep the wording that was put to those people.',

  // ---------------------------------------------------------------------------
  // Form composition
  // ---------------------------------------------------------------------------
  /*
   * The point is the snapshot: each appraisal keeps its own copy of the questions and weights, which is
   * what makes editing a form safe and a typo still fixable.
   */
  'kpi.template.note.editable':
    'A form can be edited even after it has been used. Each appraisal stores its own copy of the questions and weights at the moment it is created, so editing a form does not change appraisals that are already signed off — and a typo can still be fixed.',
  'kpi.template.note.catalogue':
    'Competencies are picked from the catalogue under Performance Settings, not typed. That is what lets one competency be compared across forms.',
  'kpi.template.retiredItem':
    'This competency has been deactivated in the catalogue. Its wording stays here; it cannot be picked on a new form.',
  'kpi.template.form.item.competency': 'Competency',
  'kpi.template.form.item.competency.placeholder': 'Pick from the catalogue',
  'kpi.template.form.equalise': 'Equal weights',
  'kpi.template.form.equalise.hint':
    'The remainder is rounded onto the last row, so the total is exactly 100.',
  'kpi.template.form.catalogueEmpty':
    'The competency catalogue is still empty. Add competencies under Performance Settings › Competencies first — forms are built from the catalogue, not from free text.',
  'kpi.audit.noItems': 'This form has no competencies, so there is nothing to score.',
  'kpi.audit.weightOver':
    'The weights total {total}% — {difference}% too much. Two people are only on the same scale if both forms are read over the same total.',
  'kpi.audit.weightUnder':
    'The weights total {total}% — {difference}% too little. Two people are only on the same scale if both forms are read over the same total.',
  'kpi.audit.duplicateCompetency':
    '"{name}" is listed more than once. It would be weighted twice and read as two questions.',
  'kpi.period.delete.hasAssignments':
    'This period contains {count} appraisals. Removing it removes those appraisals too.',
  'kpi.assignment.form.reviewer.hint':
    'One person, named. Appraisals have no chain of approval levels: they are reviewed by the person named here, not by whoever holds a particular level.',
  'kpi.assignment.note.snapshot':
    'Assigning an appraisal copies the form’s questions and weights onto that appraisal, there and then. Editing the form afterwards does not change appraisals that are already assigned.',
  /*
   * The worked example is the argument: counting unanswered rows as zero would show 12% after a first
   * answer of 60, which reads as a bad score rather than an unfinished form.
   */
  'kpi.review.form.running.hint':
    'Calculated over the competencies already answered. Unanswered rows do not count as zero — otherwise a first answer of 60 would display 12%.',
  'kpi.review.form.unanswered': 'Not answered',
  'kpi.review.note.snapshot':
    'The questions and weights on this form are a copy taken when the appraisal was assigned. They do not change even if the original form is edited.',
  'kpi.review.incomplete':
    '{scored} of {total} competencies have been scored. Unanswered competencies drop out of the calculation, so submitting now totals a form that was only half read.',
  'kpi.result.column.bonus': 'Bonus',
  'kpi.result.bonusMonths': '{months} months of basic salary',
  'kpi.result.bonusNone': 'No bonus',
  'kpi.settings.tab.competencies': 'Competencies',
  'kpi.settings.tab.grades': 'Grade Bands',

  // ---------------------------------------------------------------------------
  // Band editing and refusals
  // ---------------------------------------------------------------------------
  // The spaced en dash is the band separator and stays exactly as it is.
  'kpi.grade.band': '{min}% – {max}%',
  'kpi.grade.action.edit': 'Edit grade',
  'kpi.grade.form.color': 'Colour',
  // The letter list is a column of grade codes and stays.
  'kpi.grade.form.color.hint':
    'The colour of the chip behind the grade letter. A grade is glanced at, not read — a column of A/B/C/D/E in one colour forces somebody to work through it.',
  'kpi.grade.bonusMonths': '{months} months',
  'kpi.grade.bonusNone': 'None',
  'kpi.grade.faults': 'The grade bands have problems',
  'kpi.grade.note.boundary':
    'A grade is found by taking the highest band whose floor the score reaches. A score exactly on a boundary gets the better grade — the same answer on every screen, and one that can be defended out loud.',
  'kpi.refuse.noBands': 'At least one grade band is required.',
  'kpi.refuse.badBand': 'Grade {code} has an invalid number.',
  'kpi.refuse.bandOrder': 'Grade {code}: the minimum score is above the maximum.',
  'kpi.refuse.bandRange': 'Grade {code} falls outside 0–100.',
  'kpi.refuse.bandDuplicate': 'The grade code "{code}" is used more than once.',
  'kpi.refuse.bandStart':
    'The lowest band starts at {lowest}%, not 0. Scores below that get no grade at all.',
  'kpi.refuse.bandEnd':
    'The highest band ends at {highest}%, not 100. Scores above that have no band that owns them.',
  'kpi.refuse.bandOverlap':
    'Grades {first} and {second} overlap. The same score would get a different grade depending on the order it was read in.',
  'kpi.refuse.bandGap':
    'A gap between grades {first} and {second}: scores {from}% to {to}% get no grade.',
};

/**
 * Batch 10a: payroll enums, refusal messages, and the payroll period lifecycle.
 *
 * KWSP, PERKESO and SIP are rendered as EPF, SOCSO and EIS. Those are the same three bodies' own
 * English names — the ones printed on their English forms — and they are what an English-reading
 * payroll clerk in Malaysia actually uses. Leaving the Malay acronyms would be the odd choice here.
 */
export const EN_LABELS_PAY: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Enum maps
  // ---------------------------------------------------------------------------
  'pay.status.draft': 'Draft',
  'pay.status.processing': 'Processed',
  'pay.status.approved': 'Approved',
  'pay.status.paid': 'Paid',
  'pay.status.closed': 'Closed',
  'pay.state.draft': 'Draft',
  'pay.state.pending': 'Pending',
  'pay.state.approved': 'Approved',
  'pay.state.active': 'Active',
  'pay.state.completed': 'Completed',
  'pay.state.paid': 'Paid',
  'pay.state.cancelled': 'Cancelled',
  'pay.bonusType.performance': 'Performance',
  'pay.bonusType.annual': 'Annual',
  'pay.bonusType.festival': 'Festive',
  'pay.bonusType.project': 'Project',
  'pay.bonusType.attendance': 'Attendance',
  'pay.bonusType.other': 'Other',
  'pay.commissionType.sales': 'Sales',
  'pay.commissionType.project': 'Project',
  'pay.commissionType.referral': 'Referral',
  'pay.commissionType.other': 'Other',
  'pay.method.bank_transfer': 'Bank transfer',
  'pay.method.cash': 'Cash',
  'pay.method.cheque': 'Cheque',
  'pay.calcMode.fixed': 'Fixed amount (RM)',
  'pay.calcMode.percentOfBasic': 'Percentage of basic salary (%)',

  // ---------------------------------------------------------------------------
  // Refusals
  // ---------------------------------------------------------------------------
  'pay.settings.fault.percent': 'The rate has to be between 0 and 100.',
  'pay.settings.fault.amount': 'The amount has to be between 0 and 1,000,000.',
  'pay.settings.fault.payDay': 'The pay day has to be a day of the month, 1 to 31.',
  /*
   * The second sentence is the reason this is refused rather than accepted: the statutory step at that
   * ceiling goes down, not up, so a higher rate above it is always a data-entry error.
   */
  'pay.settings.fault.step':
    'The employer rate above the ceiling cannot exceed the rate below it. The statutory step at that ceiling goes down, not up.',
  'pay.period.fault.status': 'That period status is not recognised.',
  'pay.period.fault.transition':
    'The status order is draft → process → approve → pay → close, with no way back.',
  'pay.payslip.fault.gross': 'The earning rows do not add up to the gross pay.',
  'pay.payslip.fault.deductions': 'The deduction rows do not add up to the total deductions.',
  'pay.payslip.fault.net': 'Gross pay less deductions does not equal the net pay.',

  // ---------------------------------------------------------------------------
  // Payroll periods
  // ---------------------------------------------------------------------------
  'pay.period.title': 'Periods & Payslips',
  /*
   * The argument for consuming hours rather than counting them: two engines computing the same hours
   * produce two answers nobody reconciles.
   */
  'pay.period.subtitle':
    'One pay run, and how far it has moved. The hours come from the Payroll Export — a period does not count hours itself, because two engines counting the same hours produce two answers nobody reconciles.',
  'pay.period.tab.periods': 'Periods',
  'pay.period.tab.payslips': 'Payslips',
  'pay.period.action.add': 'New period',
  'pay.period.action.process': 'Process',
  'pay.period.action.approve': 'Approve',
  'pay.period.action.pay': 'Mark as paid',
  'pay.period.action.close': 'Close',
  'pay.period.action.export': 'Export CSV',
  'pay.period.action.remove': 'Remove period',
  'pay.period.column.code': 'Code',
  'pay.period.column.range': 'Range',
  'pay.period.column.payment': 'Payment date',
  'pay.period.column.staff': 'Payslips',
  'pay.period.column.gross': 'Gross (RM)',
  'pay.period.column.deductions': 'Deductions (RM)',
  'pay.period.column.net': 'Net (RM)',
  'pay.period.empty': 'No payroll periods. Create one to start.',
  'pay.period.error.load': 'The period list could not be loaded.',
  'pay.period.range': '{from} to {to}',
  'pay.period.filter.year': 'All years',
  'pay.period.stat.periods': 'Periods',
  'pay.period.stat.periods.hint': '{draft} still draft',
  'pay.period.stat.gross': 'Gross this year',
  'pay.period.stat.gross.hint': 'total of every period shown',
  'pay.period.stat.net': 'Net this year',
  'pay.period.stat.net.hint': 'after employee deductions',
  'pay.period.stat.employer': 'Employer cost',
  'pay.period.stat.employer.hint': 'the employer share of EPF, SOCSO and EIS',
  /*
   * Reprocessing a draft is what lets a corrected terminal clock or a repaired identity mapping flow
   * back in. After approval the figures are the record, so a mistake becomes an adjustment.
   */
  'pay.period.note.oneWay':
    'The order is one-way: draft → process → approve → pay → close. A draft can be reprocessed as many times as needed — that is what lets a corrected terminal clock or a repaired identity mapping flow back in. Once approved, those figures are the record, and a mistake is corrected as an adjustment in the following period.',
  'pay.period.note.unreviewed':
    'The statutory rates (EPF, SOCSO, EIS) have not been confirmed against the current schedules. Every deduction is calculated from the default values. Confirm them under Payroll Settings before the period is paid.',
  'pay.period.note.reviewLink': 'Open Payroll Settings',
  'pay.period.form.title': 'New payroll period',
  'pay.period.form.edit': 'Edit period',
  'pay.period.form.name': 'Period name',
  // The quoted example keeps the source's straight quotes.
  'pay.period.form.name.hint':
    'What people call this run, e.g. "August 2026 Salary".',
  'pay.period.form.year': 'Year',
  'pay.period.form.month': 'Month',
  'pay.period.form.month.hint':
    'Names the run and orders the list. It is not the period boundary — the range below decides which days are paid.',
  'pay.period.form.from': 'From date',
  'pay.period.form.to': 'To date',
  'pay.period.form.range.hint':
    'A 26th-to-25th cycle is common, so this range is independent of the month above.',
  'pay.period.form.payment': 'Payment date',
  'pay.period.form.note': 'Note',
  'pay.period.form.submit': 'Create period',
  'pay.period.process.title': 'Process period {code}',
  /*
   * The refund of instalments is stated because it is what stops a reprocess from deducting the same
   * loan twice.
   */
  'pay.period.process.body':
    'This rebuilds every payslip in this period. Payslips from the previous run are removed, and the loan and advance instalments that run deducted are refunded first so they are not deducted twice.',
  'pay.period.process.submit': 'Process now',
  'pay.period.process.done':
    '{staff} payslips built. Gross RM{gross}, deductions RM{deductions}, net RM{net}.',
  'pay.period.process.reimbursed':
    'Includes {count} claims and expenses paid back, RM{amount}, with no contributions.',
  'pay.reimbursement.label': 'Payment',
  'pay.reimbursement.waiting': 'Waiting for a payroll run',
  'pay.reimbursement.held': 'On payslip {no} ({period}), not yet paid',
  'pay.reimbursement.paid': 'Paid on payslip {no} ({period})',
  'pay.period.process.skipped':
    '{count} active staff have no basic salary and were skipped. They will not get a payslip until a basic salary is recorded on their staff record.',
  'pay.period.approve.title': 'Approve period {code}',
  'pay.period.approve.body':
    'Every payslip is checked so its rows add up to its net figure before anything is approved. After this those figures are the record — there is no way back, and corrections are made as adjustments in the following period.',
  'pay.period.approve.submit': 'Approve period',
  'pay.period.approve.done': '{count} payslips approved.',
};

/**
 * Batch 10b: paying and closing a period, payslips, and the allowance catalogue.
 *
 * PCB is rendered as MTD and LHDN as the IRB, for the same reason as EPF/SOCSO/EIS above: those are
 * the bodies' and the deduction's own English names.
 */
export const EN_LABELS_PAY_SLIPS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Paying, closing and removing a period
  // ---------------------------------------------------------------------------
  'pay.period.pay.title': 'Mark period {code} as paid',
  /*
   * The reason it gets its own column rather than living in the note: the reference is what reconciles
   * a bulk transfer against the payslips it covers.
   */
  'pay.period.pay.body':
    'The reference below is what reconciles the bulk transfer against the payslips it covers, so it is stored in a column of its own rather than inside the note.',
  'pay.period.pay.method': 'Payment method',
  'pay.period.pay.reference': 'Payment reference',
  'pay.period.pay.reference.placeholder': 'e.g. bank transfer batch no.',
  'pay.period.pay.submit': 'Mark as paid',
  'pay.period.close.title': 'Close period {code}',
  'pay.period.close.body':
    'A closed period is locked for audit. No write is accepted after this — not to the period, and not to any payslip inside it.',
  'pay.period.close.submit': 'Close period',
  'pay.period.remove.title': 'Remove period {code}',
  'pay.period.remove.body':
    'Only a draft can be removed, and a draft has no payslips worth keeping. Everything after that is a record of pay already calculated.',
  'pay.period.note.processFirst': 'Process the period first — there are no payslips to approve.',
  'pay.period.note.notDraft': 'Only a draft can be reprocessed or removed.',

  // ---------------------------------------------------------------------------
  // Payslips
  // ---------------------------------------------------------------------------
  /*
   * The reason every figure is stored as calculated: statutory rates move with a government
   * announcement, so a payslip recomputed next year would not match the one that was paid.
   */
  'pay.payslip.subtitle':
    'One row per person, for the period chosen. Every figure is stored as it was calculated — statutory rates change with a government announcement, so a payslip recomputed next year would not match the one that was paid.',
  'pay.payslip.filter.period': 'Choose a period',
  'pay.payslip.filter.department': 'All departments',
  'pay.payslip.empty': 'No payslips. Process the period to generate them.',
  'pay.payslip.error.load': 'The payslips could not be loaded.',
  'pay.payslip.selectPeriod': 'Choose a payroll period to see its payslips.',
  'pay.payslip.column.no': 'Payslip No.',
  'pay.payslip.column.staff': 'Staff',
  'pay.payslip.column.department': 'Department',
  'pay.payslip.column.basic': 'Basic',
  'pay.payslip.column.allowance': 'Allowances',
  'pay.payslip.column.overtime': 'Overtime',
  'pay.payslip.column.gross': 'Gross',
  'pay.payslip.column.deductions': 'Deductions',
  'pay.payslip.column.net': 'Net',
  'pay.payslip.action.open': 'Open payslip',
  'pay.payslip.detail.title': 'Payslip {no}',
  'pay.payslip.detail.earnings': 'Earnings',
  'pay.payslip.detail.deductions': 'Deductions',
  'pay.payslip.detail.employer': 'Employer share',
  'pay.payslip.detail.basis.bands':
    'SOCSO, EIS and LINDUNG worked out from the official contribution tables. EPF by percentage.',
  'pay.payslip.detail.basis.percent':
    'Statutory contributions worked out from the percentages in the payroll settings.',
  'pay.payslip.detail.attendance': 'Attendance in the period',
  'pay.payslip.detail.gross': 'Gross pay',
  'pay.payslip.detail.totalDeductions': 'Total deductions',
  'pay.payslip.detail.net': 'Net pay',
  'pay.payslip.detail.reimbursements': 'Claims paid back',
  'pay.payslip.list.reimbursed': 'incl. claims +{amount}',
  'pay.payslip.detail.totalReimbursements': 'Total paid back',
  'pay.payslip.detail.reimbursements.hint':
    'Not wages: no EPF, SOCSO, EIS or LINDUNG is charged. Net pay = gross − deductions + paid back.',
  'pay.payslip.detail.epfWages': 'EPF contributory wages',
  'pay.payslip.detail.contributoryWages': 'Ordinary monthly wages',
  'pay.payslip.detail.wages.hint':
    'Overtime is in neither. SOCSO and EIS are charged on ordinary monthly wages only.',
  'pay.payslip.detail.scheduledDays': 'Days scheduled',
  'pay.payslip.detail.presentDays': 'Days present',
  'pay.payslip.detail.absentDays': 'Days absent',
  'pay.payslip.detail.leaveDays': 'Days on leave',
  'pay.payslip.detail.overtimeHours': 'Approved overtime hours',
  'pay.payslip.detail.attendance.hint':
    'Stored on this payslip rather than read back. After the roster changes, the payslip can still be checked against itself.',
  'pay.payslip.detail.balanceFault':
    'This payslip does not balance: {reason} Reprocess the period before approving.',
  'pay.payslip.form.tax': 'MTD (RM)',
  /*
   * The consequence is the argument: a guessed figure under-deducts, and the employee is the one who
   * receives the bill.
   */
  'pay.payslip.form.tax.hint':
    'The system does not calculate MTD. It depends on declared reliefs, marital status and dependants under the IRB schedules — a guessed figure under-deducts, and the employee is the one who receives the bill.',
  'pay.payslip.form.other': 'Other deductions (RM)',
  'pay.payslip.form.other.hint': 'Any one-off deduction that has no row of its own.',
  'pay.payslip.form.note': 'Note',

  // ---------------------------------------------------------------------------
  // Allowances and the allowance type catalogue
  // ---------------------------------------------------------------------------
  'pay.allowance.title': 'Allowances',
  'pay.allowance.subtitle':
    'Recurring allowances, and the catalogue of types that decides how each one is calculated. A catalogue rather than fixed columns: a fifth allowance type should be one row, not a release.',
  'pay.allowance.tab.staff': 'Staff Allowances',
  'pay.allowance.tab.types': 'Allowance Types',
  'pay.allowance.type.subtitle':
    'What the organisation pays, and whether it counts towards EPF contributory wages. A travel reimbursement is not wages; a housing allowance is.',
  'pay.allowance.type.action.add': 'New type',
  'pay.allowance.type.column.code': 'Code',
  'pay.allowance.type.column.name': 'Name',
  'pay.allowance.type.column.mode': 'Calculation',
  'pay.allowance.type.column.default': 'Default',
  'pay.allowance.type.column.epf': 'EPF',
  'pay.allowance.type.column.used': 'In use',
  'pay.allowance.type.empty':
    'No allowance types. Create one before assigning staff allowances.',
  'pay.allowance.type.error.load': 'The allowance type catalogue could not be loaded.',
  'pay.allowance.type.epf.yes': 'Contributory',
  'pay.allowance.type.epf.no': 'Exempt',
  'pay.allowance.type.usage': '{count} staff',
  'pay.allowance.type.form.title': 'New allowance type',
  'pay.allowance.type.form.edit': 'Edit allowance type',
  'pay.allowance.type.form.code': 'Code',
  'pay.allowance.type.form.name': 'Name',
  'pay.allowance.type.form.description': 'Description',
  'pay.allowance.type.form.mode': 'Calculation method',
  'pay.allowance.type.form.mode.hint':
    'A percentage is calculated on the basic salary only, not on other allowances — otherwise the order they were read in would change the amount paid.',
  'pay.allowance.type.form.default': 'Default amount',
  'pay.allowance.type.form.default.hint':
    'Offered on the form. A per-staff row can differ.',
  'pay.allowance.type.form.epf': 'Counts towards EPF wages',
  /*
   * The direction of the default is argued: under-contributing is the problem an employee discovers
   * years later.
   */
  'pay.allowance.type.form.epf.hint':
    'On by default, the more cautious direction: under-contributing is the problem an employee discovers years later.',
  'pay.allowance.type.form.taxable': 'Taxable',
  'pay.allowance.type.form.frozen':
    'This type is already in use. The calculation method and EPF status cannot be changed — that would change amounts already paid. Deactivate it and create a new one.',
  'pay.allowance.section.subtitle':
    'Recurring by nature, so there is no period link: each run picks up the rows that are active and whose start date has arrived.',
  'pay.allowance.action.add': 'Assign allowance',
  'pay.allowance.column.staff': 'Staff',
  'pay.allowance.column.type': 'Type',
  'pay.allowance.column.value': 'Value',
};

/** Batch 10c: staff allowance rows, bonuses, commissions and the shared award decisions. */
export const EN_LABELS_PAY_AWARDS: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Staff allowance rows
  // ---------------------------------------------------------------------------
  'pay.allowance.column.resolved': 'Paid (RM)',
  'pay.allowance.column.window': 'In effect',
  'pay.allowance.empty': 'No staff allowances assigned.',
  'pay.allowance.error.load': 'The allowance list could not be loaded.',
  'pay.allowance.window.open': 'from {from}',
  // The spaced en dash is the range separator and stays exactly as it is.
  'pay.allowance.window.closed': '{from} – {to}',
  'pay.allowance.percentOf': '{percent}% of basic',
  'pay.allowance.form.title': 'Assign allowance',
  'pay.allowance.form.edit': 'Edit allowance',
  'pay.allowance.form.staff': 'Staff',
  'pay.allowance.form.type': 'Allowance type',
  'pay.allowance.form.value': 'Value',
  'pay.allowance.form.value.fixed': 'The amount per month in RM.',
  'pay.allowance.form.value.percent':
    'A percentage of the basic salary. Cannot exceed 100.',
  'pay.allowance.form.from': 'In effect from',
  'pay.allowance.form.from.hint':
    'Compared against the period. An allowance dated next quarter will not be paid before that date.',
  'pay.allowance.form.to': 'In effect until',
  'pay.allowance.form.to.hint': 'Leave blank for an allowance that continues.',
  'pay.allowance.form.note': 'Note',
  'pay.allowance.remove.title': 'Remove allowance',
  'pay.allowance.remove.body':
    'This removes the arrangement going forward only. Payslips that have already paid this allowance stay as paid — their figures are stored on those payslips.',

  // ---------------------------------------------------------------------------
  // Bonuses
  // ---------------------------------------------------------------------------
  'pay.bonus.title': 'Bonuses',
  /*
   * The consequence is the reason a period is required at approval: a run reads records by period, so
   * an approved bonus with no period is never paid.
   */
  'pay.bonus.subtitle':
    'A one-off payment, tied to the period that pays it. A bonus approved with no period will never be paid — a run reads records by period.',
  'pay.bonus.action.add': 'New bonus',
  'pay.bonus.action.generate': 'Generate from KPI',
  'pay.bonus.column.reference': 'Reference',
  'pay.bonus.column.staff': 'Staff',
  'pay.bonus.column.kind': 'Type',
  'pay.bonus.column.name': 'Description',
  'pay.bonus.column.amount': 'Amount (RM)',
  'pay.bonus.column.date': 'Date',
  'pay.bonus.column.period': 'Period',
  'pay.bonus.empty': 'No bonuses recorded.',
  'pay.bonus.error.load': 'The bonus list could not be loaded.',
  // Lowercase prose, sits beside a reference.
  'pay.bonus.fromAppraisal': 'from an appraisal',
  'pay.bonus.noPeriod': 'no period',
  'pay.bonus.form.title': 'New bonus',
  'pay.bonus.form.edit': 'Edit bonus',
  'pay.bonus.form.staff': 'Staff',
  'pay.bonus.form.kind': 'Bonus type',
  'pay.bonus.form.name': 'Description',
  'pay.bonus.form.amount': 'Amount (RM)',
  'pay.bonus.form.date': 'Date awarded',
  'pay.bonus.form.period': 'Payroll period',
  'pay.bonus.form.period.hint':
    'The period that will pay it. It can be left blank for now, but approval requires it.',
  'pay.bonus.form.note': 'Note',
  'pay.bonus.generate.title': 'Generate bonuses from KPI grades',
  /*
   * The distinction is the point: a grade carries a factor and the row carries the amount, which is
   * what lets HR hold or reschedule a bonus instead of it appearing out of nowhere on pay day.
   * HR stays uppercase.
   */
  'pay.bonus.generate.body':
    'Every appraisal finalised in the KPI period chosen produces one bonus row that still has to be approved. The grade carries the factor, the row carries the amount — that is the difference between a bonus HR can hold or reschedule and a bonus that appears out of nowhere on pay day.',
  'pay.bonus.generate.kpiPeriod': 'KPI period',
  'pay.bonus.generate.period': 'Payroll period',
  'pay.bonus.generate.submit': 'Generate bonuses',
  'pay.bonus.generate.done':
    '{created} bonuses generated as pending approval. {existing} already existed, {noGrade} had no grade factor, {noSalary} had no basic salary.',

  // ---------------------------------------------------------------------------
  // Commissions
  // ---------------------------------------------------------------------------
  'pay.commission.title': 'Commissions',
  'pay.commission.subtitle':
    'A one-off payment, tied to the period that pays it. Separate from a bonus because it is awarded by different people for different reasons, and the permission registry keeps them apart.',
  'pay.commission.action.add': 'New commission',
  'pay.commission.column.reference': 'Reference',
  'pay.commission.column.staff': 'Staff',
  'pay.commission.column.kind': 'Type',
  'pay.commission.column.name': 'Description',
  'pay.commission.column.amount': 'Amount (RM)',
  'pay.commission.column.date': 'Date',
  'pay.commission.column.period': 'Period',
  'pay.commission.empty': 'No commissions recorded.',
  'pay.commission.error.load': 'The commission list could not be loaded.',
  'pay.commission.form.title': 'New commission',
  'pay.commission.form.edit': 'Edit commission',
  'pay.commission.form.staff': 'Staff',
  'pay.commission.form.kind': 'Commission type',
  'pay.commission.form.name': 'Description',
  'pay.commission.form.amount': 'Amount (RM)',
  'pay.commission.form.date': 'Date earned',
  'pay.commission.form.period': 'Payroll period',
  'pay.commission.form.note': 'Note',

  // ---------------------------------------------------------------------------
  // Award decisions, shared by bonuses and commissions
  // ---------------------------------------------------------------------------
  'pay.award.approve.title': 'Approve {reference}',
  'pay.award.approve.body':
    'Approving makes this payable by the period named. The amount cannot be changed afterwards — it may already be on a payslip.',
  'pay.award.approve.submit': 'Approve',
  'pay.award.cancel.title': 'Cancel {reference}',
  'pay.award.cancel.body':
    'Cancelling stops it being paid. Something already paid cannot be cancelled — make an adjustment in the following period so there is a trail.',
  'pay.award.cancel.submit': 'Cancel',
  'pay.award.note': 'Decision note',
  'pay.award.remove.title': 'Remove {reference}',
  'pay.award.locked': 'Only a record awaiting a decision can be edited.',

  // ---------------------------------------------------------------------------
  // Loans
  // ---------------------------------------------------------------------------
  'pay.loan.title': 'Loans',
  /*
   * The last clause is the reason the balance moves inside the payslip transaction: when the two
   * disagree, the balance is what people believe.
   */
  'pay.loan.subtitle':
    'A loan repaid through instalments from salary. The balance is moved by the payroll run inside the same transaction as the payslip that deducts it — outside that, the balance and the payslip can disagree, and the balance is what people believe.',
  'pay.loan.action.add': 'New loan',
  'pay.loan.column.reference': 'Reference',
  'pay.loan.column.staff': 'Staff',
  'pay.loan.column.principal': 'Principal (RM)',
  'pay.loan.column.instalment': 'Instalment (RM)',
  'pay.loan.column.progress': 'Progress',
};

/** Batch 10d: loans, salary advances, lending decisions and the statutory rate settings. */
export const EN_LABELS_PAY_LENDING: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Loans
  // ---------------------------------------------------------------------------
  'pay.loan.column.balance': 'Balance (RM)',
  'pay.loan.column.startsOn': 'Deductions start',
  'pay.loan.empty': 'No loans recorded.',
  'pay.loan.error.load': 'The loan list could not be loaded.',
  'pay.loan.progress': '{paid} of {total}',
  'pay.loan.form.title': 'New loan',
  'pay.loan.form.staff': 'Staff',
  'pay.loan.form.principal': 'Loan amount (RM)',
  'pay.loan.form.instalment': 'Monthly instalment (RM)',
  /*
   * The worked example is the argument: deducting the full instalment against a small remaining balance
   * collects more than is owed.
   */
  'pay.loan.form.instalment.hint':
    'The instalment agreed. The last instalment takes whatever balance is left rather than the full figure — deducting the full amount against an RM40 balance would collect more than is owed.',
  'pay.loan.form.months': 'Number of instalments',
  'pay.loan.form.issuedOn': 'Date issued',
  'pay.loan.form.startsOn': 'Deductions start',
  'pay.loan.form.startsOn.hint':
    'Compared against the payroll period. A loan starting next month will not be deducted in this month’s run.',
  'pay.loan.form.purpose': 'Purpose',
  'pay.loan.form.note': 'Note',

  // ---------------------------------------------------------------------------
  // Salary advances
  // ---------------------------------------------------------------------------
  'pay.advance.title': 'Salary Advances',
  'pay.advance.subtitle':
    'An advance recovered over the number of months chosen. The only difference from a loan is where the instalment comes from: a loan carries an agreed instalment, an advance divides the amount by the months.',
  'pay.advance.action.add': 'New advance',
  'pay.advance.column.reference': 'Reference',
  'pay.advance.column.staff': 'Staff',
  'pay.advance.column.principal': 'Amount (RM)',
  'pay.advance.column.instalment': 'Deduction (RM)',
  'pay.advance.column.progress': 'Progress',
  'pay.advance.column.balance': 'Balance (RM)',
  'pay.advance.column.startsOn': 'Deductions start',
  'pay.advance.empty': 'No advances recorded.',
  'pay.advance.error.load': 'The advance list could not be loaded.',
  'pay.advance.progress': '{paid} of {total} months',
  'pay.advance.form.title': 'New advance',
  'pay.advance.form.staff': 'Staff',
  'pay.advance.form.principal': 'Advance amount (RM)',
  'pay.advance.form.months': 'Months to repay',
  'pay.advance.form.months.hint':
    'The monthly deduction is the amount divided by the months.',
  'pay.advance.form.preview': 'Monthly deduction: RM{amount}',
  'pay.advance.form.issuedOn': 'Date given',
  'pay.advance.form.startsOn': 'Deductions start',
  'pay.advance.form.reason': 'Reason',
  'pay.advance.form.note': 'Note',

  // ---------------------------------------------------------------------------
  // Lending decisions, shared by loans and advances
  // ---------------------------------------------------------------------------
  'pay.lending.approve.title': 'Approve {reference}',
  'pay.lending.approve.body':
    'Approving makes it active, and the next payroll run starts deducting instalments from salary.',
  'pay.lending.approve.submit': 'Approve',
  'pay.lending.cancel.title': 'Cancel {reference}',
  /*
   * The reason cancellation closes once a deduction has happened: it would leave money taken with
   * nothing recording why.
   */
  'pay.lending.cancel.body':
    'It can only be cancelled while no instalment has been deducted. Once salary has been deducted, cancelling would leave money taken with nothing recording why — make the repayment as an adjustment instead.',
  'pay.lending.cancel.submit': 'Cancel',
  'pay.lending.locked':
    'Instalments have already been deducted from salary — this record cannot be removed.',
  'pay.lending.remove.title': 'Remove {reference}',

  // ---------------------------------------------------------------------------
  // Statutory rates
  // ---------------------------------------------------------------------------
  'pay.settings.title': 'Payroll Settings',
  /*
   * The argument for rates as editable data: the EIS ceiling has already moved twice by government
   * announcement, and a rate in a source file means a release in order to obey the law.
   */
  'pay.settings.subtitle':
    'Statutory rates, notifications and email wording. The rates are editable data rather than constants in code: the EIS ceiling has already changed twice by government announcement, and a rate inside a source file means a release in order to comply with the law.',
  'pay.settings.group.epf': 'EPF',
  'pay.settings.group.socso': 'SOCSO',
  'pay.settings.group.eis': 'EIS',
  'pay.settings.group.cycle': 'Pay cycle',
  'pay.settings.group.review': 'Rate confirmation',
  'pay.settings.epfEmployeeRate': 'Employee rate (%)',
  'pay.settings.epfEmployerRate': 'Employer rate at or below the threshold (%)',
  'pay.settings.epfEmployerRateHigh': 'Employer rate above the threshold (%)',
  'pay.settings.epfEmployerRateHigh.hint':
    'The statutory step at that threshold goes down, not up. Entered the wrong way round it over-contributes for every senior employee, every month.',
  'pay.settings.epfWageThreshold': 'Wage threshold (RM)',
  'pay.settings.epfIncludeBonus': 'Count bonuses and commissions as EPF wages',
  'pay.settings.epfIncludeBonus.hint':
    'They are EPF wages. This toggle exists because a particular organisation may differ.',
  'pay.settings.epf.note':
    'Overtime is not in the EPF base. Overtime pay is not contributory wages.',
  'pay.settings.socsoEmployeeRate': 'Employee rate (%)',
  'pay.settings.socsoEmployerRate': 'Employer rate (%)',
  'pay.settings.socsoWageCeiling': 'Wage ceiling (RM)',
  'pay.settings.socsoWageCeiling.hint': '0 means no ceiling.',
  'pay.settings.socsoIncludeOvertime': 'Count overtime pay as SOCSO, EIS and LINDUNG wages',
  'pay.settings.socsoIncludeOvertime.hint':
    'The definition of wages in Act 4 section 2(24) and Act 800 section 2 includes overtime pay; the LINDUNG 24 Jam FAQ (Q26) uses the same definition. Off by default because it changes deductions. Only periods processed from now on are affected; approved payslips do not change.',
  'pay.settings.eisEmployeeRate': 'Employee rate (%)',
  'pay.settings.eisEmployerRate': 'Employer rate (%)',
  'pay.settings.eisWageCeiling': 'Wage ceiling (RM)',
  'pay.settings.payDay': 'Pay day',
  'pay.settings.payDay.hint':
    'A day of the month, offered as the default on a new period.',
  'pay.settings.ratesReviewed': 'The rates have been reviewed and confirmed',
  'pay.settings.ratesReviewed.hint':
    'Only tick this after finance has compared every rate above against the EPF and SOCSO schedules in force. Until then, every screen and every export file carries a warning.',
  'pay.settings.ratesReviewed.adminOnly':
    'Only an administrator can change this tick.',
  'pay.settings.action.save': 'Save settings',
  'pay.settings.saved': 'Payroll settings saved.',
  'pay.settings.error.load': 'The payroll settings could not be loaded.',
  // The uppercase word is uppercase in the source too.
  'pay.settings.caveat.unverified':
    'The default values here have NOT been confirmed against the current statutory schedules. They are a starting point so the screen can be used; finance must confirm them before any period is paid.',
  /*
   * The honest limitation: the real contribution is a wage band table in fixed sen amounts, so these
   * figures are close but not exact.
   */
  'pay.settings.caveat.socsoBandsOff':
    'Until the official contribution tables are turned on, SOCSO and EIS are calculated as a capped percentage. The actual contribution is a 65-band wage table with fixed sen amounts, so figures here can differ from the SOCSO statement by a few sen. The official tables are on the Contribution tables tab.',
  'pay.settings.caveat.pcb':
    'MTD is not calculated at all. It depends on declared reliefs, marital status and dependants under the IRB schedules — a guessed figure under-deducts and the employee is the one who receives the bill at assessment. It is entered by hand on each payslip.',
  'pay.settings.caveat.lindungBands':
    'Until the official contribution tables are turned on, LINDUNG 24 Jam is calculated as a capped percentage from the dated rates on the LINDUNG 24 Jam tab, on the same wages as SOCSO, so figures can differ from the official table by a few sen.',
  'pay.settings.caveat.heading': 'What to know before ticking this as reviewed',

  // ---------------------------------------------------------------------------
  // Shared controls
  // ---------------------------------------------------------------------------
  'pay.form.periodNone': 'No period',
  'pay.filter.period': 'All periods',
  'pay.filter.type': 'All types',
  'pay.action.edit': 'Edit',
  'pay.action.remove': 'Remove',

  // ---------------------------------------------------------------------------
  // LINDUNG 24 Jam
  // ---------------------------------------------------------------------------
  'pay.lindung.tab': 'LINDUNG 24 Jam',
  'pay.bands.tab':
    'Contribution tables',
  'pay.bands.title':
    'Official contribution tables',
  'pay.bands.subtitle':
    'SOCSO, EIS and LINDUNG 24 Jam by wage band, as the official tables print them',
  'pay.bands.intro':
    'The official tables print contributions as fixed amounts per wage band, not as a percentage. Check the comparison below first. The tables are used only after an administrator ticks "reviewed" and turns them on. Payslips already approved, paid or closed do not change.',
  'pay.bands.kwspMissing':
    'EPF is not in yet: the official Third Schedule could not be downloaded from the KWSP site, so EPF stays on the percentages in the Statutory Rates tab. The file needed:',
  'pay.bands.error.load':
    'Could not load the contribution tables',
  'pay.bands.group.state':
    'Table status',
  'pay.bands.state.on':
    'In use',
  'pay.bands.state.off':
    'Not in use',
  'pay.bands.reviewed':
    'Table rates have been reviewed',
  'pay.bands.reviewed.hint':
    'Tick only after you have checked every table against the official documents and read the comparison below. Nothing ticks it automatically. Unticking it also turns the tables off.',
  'pay.bands.enabled':
    'Use the tables in payroll runs',
  'pay.bands.enabled.hint':
    'On: SOCSO, EIS and LINDUNG come from the tables on the next run. Off: the percentage arithmetic as now. Needs "reviewed" first.',
  'pay.bands.adminOnly':
    'Only an administrator can mark the tables reviewed or turn them on.',
  'pay.bands.saved.on':
    'Contribution tables turned on. They are used on the next payroll run.',
  'pay.bands.saved.reviewed':
    'Tables marked reviewed. They are not used until turned on.',
  'pay.bands.saved.off':
    'Contribution tables turned off. Payroll runs stay on percentages.',
  'pay.bands.examples.title':
    'Example payslips: before and after',
  'pay.bands.examples.subtitle':
    'Basic pay only, a citizen under 60, participating in LINDUNG. Figures that change are in bold.',
  'pay.bands.empty':
    'No table for this month',
  'pay.bands.col.item':
    'Item',
  'pay.bands.col.before':
    'now',
  'pay.bands.col.after':
    'tables',
  'pay.bands.line.epfEmployee':
    'EPF employee',
  'pay.bands.line.socsoEmployee':
    'SOCSO employee',
  'pay.bands.line.eisEmployee':
    'EIS employee',
  'pay.bands.line.lindungEmployee':
    'LINDUNG 24 Jam employee',
  'pay.bands.line.employeeTotal':
    'Total statutory deductions',
  'pay.bands.line.netPay':
    'Net pay',
  'pay.bands.line.socsoEmployer':
    'SOCSO employer',
  'pay.bands.line.eisEmployer':
    'EIS employer',
  'pay.bands.line.employerTotal':
    'Total employer contributions',
  'pay.bands.staff.title':
    'Comparison for every staff member',
  'pay.bands.staff.subtitle':
    'Basic pay and contributory allowances for the month picked. Nothing is saved.',
  'pay.bands.month':
    'Month',
  'pay.bands.staff.totals':
    'Difference in employee deductions {employee}, employer contributions {employer}. {notes} staff have a category warning.',
  'pay.bands.staff.empty':
    'No salaried staff',
  'pay.bands.col.staff':
    'Staff',
  'pay.bands.col.wages':
    'Contributory wages',
  'pay.bands.col.category':
    'Category',
  'pay.bands.col.employeeBefore':
    'Deductions now',
  'pay.bands.col.employeeAfter':
    'Deductions by table',
  'pay.bands.col.diff':
    'Employee diff.',
  'pay.bands.col.employerDiff':
    'Employer diff.',
  'pay.bands.note.noDob':
    'No date of birth: treated as under 60 (First Category, EIS charged). Enter the date of birth on the staff record.',
  'pay.bands.note.noCitizenship':
    'No citizenship: treated as a local citizen. Enter the citizenship on the staff record.',
  'pay.bands.note.joinedAfter55':
    'Joined at age 55 or over: kept on First Category because earlier contribution history is not on record. Check with PERKESO.',
  'pay.bands.note.joinedAfter57':
    'Joined at age 57 or over: EIS still charged because earlier contribution history is not on record. Check with PERKESO.',
  'pay.bands.note.foreignNoEis':
    'Foreign worker: no EIS (Act 800, First Schedule paragraph 10). SOCSO is worked out as for a local worker: the Employment Injury Scheme and, since 1 July 2024, the Invalidity Scheme. If this person holds a Malaysian identity card under reg. 5(3)(c) of the National Registration Regulations 1990, EIS still applies: check with PERKESO.',
  'pay.bands.note.categoryNotApplied':
    'This person\'s age or citizenship (60 or over, under 18, or a foreign worker) changes the category in the official tables, but the tables are not on yet, so the usual percentages were used.',
  'pay.bands.note.noBandsSocso':
    'No SOCSO table for this month: percentages used.',
  'pay.bands.note.noBandsEis':
    'No EIS table for this month: percentages used.',
  'pay.bands.note.noBandsLindung':
    'No LINDUNG table for this month: percentages used.',
  'pay.bands.note.unknown':
    'Unrecognised category warning',
  'pay.bands.category.first':
    'First Category',
  'pay.bands.category.second':
    'Second Category (60+)',
  'pay.bands.eis.yes':
    'EIS charged',
  'pay.bands.eis.no':
    'No EIS',
  'pay.bands.tables.title':
    'Tables in force',
  'pay.bands.tables.subtitle':
    'Every row is taken from the official documents below; click to open a table',
  'pay.bands.missingMonth':
    'No table this month for: {schemes}. Those schemes stay on percentages.',
  'pay.bands.table.socso.first':
    'SOCSO First Category (Act 4)',
  'pay.bands.table.socso.second':
    'SOCSO Second Category (Act 4)',
  'pay.bands.table.eis.all':
    'EIS (Act 800)',
  'pay.bands.table.lindung.all':
    'LINDUNG 24 Jam (SKBBK)',
  'pay.bands.table.meta':
    '{rows} bands · in force {from} to {to}',
  'pay.bands.table.noEnd':
    'now',
  'pay.bands.col.band':
    'Monthly wage band',
  'pay.bands.col.employer':
    'Employer',
  'pay.bands.col.employee':
    'Employee',
  'pay.bands.band.upTo':
    'Up to {to}',
  'pay.bands.band.between':
    'Over {from} up to {to}',
  'pay.bands.band.above':
    'Over {from}',
  'pay.lindung.title': 'LINDUNG 24 Jam',
  'pay.lindung.subtitle':
    'The employee\'s contribution to SOCSO for 24-hour cover, including outside working hours. The rates are dated, and each pay period uses the rate for its own month.',
  'pay.lindung.who.heading': 'Who is deducted',
  'pay.lindung.who.start': 'From June 2026 wages. Pay periods before June 2026 are not deducted.',
  'pay.lindung.who.foreign': 'Foreign workers: mandatory, with no opt-out.',
  'pay.lindung.who.local':
    'Local employees (citizens and PRs): in by default. Those who opted out on the Lindung Faedah portal (13 July to 31 August 2026) are marked "Opted out" on their staff record, and are not deducted from July 2026.',
  'pay.lindung.who.june':
    'June 2026 contributions are mandatory for everyone, including those who later opted out, and cannot be refunded.',
  'pay.lindung.who.otherEmployer':
    'More than one employer: only one of them deducts. Mark "Deducted by another employer" when that employer is not us.',
  'pay.lindung.who.base':
    'Paid entirely by the employee; there is no employer share. Calculated on the same wages as SOCSO, up to the ceiling.',
  'pay.lindung.who.source':
    'Source: SOCSO LINDUNG 24 Jam FAQ Ver2.3 (June 2026), checked 30 December 2026.',
  'pay.lindung.rates.title': 'Rates by month',
  'pay.lindung.rates.subtitle':
    'A pay period uses the latest rate that has started by its month. Phase 2 (1.00% from June 2028) and phase 3 (1.25% from June 2031) are added once their dates are gazetted.',
  'pay.lindung.rates.add': 'Add rate',
  'pay.lindung.rates.empty': 'No rates. Without a rate, no LINDUNG is deducted.',
  'pay.lindung.col.from': 'Starts (month)',
  'pay.lindung.col.rate': 'Employee rate',
  'pay.lindung.col.ceiling': 'Wage ceiling',
  'pay.lindung.col.note': 'Note',
  'pay.lindung.col.phaseEnd': 'Phase ends',
  'pay.lindung.staff.wages': 'SOCSO wages recorded on the payslip',
  'pay.lindung.phase.soon':
    'The current LINDUNG phase ({rate}%) ends on {endsOn}, in {days} days, and the next phase\'s rate has not been entered. After that date payroll keeps deducting {rate}%. Enter the new rate only once PERKESO has officially set it.',
  'pay.lindung.phase.ended':
    'The LINDUNG phase at {rate}% ended on {endsOn} ({days} days ago) and no new rate has been entered, so payroll still deducts {rate}%. Check PERKESO\'s official rate and enter the next phase.',
  'pay.lindung.col.actions': 'Actions',
  'pay.lindung.col.period': 'Period',
  'pay.lindung.col.month': 'Month',
  'pay.lindung.col.status': 'Status',
  'pay.lindung.col.payslips': 'Payslips',
  'pay.lindung.col.shortfall': 'Estimated shortfall',
  'pay.lindung.affected.title': 'Affected periods',
  'pay.lindung.affected.subtitle':
    'Periods from June 2026 that were processed, approved, paid or closed without a LINDUNG deduction.',
  'pay.lindung.affected.none':
    'No affected periods. Every locked period from June 2026 carries the LINDUNG deduction it should.',
  'pay.lindung.affected.warn':
    'The payslips in these periods are not changed. Check each one and make an adjustment in the next draft period. The estimate uses today\'s rates and staff standing.',
  'pay.lindung.form.addTitle': 'Add LINDUNG rate',
  'pay.lindung.form.editTitle': 'Edit LINDUNG rate',
  'pay.lindung.form.description':
    'This rate only reaches draft periods processed from now on. Payslips already approved stay as they were.',
  'pay.lindung.form.month': 'Starts from',
  'pay.lindung.form.month.hint': 'The first contribution month. No earlier than {month}.',
  'pay.lindung.form.rate': 'Employee rate (%)',
  'pay.lindung.form.rate.hint': 'For example 0.75 for 0.75%. At most 10.',
  'pay.lindung.form.ceiling': 'Wage ceiling (RM)',
  'pay.lindung.form.note': 'Note',
  'pay.lindung.form.note.hint': 'Where this figure came from, for whoever checks it next.',
  'pay.lindung.form.phaseEnd': 'Phase ends (optional)',
  'pay.lindung.form.phaseEnd.hint': 'The last day of this phase, when the law states one. The screens warn about six months before it.',
  'pay.lindung.remove.title': 'Remove LINDUNG rate',
  'pay.lindung.remove.body':
    'Remove the {rate}% rate starting {month}? Draft periods from now on will use the rate before it. Payslips already approved do not change.',
  'pay.lindung.saved': 'LINDUNG rate saved.',
  'pay.lindung.removed': 'LINDUNG rate removed.',
  'pay.lindung.error.load': 'The LINDUNG rates could not be loaded.',
  'pay.lindung.fault.month': 'The month has to be in the form YYYY-MM.',
  'pay.lindung.fault.beforeStart': 'A rate cannot start before June 2026.',
  'pay.lindung.fault.rate': 'The rate has to be above 0 and no more than 10%.',
  'pay.lindung.fault.ceiling': 'The wage ceiling has to be above 0.',
  'pay.lindung.fault.phaseEnd': 'The phase end date is not valid.',
  'pay.lindung.fault.phaseEndBefore': 'The phase cannot end before the month its rate starts.',
  'pay.settings.tab.rates': 'Statutory Rates',
};

/**
 * Batch 11a: the terminal list, the add dialog, connection mode and the ingest endpoint.
 *
 * Hikvision and ISAPI vocabulary stays: push, pull, heartbeat, firmware, MAC, ISAPI, and the stored
 * values `timeMode: manual`, `direct` and `agent`. Those are what the terminal's own interface says,
 * and an operator comparing the two screens has to be able to match the words.
 */
export const EN_LABELS_DEVICE: Partial<Record<LabelKey, string>> = {
  // Status chips, uppercase in the source and uppercase here.
  'device.status.online': 'ONLINE',
  'device.status.degraded': 'DEGRADED',
  'device.status.offline': 'OFFLINE',
  'device.status.unknown': 'NOT CHECKED',

  // Matches `nav.settings.devices`.
  'device.title': 'Terminals',
  'device.subtitle':
    'Every attendance terminal and site connector: add one, check how it is doing, and fix it when something is wrong.',
  'device.tabs.aria': 'Device settings',
  'device.summary.aria': 'Terminal connection summary',
  'device.summary.mode': 'Connection mode: {mode}',
  'device.summary.sync.at': 'Last synced {time}',
  'device.summary.sync.never': 'Never synced',
  'device.summary.serial': 'latest serial #{serial}',
  'device.tab.list':
    'Terminals',
  'device.tab.connection':
    'Push Setup',
  'device.tab.health': 'Health & Clock',

  'device.warning.drift':
    'The clock has drifted {seconds}s from the server. Records written now inherit this error.',
  // `timeMode: manual` is a stored value and stays literal.
  'device.warning.manualClock':
    'timeMode is manual, so the clock drift will keep growing.',
  'device.warning.capacity':
    'Capacity is nearly full: {enrolled}/{capacity}. The next enrolment risks failing.',
  'device.warning.remoteCheck':
    'Remote verification is active through "{channel}". Every scan waits {timeout}s.',

  'device.capability.faceFirmwareUnknown':
    'The firmware version is not known yet. Uploading a face needs V1.5 or newer, so enrol faces at the terminal itself until it reports its version.',
  'device.capability.faceFirmwareOld':
    'Firmware {firmware} does not accept uploaded faces (V1.5 or newer is required). Faces must be enrolled at the terminal itself.',

  'device.capability.agent.openDoor':
    'This terminal is reached through the on-site connector, so a command takes several seconds to arrive. A door that opens after a delay like that opens when nobody is expecting it — open it at the terminal itself.',
  'device.capability.agent.setClock':
    'The connector sets its terminals’ clocks itself, from the cloud time it receives on every heartbeat. A timestamp queued from here is already stale when it is collected, and writing a stale time to a clock bakes in the drift this was meant to correct. Set an NTP host instead.',

  'device.list.count': '{count} terminals',
  /*
   * The reason the periodic pull is kept even with push working: push is faster but it is not the source
   * of truth.
   */
  'device.list.subtitle':
    'Open a row for details. “Check now” asks every terminal how it is at this moment.',
  'device.list.add': 'Add Terminal',
  'device.list.search': 'Search a terminal name or address…',
  'device.list.empty': 'No terminals registered yet.',
  'device.error.load': 'Could not load the terminals',
  'device.error.sync': 'The sync failed',
  'device.error.import': 'The import failed',
  'device.sync.done': '{name}: {stored} new events, {duplicates} already present.',
  'device.sync.failed': '{name}: {error}',
  // Names the mapping screen, so it matches `nav.staff.mapping`.
  'device.import.done':
    '{name}: {users} users read, {mapped} matched, {review} need review under Terminal ID Mapping.',

  'device.column.name': 'Name',
  'device.column.address': 'Address',
  'device.column.clock': 'Clock',
  // Two numbers of different kinds: this system's enrolment record, and a model limit.
  'device.column.enrolled': 'Enrolled / limit',
  'device.column.serial': 'Serial',
  'device.column.seen': 'Seen',
  'device.row.viaAgent': 'via {agent}',
  'device.row.noSerial': 'No serial number — scans refused',
  // Lowercase prose, sits beside the terminal name.
  'device.row.unknownModel': 'model unknown',
  'device.row.neverSeen': 'never',
  'device.row.edit': 'Edit terminal settings',
  'device.row.sync': 'Sync now',
  'device.row.importUsers': 'Read the user list from the terminal',
  'device.row.expand': 'terminal details',

  /*
   * Only the first blocker reaches the tooltip, so each of these stands alone as a whole reason.
   * A terminal that has recorded anything is never deletable, and the wording has to read as that
   * rather than as a feature that is broken on every row.
   */
  'device.row.remove': 'Remove terminal',
  'device.remove.blocked.rawEvents':
    'The raw scan log for this terminal is still here, so its record cannot be removed. That log is the evidence behind every attendance figure derived from it, and nothing anywhere in this system deletes it.',
  'device.remove.blocked.punches':
    'Punches recorded by this terminal are still here, so its record cannot be removed. Removing it would leave those punches with no terminal that recorded them.',
  'device.remove.blocked.exceptions':
    '{count} attendance exceptions refer to this terminal, including the written reason that closed them. Its record cannot be removed.',
  'device.remove.blocked.enrolments':
    '{count} staff are mapped to this terminal, and those mappings are the only record of who was enrolled on that unit. Its record cannot be removed while they are there.',
  'device.remove.blocked.active':
    'Deactivate this terminal first, under the Connection tab of its editor. Removal is only offered once it has stopped recording.',

  'device.remove.title': 'Remove {name}?',
  'device.remove.description':
    'No scan, punch, exception or staff mapping refers to this terminal. That is why it can be removed — and why one that has recorded anything cannot.',
  'device.remove.note':
    'What goes with it is this terminal’s bookkeeping and nothing else: the pull cursor and sync state, commands never collected, connector snapshots, and terminal IDs still waiting to be mapped. All of it refers to a unit that will no longer exist.',
  'device.remove.submit': 'Remove terminal',
  'device.removed': '{name} removed, along with {rows} bookkeeping rows that referred to it.',

  'device.detail.model': 'Model',
  'device.detail.firmware': 'Firmware',
  'device.detail.serial': 'Serial no.',
  'device.detail.mac': 'MAC',
  'device.detail.location': 'Location',
  'device.detail.clockMode': 'Clock mode',
  'device.detail.lastSync': 'Last sync',
  'device.detail.lastPush': 'Last push',
  // What the two figures in the Enrolled / limit column are. The count is certainly not from the
  // unit; the limit is read off it on a protocol that publishes one, and this screen cannot tell.
  'device.detail.enrolled': 'Enrolled / limit',
  'device.detail.enrolled.source':
    '{enrolled} from this system’s own record, not a count read from the unit. The limit of {capacity} is the ceiling this system enforces, and it is what refuses the next enrolment once it is reached. It is read from the unit on a protocol that publishes its limit and a model figure on one that does not — this screen cannot tell which.',
  'device.detail.recovered': 'Recovered by pull',
  /*
   * The reassurance matters as much as the diagnosis: attendance is still correct, it just arrives late.
   */
  'device.detail.recoveredNote':
    '{count} events were found by the periodic pull that push never sent. A number that keeps climbing means push cannot be relied on for this terminal — attendance is still correct, it just arrives late.',
  // Names the tab, so it matches `device.tab.health`.
  'device.detail.drifted':
    'The clock is off by {drift}. Every scan recorded now carries that error.',

  'device.dialog.add': 'Add terminal',
  'device.dialog.description': 'The terminal is probed immediately after it is saved.',
  'device.dialog.name': 'Name',
  'device.dialog.name.placeholder': 'e.g. Main Door',
  'device.dialog.host': 'IP / hostname',
  'device.dialog.host.lastKnown': 'Last known address',
  'device.dialog.host.lastKnown.hint':
    'The server never contacts this terminal — the terminal contacts the server. This address is stored for diagnosis only.',
  'device.dialog.port': 'Port',
  'device.dialog.serial': 'Serial number',
  'device.dialog.serial.hint.required':
    'This terminal identifies itself to the server by its serial number alone. Take it from the label on the unit or from its own menu — without it, every scan is refused as coming from an unregistered terminal.',
  'device.dialog.serial.hint.optional':
    'Optional. The probe after saving reads it from the terminal and fills it in.',

  'device.dialog.https': 'Use HTTPS',
  'device.dialog.username': 'Username',
  'device.dialog.password': 'Password',
  'device.dialog.location': 'Location',
  'device.dialog.location.none': 'None',
  /*
   * The reason for probing on save: an address or credential mistake shows up now rather than as missing
   * attendance tomorrow.
   */
  'device.dialog.credentialNote':
    'The password is encrypted before storage and is never returned. The terminal is probed immediately so an address or credential mistake shows up now, not as missing attendance tomorrow.',
  'device.dialog.probing': 'Probing…',
  'device.dialog.submit.add': 'Add and probe',

  'device.dialog.blocked.name': 'Enter a terminal name.',
  'device.dialog.blocked.host': 'Enter the terminal address.',
  'device.dialog.blocked.serial':
    'Enter the serial number. This protocol identifies the terminal by it and nothing else, so without one every scan is refused.',
  'device.dialog.blocked.password': 'Enter the device password.',
  'device.saved.added': '{name} added and probed.',
  'device.saved.added.warnings': '{name} added and probed — {count} warnings.',
  'device.saved.added.unreachable': '{name} added but could not be reached: {error}',

  // ---------------------------------------------------------------------------
  // Connection mode
  // ---------------------------------------------------------------------------
  'device.connection.title': 'Connection mode',
  'device.connection.subtitle':
    'Set at installation. Changing it moves where the database and the server live, not just one setting.',
  'device.connection.error.load': 'Could not load it',
  // The two mode names are the stored values and stay.
  'device.connection.direct': 'Direct',
  'device.connection.direct.body':
    'The server sits on the same LAN as the terminals. Terminals push to the server, and the server pulls directly from the terminals.',
  'device.connection.agent': 'Agent',
  'device.connection.agent.body':
    'The server is in the cloud. An on-site connector dials out to the server, so no inbound port has to be opened on the hospital network.',
  'device.connection.fixed':
    'The mode is set through {env} and cannot be changed from this screen.',

  // ---------------------------------------------------------------------------
  // Ingest endpoint
  // ---------------------------------------------------------------------------
  'device.ingest.callback.title': 'Dial-out terminal endpoint',
  'device.ingest.callback.subtitle':
    'A ZKTeco terminal contacts the server and identifies itself by serial number. Point the terminal at the address below.',
  'device.ingest.callback.records': 'Records received',
  'device.ingest.callback.handshakes': 'Handshakes',
  'device.ingest.callback.commands': 'Commands sent',
  'device.ingest.callback.duplicates': 'Duplicates refused',
  'device.ingest.callback.outOfRange': 'Outside date range',
  'device.ingest.callback.unregistered': 'Unknown serial',
  'device.ingest.callback.auth.none': 'None — identified by serial number',
  'device.ingest.callback.unregistered.note':
    '{count} requests arrived with a serial number that is on no registered terminal, so they were refused. That terminal works and is reaching the server — it is the record here that lacks its serial number. Copy the serial from the terminal menu and enter it in the device editor.',
  'device.ingest.callback.missingSerial':
    'No serial number on: {names}. These terminals cannot be matched to the scans they send until a serial number is entered.',

  'device.ingest.callback.allow.group': 'Allowed addresses',
  'device.ingest.callback.allow.label': 'Source addresses',
  'device.ingest.callback.allow.hint':
    'Comma separated. An exact address, a CIDR range, or a wildcard such as 203.0.113.* are all accepted. Private network addresses are always allowed without being listed.',
  'device.ingest.callback.allow.state.set': 'Listed',
  'device.ingest.callback.allow.state.empty': 'Empty',
  'device.ingest.callback.allow.save': 'Save list',
  'device.ingest.callback.allow.actions.hint':
    'Takes effect within seconds. Terminals on the same LAN are unaffected.',
  'device.ingest.callback.allow.empty.note':
    'The list is empty, so only terminals on a private network can file attendance. A terminal reaching this server over the internet is refused until its site’s public address is listed here.',
  'device.ingest.callback.blocked.note':
    '{count} requests were refused because their source address is public and not on the list. The most recent came from {address} at {when} — if that is your site, add it above.',
  'device.ingest.callback.allow.saved': 'Address list saved.',
  'device.ingest.callback.lastSource': 'Last source seen',
  'device.ingest.callback.proxyBlind':
    'Requests are arriving as {address}, so the server cannot see where they came from. Every request reads as a private network and is allowed, so the address list below refuses nothing. The reverse proxy in front of this server must set {header} before that list means anything.',

  /*
   * The counters measure this server's own listener. A terminal behind a connector dials that
   * connector instead, so none of its traffic passes through the counted path.
   */
  'device.ingest.callback.subtitle.viaAgent':
    'The counts below measure this server’s listener only. Every dial-out terminal here is reached through a site connector, so it contacts the connector rather than this server.',
  'device.ingest.callback.viaAgent.note':
    'Reached through a connector: {names}. Their handshakes and records land on the connector’s listener on the site LAN and are forwarded here in batches, so the counts above do not include them. The scans that arrived are in Attendance › Attendance Records › Scan Log, and the connector’s own state is on the Connector tab.',
  'device.ingest.callback.viaAgent.only':
    'Nothing points at the address below, so the counts above stay at zero — that is not a fault. The address a connector terminal uses is its own connector’s LAN address, shown on the Connector tab.',

  'device.ingest.title': 'Ingest endpoint',
  'device.ingest.subtitle': 'Where terminals send events, and how well that is going.',
  'device.ingest.pushed': 'Events via push',
  'device.ingest.pulled': 'Events via pull',
  'device.ingest.heartbeats': 'Heartbeats',
  'device.ingest.undecodable': 'Could not be read',
  /*
   * Two kinds of counter in one grid. The event totals are `raw_events` counts and survive a
   * restart; the heartbeat and undecodable counters, and the last contact, do not.
   */
  'device.ingest.scope.allTime': 'Total in the raw scan log',
  'device.ingest.scope.sinceRestart': 'Since the server started',
  'device.ingest.path': 'Ingest path',
  'device.ingest.auth': 'Auth method',
  'device.ingest.lastContact': 'Last contact',
  'device.ingest.lastContact.sinceRestart': 'None since the server started',
  'device.ingest.rejected': 'Auth rejections',
  /*
   * The comparison is the point: this is worse than an unreachable terminal, because it looks like it is
   * working.
   */
  'device.ingest.undecodable.note':
    '{count} deliveries arrived but could not be read. The terminal is reaching us and we are discarding its payload — this is worse than a terminal we cannot reach, because it looks like it is working.',

  // ---------------------------------------------------------------------------
  // Pointing a terminal at this server
  // ---------------------------------------------------------------------------
  'device.push.title': 'Point the terminal at this server',
  'device.push.subtitle':
    'The server address as the terminal sees it, not as your computer sees it.',
  'device.push.host': 'Server IP (as the terminal sees it)',
  'device.push.error': 'Could not configure push',
  'device.push.done':
    '{name} is now sending to {target}. Wait about 30 seconds for the first heartbeat, then reload this tab.',
};

/** Batch 11b: terminal health and clocks, plus the connection and identity tabs of the editor. */
export const EN_LABELS_DEVICE_HEALTH: Partial<Record<LabelKey, string>> = {

  // ---------------------------------------------------------------------------
  // Terminal health
  // ---------------------------------------------------------------------------
  'device.health.title': 'Terminal health',
  'device.health.subtitle':
    'A terminal clock is the one fault that corrupts every record without producing an error.',
  'device.health.recheck':
    'Check now',
  'device.live.checking':
    'Checking…',
  'device.live.title':
    'Live reading',
  'device.live.hint':
    'Press “Check now” above to read the clock, warnings and user count straight from this terminal.',
  'device.live.reading':
    'Clock off by {drift} · clock mode {mode} · {enrolled} users on the terminal',
  'device.error.unreachable':
    'The terminal is not answering. Check its power and its network connection.',
  'device.health.error.load': 'Could not probe the terminals',
  'device.health.drifting':
    '{count} terminals have drifted past 30 seconds. The terminal keeps working and scans keep arriving — the timestamps are simply wrong, and nothing on the terminal reports it.',
  'device.health.ntp': 'NTP source',
  'device.health.ntp.hint':
    'A LAN gateway is more resilient than public NTP — the clocks stay in sync even when the internet is down.',
  /* One fleet-wide field cannot reach a protocol that has no NTP configuration, and says so. */
  'device.health.ntp.excluded':
    'Not applied to {names} — that terminal’s protocol has no NTP configuration, so its row carries no clock button.',
  'device.health.empty': 'No terminals to probe.',
  'device.health.column.terminal': 'Terminal',
  // This column is a reading; the list tab's is not. It used to fall back to the list's count.
  'device.health.column.capacity': 'Read from the unit',
  'device.health.column.warnings': 'Warnings',
  'device.health.noWarnings': 'No warnings',
  'device.health.warnings': 'Warnings: {count}',
  'device.health.row.fixClock': 'Fix the clock through NTP',
  'device.health.row.disableRemote': 'Turn off remote verification',
  'device.health.row.expand': 'health details',
  'device.health.detail.driftTarget': 'Clock drift',
  'device.health.detail.unmeasured': 'Not measured',
  'device.health.detail.lastSeen': 'Last seen',
  /*
   * An absent reading the protocol never had. The short token is the cell; the sentences are its
   * tooltip and accessible name, and each names the column it answers.
   */
  'device.health.notOnProtocol': 'Not on this protocol',
  'device.health.clock.undeclared':
    'Clock drift: this terminal’s protocol has no on-demand clock reading, so there is nothing to measure from this screen.',
  'device.health.clockMode.undeclared':
    'Clock mode: this terminal’s protocol does not report how its clock is set.',
  'device.health.clock.undeclared.note':
    'This terminal’s protocol has no on-demand clock reading — there is nothing to call, so the drift is measured when the terminal contacts the server rather than from this screen. An empty cell here is not a terminal that failed its probe.',

  // A user count the protocol has no endpoint for. Same three states as the clock cell.
  'device.health.counts.undeclared':
    'Read from the unit: this terminal’s protocol has no endpoint that lists its users, so no count can be read from it.',
  'device.health.counts.undeclared.note':
    'This terminal’s protocol has no endpoint that lists its users, so there is nothing to call and no count to read. The figures in the Enrolled / limit column on the List tab are this system’s own record against a model limit, not a reading from the unit — so a zero there means nobody is assigned to this terminal, not that the terminal is empty.',
  // A probe that read a count and no ceiling. No fall back to the stored column, which on a
  // never-probed row is the schema default, in a column headed as a reading.
  'device.health.capacity.unread.note':
    'This unit answered with its user count but not its limit, so only the count is shown here. The limit this system enforces is {capacity}, from the terminal’s record rather than from this probe — it is what refuses the next enrolment once it is reached.',
  /*
   * The reason the measured drift is stored on every row: a past record keeps its error, and storing the
   * drift beside it is what makes that record judgeable later.
   */
  'device.health.pastRecords':
    'Fixing the clock does not change timestamps already recorded. Past records keep their error, and the drift measured at the time is stored alongside every row so it can still be judged later.',
  // The terminal's own field names stay literal.
  'device.health.ntp.done':
    '{name}: timeMode={mode} drift={drift}s. The terminal may restart its services briefly after the time settings change, so a probe immediately after this can fail temporarily.',
  'device.health.ntp.error': 'Could not set NTP',
  'device.health.remoteOff': '{name}: remote verification turned off.',
  'device.health.remoteOff.queued': '{name}: queued — the connector will turn remote verification off shortly.',
  'device.health.remoteOff.error': 'Could not turn it off',

  // ---------------------------------------------------------------------------
  // Terminal editor shell
  // ---------------------------------------------------------------------------
  'device.editor.back.aria': 'Back to the device list',
  'device.editor.recheck': 'Probe',
  'device.editor.notFound': 'Terminal not found.',
  'device.editor.error.load': 'Could not load the terminal',
  'device.editor.error.check': 'Could not probe the terminal',
  'device.editor.unknownModel': 'Model not read yet',
  'device.editor.save': 'Save',
  'device.editor.enrolled': '{enrolled}/{capacity} enrolled',
  // Where the enrolled count cannot be read from the unit, so there is no ratio to state.
  'device.editor.capacityOnly': 'capacity {capacity}',
  // The Placement group's heading, which is the record-and-limit pair rather than a reading.
  'device.editor.assigned': '{enrolled}/{capacity} assigned',
  'device.editor.passwordStored': 'Password stored',
  'device.editor.tabs.aria': 'Terminal settings sections',
  'device.editor.tab.connection': 'Connection',
  'device.editor.tab.identity': 'Identity',
  'device.editor.tab.clock': 'Clock',
  'device.editor.tab.attendance': 'Attendance',
  'device.editor.tab.door': 'Door',
  'device.editor.tab.push': 'Push',
  'device.editor.tab.diagnostics': 'Diagnostics',
  'device.editor.live.readAt': 'Read from the terminal {time}',
  'device.editor.live.reading': 'Reading…',
  'device.editor.live.reload': 'Read again',
  'device.editor.live.unsupported': 'This terminal’s firmware does not report this setting.',

  // ---------------------------------------------------------------------------
  // Connection tab
  // ---------------------------------------------------------------------------
  'device.editor.connection.subtitle':
    'Stored in this database, not on the terminal. Can be edited even when the unit cannot be reached.',
  'device.editor.connection.hint':
    'Saving releases the cached connection and probes the terminal again. The scan history is untouched — it stays tied to this terminal.',
  'device.editor.group.address': 'Address',
  'device.editor.group.credentials': 'Credentials',
  'device.editor.group.placement': 'Placement',
  'device.editor.field.name': 'Name',
  'device.editor.field.name.placeholder': 'e.g. Main Door',
  'device.editor.field.host': 'Address',
  'device.editor.field.host.caption': 'IP / hostname',
  'device.editor.field.host.hint':
    'The terminal accepts either. This address also becomes the target for push notifications.',
  'device.editor.field.host.hint.callback':
    'This server never contacts this terminal — the terminal contacts the server. The address is kept for diagnosis, and updates itself to whichever address the terminal connects from.',
  'device.editor.field.port': 'Port',
  'device.editor.field.tls': 'Transport',
  // self-signed is the certificate's own term and stays.
  'device.editor.field.tls.hint':
    'Terminals ship with a self-signed certificate, so certificate verification is off by default and switched on per device.',
  'device.editor.field.tls.hint.callback':
    'The terminal decides how it contacts this server, so there is nothing to set here. Its traffic is plain HTTP on the LAN — put the terminal on its own VLAN.',
  'device.editor.field.tls.callback': 'Set on the terminal',
  'device.editor.field.https': 'Use HTTPS',
  'device.editor.field.verifyTls': 'Verify certificate',
  'device.editor.field.username': 'Username',
  'device.editor.field.password': 'Password',
  // The quoted word keeps the source's straight quotes.
  'device.editor.field.password.hint':
    'Leave it blank to keep the stored one. It is encrypted and never returned, so blank cannot mean "remove".',
  'device.editor.field.location': 'Location',
  'device.editor.field.location.caption': 'Organisation location',
  'device.editor.field.location.none': 'None',
  'device.editor.field.doorNo': 'Door no.',
  'device.editor.field.doorNo.hint':
    'Written into the door rights of every staff member assigned here.',
  'device.editor.field.active': 'Active',
  /*
   * The last clause is the reason to deactivate a removed unit: a permanent warning becomes a warning
   * people stop reading.
   */
  'device.editor.field.active.hint':
    'An inactive terminal is skipped by the scheduled probes and by roster pushes. Deactivate a unit that has been taken off the wall — otherwise it reports offline forever, and that warning becomes a warning people stop reading.',
  'device.editor.saved': '{name} saved and probed.',
  'device.editor.saved.warnings': '{name} saved and probed — {count} warnings.',
  'device.editor.saved.unreachable': '{name} saved but could not be reached: {error}',
  'device.editor.saved.noProbe': '{name} saved. Not probed because it is inactive.',

  // ---------------------------------------------------------------------------
  // Identity tab
  // ---------------------------------------------------------------------------
  'device.editor.identity.title': 'Terminal identity',
  'device.editor.identity.subtitle':
    'What this unit reports about itself, and what it is currently holding.',
  'device.editor.identity.group.unit': 'Unit',
  'device.editor.identity.group.credentials': 'Credentials on the terminal',
  'device.editor.identity.group.library': 'Face library',
  'device.editor.identity.model': 'Model',
  'device.editor.identity.model.caption': 'Model',
  'device.editor.identity.deviceName': 'Name on the terminal',
};

/**
 * Batch 11c: identity readings, clock and timezone, attendance mode, and the start of the door tab.
 *
 * ISAPI field and library names stay exactly as the terminal reports them: FDID, blackFD, infraredFD,
 * attendanceStatus, timeMode, the factory placeholder 192.0.0.64, and the Hikvision timezone notation
 * CST-8:00:00.
 */
export const EN_LABELS_DEVICE_CLOCK: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Identity readings
  // ---------------------------------------------------------------------------
  'device.editor.identity.firmware': 'Firmware',
  'device.editor.identity.firmware.caption': 'Version',
  'device.editor.identity.serial': 'Serial number',
  'device.editor.identity.serial.hint':
    'Compared against the one stored on the record. Every ID mapping on this record belongs to the serial we saw first.',
  'device.editor.identity.mac': 'MAC address',
  /*
   * Both readings are named because they distinguish the two causes: a replaced unit, or two records
   * pointing at one terminal.
   */
  'device.editor.identity.serialMismatch':
    'This address answers with serial {live}, but the record stores {stored}. The unit may have been replaced, or two records may be pointing at one terminal. Every ID mapping on this record belongs to the stored serial.',
  'device.editor.identity.users': 'People on the terminal',
  'device.editor.identity.users.caption': 'Total',
  'device.editor.identity.users.hint':
    'This breakdown answers who exists on the unit but cannot scan.',
  'device.editor.identity.withFace': 'Has a face',
  'device.editor.identity.withFingerprint': 'Has a fingerprint',
  'device.editor.identity.withCard': 'Has a card',
  'device.editor.identity.noCredentials':
    '{count} people exist on this terminal with no face, fingerprint or card. They cannot scan at all, and the terminal reports no error when they try.',
  'device.editor.identity.noCounts':
    'This protocol has no endpoint that lists the terminal’s users, so the credential breakdown cannot be read from the unit. The counts in the Staff List come from enrolments this system performed itself.',
  'device.editor.identity.libraries': 'Libraries',
  // The ISAPI field name stays; only the word after the colon is translated.
  'device.editor.identity.libraries.caption': 'FDID:type',
  'device.editor.identity.libraries.hint':
    'Enrolment writes to the blackFD library. infraredFD is not for enrolment.',
  'device.editor.identity.capacity': 'Reported capacity',
  'device.editor.identity.noLibrary':
    'The terminal reports no face library at all. Face enrolment will not succeed until this is resolved.',

  // ---------------------------------------------------------------------------
  // Clock and timezone
  // ---------------------------------------------------------------------------
  'device.editor.clock.title': 'Clock and timezone',
  'device.editor.clock.subtitle':
    'Measured rather than assumed. A wrong clock is the one fault that corrupts every record while the unit stays fully functional.',
  'device.editor.clock.silentNote':
    'Scans keep arriving, nothing errors, and the timestamps are simply wrong. Nothing in the Hikvision interface reports it.',
  'device.editor.clock.group.state': 'Current state',
  'device.editor.clock.group.ntp': 'NTP source',
  // `timeMode` is the terminal's own field and stays.
  'device.editor.clock.group.ntp.subtitle':
    'Writing the server alone is not enough — timeMode stays manual and the terminal carries on ignoring it. Both are written together.',
  'device.editor.clock.group.manual': 'Set the time by hand',
  'device.editor.clock.group.manual.subtitle':
    'Only for a site with no reachable NTP host.',
  'device.editor.clock.drift': 'Clock drift',
  'device.editor.clock.drift.caption': 'Drift',
  /*
   * The measurement point is stated because it is what stops network latency being read as clock error.
   */
  'device.editor.clock.drift.hint':
    'Positive means the terminal is ahead of the server. Measured at the midpoint of the request window so network latency is not counted as clock error.',
  'device.editor.clock.deviceTime': 'Terminal time',
  'device.editor.clock.serverTime': 'Server time',
  'device.editor.clock.slots': 'Terminal NTP slots',
  'device.editor.clock.slots.hint':
    'As the terminal stores them right now. An empty box beside a working configuration invites somebody to overwrite it.',
  'device.editor.clock.slots.none': 'The terminal reports no NTP slots at all.',
  // The factory placeholder address stays.
  'device.editor.clock.slots.placeholder':
    'One slot is still on the factory placeholder 192.0.0.64. It will not synchronise.',
  'device.editor.clock.ntpHost': 'NTP host',
  'device.editor.clock.ntpHost.caption': 'IP / hostname',
  'device.editor.clock.ntpHost.hint':
    'A LAN gateway is more resilient than public NTP — the clock stays in sync even when the internet is down.',
  'device.editor.clock.ntpPort': 'Port',
  'device.editor.clock.ntpInterval': 'Interval',
  'device.editor.clock.ntpInterval.hint': 'Minutes',
  'device.editor.clock.timeZone': 'Terminal timezone',
  'device.editor.clock.timeZone.caption': 'Hikvision notation',
  // The notation example and its meaning both stay literal.
  'device.editor.clock.timeZone.hint':
    'POSIX notation is inverted: CST-8:00:00 means UTC+8. The organisation timezone is shown beside it for reference.',
  'device.editor.clock.orgTimeZone': 'Organisation timezone',
  'device.editor.clock.apply': 'Hand the clock over to NTP',
  'device.editor.clock.applied':
    'timeMode={mode}, drift={drift}s. The terminal may restart its services briefly after the time changes, so a probe immediately after this can fail temporarily.',
  'device.editor.clock.hint':
    'Fixing the clock does not change timestamps already recorded. Past records keep their error, and the drift measured at the time is stored alongside every row.',
  'device.editor.clock.manual.note':
    'A clock set by hand starts drifting again immediately and nothing corrects it. Use this only when no NTP host can be reached, and go back to NTP as soon as one can.',
  'device.editor.clock.manual.action': 'Set to the server time',
  'device.editor.clock.manual.action.hint':
    'Writes this server’s time now, with the timezone above.',
  'device.editor.clock.manual.apply': 'Set the time now',
  'device.editor.clock.manual.applied':
    'The time was set by hand. Drift is now {drift}s.',
  'device.editor.clock.manual.queued': 'Queued. The connector will set the clock to the current time when it collects this.',

  // ---------------------------------------------------------------------------
  // Attendance mode
  // ---------------------------------------------------------------------------
  'device.editor.attendance.title': 'Attendance mode',
  'device.editor.attendance.subtitle':
    'How the terminal labels each scan as an in or an out.',
  'device.editor.attendance.group.mode': 'Mode',
  'device.editor.attendance.mode': 'Attendance mode',
  // `attendanceStatus` is the ISAPI field name and stays.
  'device.editor.attendance.mode.hint':
    'This decides whether the terminal sends attendanceStatus with each event.',
  'device.editor.attendance.mode.disable': 'Off',
  'device.editor.attendance.mode.disable.hint':
    'The terminal sends no status. Ins and outs are derived from the scan order by the engine — this is the state of a test unit.',
  'device.editor.attendance.mode.manual': 'Manual',
  // The button words on the terminal screen, uppercase as in the source.
  'device.editor.attendance.mode.manual.hint':
    'A person presses IN or OUT on the terminal screen.',
  'device.editor.attendance.mode.auto': 'Auto',
  'device.editor.attendance.mode.auto.hint':
    'The terminal decides for itself from its own schedule, which is separate from the shift schedule in this system.',
  'device.editor.attendance.mode.manualAndAuto': 'Manual + Auto',
  'device.editor.attendance.mode.manualAndAuto.hint':
    'The terminal decides, but a person can override it.',
  'device.editor.attendance.derived': 'Read, not written',
  /*
   * The argument against offering the control: a control that writes a setting nobody reads looks like it
   * works and does nothing.
   */
  'device.editor.attendance.derived.hint':
    'The terminal manages this as part of the mode definition itself, and nothing in this system reads it. A control that writes a setting nobody reads is a control that looks like it works and does nothing.',
  'device.editor.attendance.statusTime': 'Status display duration',
  'device.editor.attendance.reqStatus': 'Status selection required',
  'device.editor.attendance.apply': 'Save to the terminal',
  'device.editor.attendance.saved': 'The attendance mode was written to the terminal.',
  'device.editor.attendance.note':
    'Changing this changes how scans are labelled from now on. Past records do not change — the engine derives them again from the punches, so run a recompute if their labels need to change too.',
  'device.editor.attendance.hint':
    'Written straight to the terminal. One audit row is recorded with your name on it.',

  // ---------------------------------------------------------------------------
  // Door and verification
  // ---------------------------------------------------------------------------
  'device.editor.door.title': 'Door and verification',
  'device.editor.door.subtitle': 'How this door decides to open.',
  'device.editor.door.group.verify': 'Verification mode',
  'device.editor.door.group.verify.subtitle':
    'The pick list is read from the terminal rather than coded into this system — different firmware supports a different set.',
};

/** Batch 11d: door behaviour, verification modes, and the push slots. */
export const EN_LABELS_DEVICE_DOOR: Partial<Record<LabelKey, string>> = {
  // ---------------------------------------------------------------------------
  // Door behaviour
  // ---------------------------------------------------------------------------
  'device.editor.door.verifyMode': 'How entry is granted',
  'device.editor.door.verifyMode.hint':
    'The terminal matches locally. A mode that requires two factors refuses a scan that only offers one.',
  'device.editor.door.reader.unsupported':
    'This firmware does not expose the reader configuration, so the verification mode has to be set on the terminal itself.',
  /*
   * Not the same as the two "this firmware does not have it" lines: the terminal has these
   * settings and nothing read them, because this server holds no socket to the unit.
   */
  'device.editor.door.acs.unread':
    'These settings were not read from this server for this terminal, so their real values are not known. The card is shown empty rather than as switches that read as off, because a setting that was never read but is presented as current is worse than an empty field. Check at the terminal itself.',
  'device.editor.door.fingerprintLevel': 'Fingerprint level',
  'device.editor.door.fingerprintLevel.hint': 'The values this terminal accepts',
  'device.editor.door.unchanged': 'Keep as is',
  'device.editor.door.group.remote': 'Remote verification',
  'device.editor.door.remote.on': 'On',
  'device.editor.door.remote.off': 'Off',
  'device.editor.door.remoteCheck': 'Require server approval',
  // Timeout is the terminal's own field name and stays.
  'device.editor.door.remoteCheck.hint':
    'When this is on with an unreachable channel, every verification waits out the full timeout before the door opens.',
  'device.editor.door.remoteDetail': 'Channel details',
  'device.editor.door.channel': 'Channel',
  'device.editor.door.timeout': 'Timeout (seconds)',
  /*
   * The consequence is what makes this worth warning about: the timeout is felt as a queue at the door
   * every morning.
   */
  'device.editor.door.remoteWarning':
    'Remote verification is currently on. If its channel does not answer, that timeout is added to every scan — which is felt as a queue at the door every morning.',
  'device.editor.door.group.behaviour': 'Door behaviour',
  'device.editor.door.doorNo': 'Door {doorNo}',
  'device.editor.door.timing': 'Timing and sensor',
  'device.editor.door.timing.hint':
    'Written read-modify-write: the terminal manages this as one whole object, so sending a single field would clear the rest.',
  'device.editor.door.openDuration': 'Open duration',
  'device.editor.door.openDuration.hint': 'Seconds',
  'device.editor.door.magneticType': 'Magnetic sensor',
  'device.editor.door.magneticType.alwaysClose': 'Normally closed',
  'device.editor.door.magneticType.alwaysOpen': 'Normally open',
  'device.editor.door.param.unsupported':
    'This firmware does not expose the door parameters, so the open duration and the sensor have to be set on the terminal itself.',
  'device.editor.door.remoteOpen': 'Open the door remotely',
  'device.editor.door.remoteOpen.hint':
    'Releases the lock once, with nobody presenting a credential. One audit row is recorded with your name on it.',
  'device.editor.door.open': 'Open the door now',
  'device.editor.door.open.error': 'Could not open the door',
  'device.editor.door.opened': 'Door {doorNo} opened.',
  'device.editor.door.open.confirm.title': 'Open the door now?',
  'device.editor.door.open.confirm.description': 'Terminal {name} will release its lock.',
  /*
   * The last clause is why this system's audit row matters: the terminal records the door event but not
   * who asked for it from a browser.
   */
  'device.editor.door.open.confirm.body':
    'This opens a physical door with nobody presenting a credential. The terminal records the door event but not who requested it from a browser — this system’s audit row is the only record of that.',
  'device.editor.door.group.display': 'Display and sound',
  'device.editor.door.voicePrompt': 'Voice prompt',
  'device.editor.door.voicePrompt.hint': 'The terminal speaks on every verification.',
  'device.editor.door.apply': 'Save to the terminal',
  'device.editor.door.saved': '{count} settings written to the terminal.',
  'device.editor.door.partial': '{applied} settings written, but some failed: {failed}',
  'device.editor.door.hint':
    'The three groups are written separately to three endpoints, so one can succeed while another is refused. Every change is recorded in the audit log.',

  // ---------------------------------------------------------------------------
  // Verification modes
  // ---------------------------------------------------------------------------
  'device.editor.verify.face': 'Face only',
  'device.editor.verify.face.hint': 'The fastest, and enough for most internal doors.',
  'device.editor.verify.faceOrFp': 'Face or fingerprint',
  'device.editor.verify.faceOrCard': 'Face or card',
  'device.editor.verify.faceOrFpOrCard': 'Face, fingerprint or card',
  'device.editor.verify.faceAndFp': 'Face and fingerprint',
  'device.editor.verify.faceAndCard': 'Face and card',
  'device.editor.verify.faceAndPw': 'Face and PIN',
  'device.editor.verify.faceAndPw.hint':
    'Two factors. Adds a few seconds to every entry, so consider the queue at shift changeover.',
  'device.editor.verify.card': 'Card only',
  'device.editor.verify.fp': 'Fingerprint only',
  'device.editor.verify.pw': 'PIN only',
  /*
   * The point is what the record proves: a PIN can be shared, so attendance recorded with one only proves
   * the number was known.
   */
  'device.editor.verify.pw.hint':
    'No biometrics. A PIN can be shared, so attendance recorded with one only proves the number was known.',
  'device.editor.verify.cardOrPw': 'Card or PIN',

  // ---------------------------------------------------------------------------
  // Push slots
  // ---------------------------------------------------------------------------
  'device.editor.push.title': 'Push and ingest',
  'device.editor.push.subtitle':
    'Where the terminal sends events. This firmware has exactly two slots.',
  'device.editor.push.slot': 'Slot {slot}',
  // Matches `api.access.answering`.
  'device.editor.push.set': 'Answering',
  'device.editor.push.empty': 'Empty',
  'device.editor.push.empty.detail':
    'This slot is not configured. A second server would sit here.',
  'device.editor.push.target': 'Target',
  'device.editor.push.url': 'URL',
  'device.editor.push.format': 'Format',
  'device.editor.push.auth': 'Authentication',
  'device.editor.push.auth.hint':
    'The password is never returned from the terminal, so only the method and the username are shown.',
  'device.editor.push.auth.method': 'Method',
  'device.editor.push.auth.user': 'Username',
  'device.editor.push.heartbeat': 'Heartbeat',
  'device.editor.push.noAuth':
    'This slot sends with no authentication. Anybody who can reach the ingest endpoint can send fake punches. Reconfigure it to fix that.',
  'device.editor.push.release': 'Release slot',
  'device.editor.push.release.hint':
    'A terminal moved between servers carries on sending to the old one until its slot is released.',
  'device.editor.push.clear': 'Clear slot',
  'device.editor.push.cleared': 'Slot {slot} cleared.',
  'device.editor.push.group.configure': 'Configure slot',
  'device.editor.push.group.configure.subtitle':
    'Authentication is always set from the server’s ingest credentials — the firmware defaults to none.',
  'device.editor.push.destination': 'Destination',
  // localhost is a literal and stays.
  'device.editor.push.destination.hint':
    'This server’s address as the terminal can reach it, not localhost.',
  'device.editor.push.host': 'Host',
  'device.editor.push.port': 'Port',
  'device.editor.push.slotCaption': 'Slot',
};

/**
 * Batch 11e: diagnostics, liveness and on-screen display, and the remote restart.
 *
 * `AcsCfg` is the ISAPI object's own name and stays.
 */
export const EN_LABELS_DEVICE_DIAG: Partial<Record<LabelKey, string>> = {
  'device.editor.push.path': 'Ingest path',
  'device.editor.push.path.hint': 'Has to match this server’s ingest path.',
  'device.editor.push.configure': 'Write to the terminal',
  'device.editor.push.configured': 'The terminal is now sending to {target}.',
  'device.editor.push.hint':
    'Push makes events arrive faster but it is not the source of truth: the firmware keeps no queue and does not retry, so the periodic pull keeps running as a safety net.',
  'device.editor.push.agent.group': 'Point at the connector',
  'device.editor.push.agent.group.subtitle':
    'Connector "{agent}" fills in its own LAN address and Digest password, so there is nothing to type here. The terminal\'s own web page does not show that password at all.',
  'device.editor.push.agent.destination.hint':
    'As the connector reports it. It is worked out again at the moment of writing, so an old address is not written if it has moved.',
  'device.editor.push.agent.slot.aimed':
    'Slot {slot} already points at this connector, so its credentials are replaced rather than a second slot added.',
  'device.editor.push.agent.slot.free':
    'No slot points at this connector yet, so the first free one is chosen.',
  'device.editor.push.agent.slot.full':
    'Both slots are already used by other servers. The chosen slot will be overwritten, so make sure it is not one still needed.',
  'device.editor.push.agent.action': 'Write through the connector',
  'device.editor.push.agent.hint':
    "Queued, not immediate: the connector writes it on its next poll, and the terminal's pushes are accepted from then on.",
  'device.editor.push.agent.queued':
    'Queued for slot {slot}. Connector "{agent}" will write it on its next poll.',

  // ---------------------------------------------------------------------------
  // Diagnostics
  // ---------------------------------------------------------------------------
  'device.editor.diag.title': 'Diagnostics',
  /*
   * The purpose is the second sentence: this tab is what answers why a control on another tab is
   * disabled.
   */
  'device.editor.diag.subtitle':
    'What the terminal says about itself, unfiltered. This is what answers why a control on another tab is disabled.',
  'device.editor.diag.group.cursor': 'Cursor and delivery',
  'device.editor.diag.cursor': 'Cursor position',
  'device.editor.diag.cursor.hint':
    'Anchored to the serial number rather than a timestamp — the serial survives a clock correction, and correcting this clock is entirely expected.',
  'device.editor.diag.lastSerial': 'Last serial',
  'device.editor.diag.lastSync': 'Last pull',
  'device.editor.diag.lastPush': 'Last push',
  'device.editor.diag.recovered': 'Recovered by pull',
  'device.editor.diag.recoveredNote':
    'The pull found {count} events that push never sent. A climbing number means push notifications are being lost — the events still arrive, just late.',
  'device.editor.diag.group.acs': 'Full AcsCfg',
  'device.editor.diag.group.acs.subtitle':
    'The health probe reads this object and keeps one flag from it. The rest is shown here so a firmware change can be diagnosed without a site visit.',
  'device.editor.diag.group.capabilities': 'Capability documents',
  'device.editor.diag.group.capabilities.subtitle':
    'The pick lists on the other tabs are built from these documents. An empty entry explains why the related control is disabled.',
  'device.editor.diag.none': 'Not reported.',
  'device.editor.diag.unsupported': 'Not supported on this firmware.',
  'device.editor.diag.noCapabilities': 'The terminal answered no capability document at all.',

  // ---------------------------------------------------------------------------
  // Reader capabilities, thresholds and liveness
  // ---------------------------------------------------------------------------
  // Names the Diagnostics tab, so it matches `device.editor.tab.diagnostics`.
  'device.editor.door.verifyMode.unpublished':
    'The terminal does not publish the list of modes it accepts, so the list above is the documented one and has not been confirmed against this unit. A value it refuses will fail with a message from the terminal rather than being saved silently. See the Diagnostics tab for its capability documents.',
  'device.editor.door.modules': 'Active modules',
  'device.editor.door.modules.hint':
    'The credential modules the reader has enabled. Read-only — turning one off here would stop everybody who only enrolled with that module.',
  'device.editor.door.thresholds': 'Matching thresholds',
  'device.editor.door.thresholds.hint':
    'A higher threshold refuses more near matches: fewer false matches, more scans that have to be repeated.',
  'device.editor.door.faceThreshold': 'Face threshold',
  'device.editor.door.faceThreshold.hint': '0–100',
  'device.editor.door.group.liveness': 'Liveness detection',
  'device.editor.door.liveness': 'Liveness detection',
  /*
   * The last clause is what the setting is actually for: without it a matched face is only a
   * sufficiently similar image.
   */
  'device.editor.door.liveness.hint':
    'Screens out photographs, video and masks. Without it, a matched face is only an image that was similar enough.',
  'device.editor.door.liveness.offWarning':
    'Liveness detection is off on this terminal. A photograph of somebody held up to the reader can open the door and be recorded as their attendance.',
  'device.editor.door.livenessLevel': 'Detection level',
  'device.editor.door.livenessLevel.caption': 'Level',
  'device.editor.door.livenessLevel.hint':
    'A stricter level refuses more attempts but also refuses more genuine faces in poor light.',
  'device.editor.door.disabledOpenDuration': 'Extended duration',
  'device.editor.door.disabledOpenDuration.hint': 'Seconds, for those who need longer',
  'device.editor.door.alarmTimeout': 'Held-open alarm',
  'device.editor.door.alarmTimeout.hint': 'Seconds, 0 turns it off',
  'device.editor.door.sensors': 'Sensors',
  'device.editor.door.sensors.hint':
    'The resting state of the magnetic sensor and the exit button. The exit button is wired in hardware, so it is shown only.',
  'device.editor.door.exitButton': 'Exit button',
  'device.editor.door.onScreen': 'Shown on screen',
  /*
   * The use case is named: it is what makes resolving an ID mapping possible, because the terminal screen
   * names who it thinks just scanned.
   */
  'device.editor.door.onScreen.hint':
    'Showing the name is useful while resolving ID mappings: the terminal screen names the person it thinks just scanned.',
  'device.editor.door.showName': 'Name',
  'device.editor.door.showEmployeeNo': 'Staff no.',
  'device.editor.door.showPicture': 'Photo',
  'device.editor.door.masking': 'Masking',
  /*
   * The reason it is display-only: turning it off puts full names and staff numbers on a screen in a
   * public corridor, which should be a recorded decision rather than a switch on a settings tab.
   */
  'device.editor.door.masking.hint':
    'Shown only. Turning it off puts full names and staff numbers on a screen in a public corridor, so it should be a recorded decision rather than a switch on a settings tab.',
  'device.editor.door.masking.on': 'Masked',
  'device.editor.door.masking.off': 'Shown in full',
  'device.editor.door.masking.unknown': 'Not reported',
  'device.editor.verify.faceOrPw': 'Face or PIN',
  'device.editor.verify.faceOrFpOrCardOrPw': 'Any one: face, fingerprint, card or PIN',
  'device.editor.verify.faceOrFpOrCardOrPw.hint':
    'The loosest setting. This is a test unit’s configuration — anybody who knows the PIN can get in with no biometrics.',
  'device.editor.verify.cardAndPw': 'Card and PIN',
  // Names the screen and the permission page, matching `device.title` and the nav.
  'device.editor.readOnly':
    'This tab is read-only because your role does not hold the {action} permission on Terminals. Ask for it under Settings › Users › Roles.',

  'device.editor.scope.limited':
    'The {tabs} tabs are not shown: the {protocol} protocol has no concept of those settings, so there is nothing there to read or write. Nothing is broken — empty tabs would read as a terminal that is not answering.',
  'device.editor.scope.none':
    'No terminal setting can be read or written for the {protocol} protocol: no driver in this system drives it, or this unit’s credentials are not stored. The record below is still editable. For a terminal that has to be managed from here, add a new record on a supported protocol and deactivate this one — the protocol cannot be changed after a record is created, because the event keys on it are namespaced by it.',

  // ---------------------------------------------------------------------------
  // Remote restart
  // ---------------------------------------------------------------------------
  'device.editor.reboot.group': 'Restart the terminal',
  'device.editor.reboot.group.subtitle':
    'The only control on this screen that takes a door out of service.',
  'device.editor.reboot.disruptive': 'Disruptive',
  'device.editor.reboot.action': 'Restart remotely',
  'device.editor.reboot.action.hint':
    'Use this after changing a setting the terminal is ignoring, or when a unit answers but behaves oddly. One audit row is recorded with your name on it.',
  'device.editor.reboot': 'Restart terminal',
  // Names the probe button, so it matches `device.editor.recheck`.
  'device.editor.reboot.sent':
    '{name} is restarting. It will not answer for one to two minutes — press Probe after that to confirm it is back.',
  // The queued case, where the connector has not collected the command yet and the unit is still up.
  'device.editor.reboot.queued':
    '{name} is reached through a connector, so the restart command is queued and has not been sent. The terminal restarts once the connector collects it — usually within a minute. Press Probe after that to confirm it is back.',
  'device.editor.reboot.error': 'Could not send the restart command',
  'device.editor.reboot.confirm.title': 'Restart {name}?',
  'device.editor.reboot.confirm.description':
    'The terminal will stop answering entirely while it comes back up.',
  /*
   * The consequence is stated in full, including the timing advice, because that is the decision being
   * asked for.
   */
  'device.editor.reboot.confirm.consequence':
    'This door will not verify anybody for one to two minutes. Anyone standing in front of it during that time cannot get in and their scan will not be recorded. Do not do this at shift changeover.',
  'device.editor.reboot.confirm.safe':
    'Attendance already recorded is not lost. Events are held on the terminal against a rising serial number, and the periodic pull picks up whatever push missed while it was down.',
  'device.editor.reboot.confirm.submit': 'Yes, restart it now',
};

/**
 * Navigation and the terminal driver vocabulary.
 *
 * The domain headings and group rows came in when the rail grew to twenty-two entries under six
 * headings; they are read at a glance rather than word by word, so each is one or two words.
 *
 * Vendor and protocol names are left alone. `Hikvision`, `ZKTeco`, `Dahua`, `ISAPI`, `ADMS`, `CGI` —
 * these are read beside the terminal's own web interface and its documentation, and translating them
 * would leave somebody comparing two different names for one thing.
 */
export const EN_LABELS_NAV_DRIVERS: Partial<Record<LabelKey, string>> = {
  'nav.domain.operations': 'Daily',
  'nav.domain.humanResources': 'Staff & Pay',
  'nav.domain.system': 'Management',

  'nav.group.leave': 'Leave',
  'nav.group.claims': 'Claims',
  'nav.group.overtime': 'Overtime',
  'nav.group.expenses': 'Expenses',

  /*
   * All four read 'Settings', because each sits inside its own module's group.
   *
   * The Malay is the same word four times for the same reason: the group row above already says which
   * module it belongs to, and repeating it would give the rail four entries whose labels differ only
   * in a word nobody needs to read twice.
   */
  'nav.hr.leaveSettings': 'Settings',
  'nav.hr.claimSettings': 'Settings',
  'nav.hr.overtimeSettings': 'Settings',
  'nav.hr.expenseSettings': 'Settings',

  'event.kind.identified': 'Identified',
  'event.kind.unrecognised': 'Not recognised',
  'event.kind.other': 'Other events',

  'device.vendor.hikvision': 'Hikvision',
  'device.vendor.zkteco': 'ZKTeco',
  'device.vendor.dahua': 'Dahua',
  'device.protocol.isapi': 'ISAPI',
  'device.protocol.ta-push': 'TA Push (ADMS)',
  'device.protocol.dahua-cgi': 'CGI',

  /*
   * Which side opens the connection, in the badge's own voice.
   *
   * Upper case comes from `className`, not from the words — `.toUpperCase()` is not safe in every
   * language. The distinction carries a real consequence stated in the dialog hints below: one needs a
   * route to the terminal, the other needs nothing inbound at all.
   */
  'device.reach.inbound': 'Server connects',
  'device.reach.outbound': 'Terminal connects',

  'monitor.detail.eventKey': 'Event key',
  'rawlog.detail.eventKey': 'Event key',
  /** The credential, not a stored password. A terminal keypad takes a PIN. */
  'method.password': 'PIN',
  'method.unknown': 'Unknown',
};

/**
 * Leave policy: the per-type gates, the balance panel, and the settings screen around them.
 *
 * Several of these state a statutory position. `s.60E` and `s.60F` are sections of the Employment Act
 * and stay as written — a clerk checking the figure against the Act needs the same reference.
 *
 * The consequence clauses are kept whole. Each exists because somebody would otherwise switch a
 * setting without reading what it does, and the clause that would be cut in a shorter version is the
 * clause that was the point.
 */
export const EN_LABELS_LEAVE_POLICY: Partial<Record<LabelKey, string>> = {
  'staffForm.gender': 'Gender',
  'staffForm.gender.unset': 'Not recorded',
  'staffForm.gender.male': 'Male',
  'staffForm.gender.female': 'Female',
  'staffForm.gender.hint':
    'Needed only for leave restricted to one gender, such as Maternity Leave and Paternity Leave. An application of that kind is refused when this field is empty.',

  'leave.new.searchStaff.hint':
    'Choosing a staff member loads their balance, and which leave types that person is eligible for.',
  'leave.new.reason.hint': 'The basis for the application. Whoever approves it reads this first.',
  'leave.new.remarks': 'Remarks',
  'leave.new.remarks.hint': 'Practical detail — handover, a number to call. Optional.',
  'leave.new.remarks.placeholder': 'Additional notes…',

  'leave.new.balance': 'Balance',
  'leave.new.balance.waiting': 'Choose a staff member and a leave type.',
  'leave.new.balance.unlimited': 'No limit — the balance is not a control for this category.',
  'leave.new.balance.remaining': '{days} days left',
  'leave.new.balance.breakdown': 'of {entitled} · {taken} taken · {pending} pending',
  'leave.new.balance.carried': '{days} carried from last year',

  'leave.type.column.countedIn': 'Counted in',
  'leave.type.column.eligibility': 'Applicant eligibility',
  'leave.type.column.document': 'Document',

  'leave.type.countedIn.working': 'Working days',
  'leave.type.countedIn.calendar': 'Calendar days',
  'leave.type.eligibility.all': 'All employees',
  'leave.type.eligibility.male': 'Men only',
  'leave.type.eligibility.female': 'Women only',
  'leave.type.tiers.tooltip': 'Under 2 years / 2 to 5 years / over 5 years of service',
  'leave.type.carry.badge': 'balance carried',

  'leave.type.halfDay.badge': 'half days allowed',
  'leave.type.prorata.badge': 'prorated in joining year',
  'leave.type.deductPay.badge': 'deducted from pay',
  /*
   * Each names the column it answers, not 'yes' or 'no'.
   *
   * These are the accessible names on `BoolMark`, which renders a mark rather than a word. A cell
   * announcing 'no' on its own tells a screen reader user nothing about what is being denied.
   */
  'leave.type.paid.yes': 'Paid',
  'leave.type.paid.no': 'Unpaid',
  'leave.type.backdated.yes': 'Past dates allowed',
  'leave.type.backdated.no': 'Past dates refused',
  'leave.type.approval.yes': 'Needs approval',
  'leave.type.approval.auto': 'Approved on submit',
  'leave.type.document.yes': 'Supporting document required',
  'leave.type.document.no': 'No document required',

  'leave.type.dialog.description': 'Description',
  'leave.type.dialog.description.placeholder': 'e.g. Sick leave with a medical certificate',
  'leave.type.dialog.description.hint':
    'Shown to staff on the application form, and under the name in this list.',
  'leave.type.dialog.countedIn.hint': 'Calendar counts rest days and public holidays.',
  'leave.type.dialog.eligibility.hint': 'Refused when the staff gender is missing.',

  'leave.type.dialog.serviceTiers': 'Entitlement rises with length of service',
  'leave.type.dialog.serviceTiers.hint':
    'The Employment Act grades annual leave at 8/12/16 days (s.60E) and sick leave at 14/18/22 days (s.60F), stepping at two and five years of service.',
  'leave.type.dialog.tier1': 'Under 2 years',
  'leave.type.dialog.tier1.hint': 'Taken from Days per year above.',
  'leave.type.dialog.tier2': '2 to 5 years',
  'leave.type.dialog.tier3': 'Over 5 years',

  'leave.type.dialog.carryForward': 'Carry the balance into next year',
  'leave.type.dialog.carryForward.hint':
    'Derived from the previous year when the balance is read, not stored — so there is no year-end job that can be missed. It carries one year forward only.',
  'leave.type.dialog.carryMax': 'Cap on days carried',
  'leave.type.dialog.carryMax.placeholder': 'No cap',
  'leave.type.dialog.carryMax.hint': 'Leave empty to carry the whole balance.',

  'leave.type.dialog.document': 'Requires a supporting document',
  'leave.type.dialog.document.hint':
    'Checked at approval, not at application — so sick leave can be filed first and the certificate attached later. A rejection is still allowed without the document.',

  'leave.type.dialog.halfDay': 'Allow half-day leave',
  'leave.type.dialog.halfDay.hint':
    'A morning or an afternoon on one date, charged 0.5 days. The day keeps its shift, and attendance is measured on the half that is worked: a morning off is not counted late, an afternoon off is not counted as leaving early.',
  'leave.type.dialog.prorata': 'Prorate in the year of joining',
  'leave.type.dialog.prorata.hint':
    'The first year\'s entitlement follows the completed months of service to the end of the year (Employment Act s.60E): a fraction under half a day is dropped, half or more counts as a day. Turning it on lowers the balance of staff who joined this year; existing staff are unchanged.',
  'leave.type.dialog.deductPay': 'Deduct these leave days from pay',
  'leave.type.dialog.deductPay.hint':
    'Approved days on this leave are deducted on that period\'s payslip, half days included. A day is never deducted twice: a day on leave is not counted as absent. Off by default.',
  'leave.type.dialog.deductPay.formula':
    'Day rate = basic salary ÷ {divisor} (the day divisor in payroll settings) × leave days. For a RM3,000 basic salary: RM{day} a day, RM{half} for a half day.',
  'leave.type.dialog.deductPay.locked': 'Only a role that can change payroll settings can change this.',
  'leave.type.dialog.prorata.gaps':
    '{count} active staff have no start date, so their entitlement is not prorated (they get it in full) until it is filled in: {names}',
  'leave.new.prorata.noStartDate':
    'This leave type is prorated in the joining year, but this staff member has no start date on record. The full entitlement is used, not prorated. Fill in the start date on the staff record if they joined this year.',
  'hr.template.form.enabled.hint':
    'Switched off, the event still happens and is still recorded — no email is sent for it.',

  'leave.settings.title': 'Leave Settings',
  'leave.settings.subtitle':
    'Leave types, who approves an application, and who is told the outcome.',
  'claim.settings.title': 'Claim Settings',
  'claim.settings.subtitle': 'Claim types, who approves them, and who is told the outcome.',
  'overtime.settings.title': 'Overtime Settings',
  'overtime.settings.subtitle':
    'The rates that multiply hours worked, who approves an application, and who is told the outcome.',
  'expense.settings.title': 'Expense Settings',
  'expense.settings.subtitle':
    'Expense categories, who approves them, and who is told the outcome.',
};

/**
 * Multi-line claims: the line editor, the per-line receipt, and the category settings.
 *
 * 'Line' throughout for `baris`, not 'item' or 'row'. A claim line is a cost with its own date and its
 * own paper, and 'item' reads as a thing bought rather than as an entry on a claim.
 *
 * `EVERY` is capitalised in `items.receiptHint` as the Malay capitalises `SETIAP`, and `NOT` in
 * `requiresApproval.hint` as it capitalises `BELUM`. Both mark the word that changes the meaning of
 * the sentence, and both are the words somebody skims past.
 */
export const EN_LABELS_CLAIM_LINES: Partial<Record<LabelKey, string>> = {
  'claim.column.items': 'Lines',
  /*
   * A count, not a link. Receipts hang off lines now, so one cell cannot open 'the receipt' — and what
   * an approver needs from that column is whether any are still outstanding.
   */
  'claim.receipt.allPresent': '{count} receipts',
  'claim.receipt.someMissing': '{missing} of {count} without a receipt',
  'claim.receipt.removed': 'That line’s receipt was removed.',

  'claim.new.staff.hint': 'Type a name or staff number. The list is filtered on the server.',
  'claim.new.incurredOn.hint':
    'The date the claim is filed against. Each line carries the date its own cost was incurred.',
  'claim.new.detail.hint': 'What this claim is for as a whole. Each line describes itself.',
  'claim.new.remarks.hint': 'Practical detail — order number, project name. Optional.',

  'claim.new.items': 'Claim Lines',
  'claim.new.items.hint': 'One line per cost. Add as many as needed, up to 50.',
  'claim.new.items.receiptHint':
    'One line per cost, and this category requires a receipt on EVERY line before the claim can be approved.',
  'claim.new.items.add': 'Add Line',
  'claim.new.items.row': 'Line {index}',
  'claim.new.items.remove': 'Remove this line',
  'claim.new.items.lastRow': 'A claim needs at least one line',
  'claim.new.items.date': 'Date',
  'claim.new.items.description': 'Line description',
  'claim.new.items.description.placeholder': 'e.g. Kanowit–Sibu toll',
  'claim.new.items.category': 'Category',
  'claim.new.items.category.placeholder': 'Optional',

  /*
   * The wording says the upload has not happened yet, because it has not.
   *
   * A file input holds a handle to something on the user's disk, not a value in the form, so it cannot
   * travel with the claim — the file waits, the claim is filed, then each line's file is posted against
   * the row that came back. A control labelled 'attach' that does nothing until submit is a control
   * that lies about what it did.
   */
  'claim.new.items.receipt': 'Receipt',
  'claim.new.items.receipt.attach': 'Choose a receipt file',
  'claim.new.items.receipt.replace': 'Change file',
  'claim.new.items.receipt.clear': 'Remove the chosen file',
  'claim.new.items.receipt.none': 'No file chosen yet',
  'claim.new.items.receipt.pending': 'Will upload after submit',
  'claim.new.items.receipt.formats': 'PDF, PNG, JPEG or WEBP, 4 MB maximum.',
  'claim.new.items.receipt.tooBig': '{name} is over 4 MB. Choose a smaller file.',
  'claim.new.uploaded': '{count} receipts attached.',
  'claim.new.uploadFailed':
    '{count} receipts failed to upload. The claim is already recorded — attach them again from the list.',

  'claim.new.total': 'Total',
  'claim.new.total.overCap':
    'Over the {cap} category ceiling. That ceiling applies to the claim total, not to each line — the server will refuse it.',

  'claim.types.count': '{count} claim types',
  'claim.types.column.approval': 'Needs approval',
  'claim.types.receipt.yes': 'A receipt is required on every line',
  'claim.types.receipt.no': 'No receipt required',
  'claim.types.approval.yes': 'Needs approval',
  'claim.types.approval.auto': 'Recorded as approved on submit',
  'claim.types.form.description.hint':
    'Shown to staff on the claim form, and under the name in this list.',
  'claim.types.form.requiresReceipt.hint':
    'A claim with no receipt cannot be approved. Checked at approval, not on submit — so the form can be saved first and the receipt attached later.',
  'claim.types.form.requiresApproval': 'Requires approval',
  'claim.types.form.requiresApproval.hint':
    'Switched off, a claim is recorded as approved on submit. It is still NOT paid — payment is recorded separately either way.',
};

/**
 * Multi-vendor device fields, and the public holiday calendar.
 *
 * The holiday warnings name Malaysian states and festivals. `Sarawak`, `Deepavali`, `Nuzul Al-Quran` —
 * proper nouns, and the gazette question is about those specific days, so a generic phrasing would lose
 * the fact the warning exists to state.
 */
export const EN_LABELS_DEVICE_VENDOR_HOLIDAY: Partial<Record<LabelKey, string>> = {
  'device.warning.noSerial':
    'No serial number recorded yet. This terminal identifies itself by serial number alone, so a scan from it cannot be matched to this record and will be refused until it has contacted the server once.',
  'device.warning.faceAtTerminal':
    'This firmware does not accept face uploads. Faces have to be enrolled at the terminal itself — staff need to stand in front of the machine.',

  'device.dialog.vendor': 'Make',
  'device.dialog.protocol': 'Protocol',
  'device.dialog.reach.inbound':
    'The server connects to this terminal. For a remote site the server has to be able to reach its address — usually over a site-to-site VPN.',
  'device.dialog.reach.outbound':
    'This terminal connects to the server, not the other way round. No inbound access is needed, so a remote site needs no VPN — only an outbound connection to this server.',

  /*
   * The failure that looks like success.
   *
   * Deliveries arriving and parsing to nothing is what a renamed firmware field looks like from here:
   * the terminal is reachable, the log fills, and no attendance is recorded. Counted separately so the
   * screen can say so instead of showing a healthy device with an empty punch list.
   */
  'device.ingest.ignored': 'No events',
  'device.ingest.ignored.note':
    '{count} deliveries were read but held no event that could be filed. This usually means the firmware renamed a field: the terminal looks like it is working, and no scans arrive.',

  'device.editor.group.identification': 'Identification',
  'device.editor.field.serialIdentity': 'Serial number',
  'device.editor.field.serialIdentity.placeholder': 'e.g. BRM9201860523',
  'device.editor.field.serialIdentity.hint':
    'This protocol uses no username or password. The terminal identifies itself by serial number on every request, so that number is the only thing matching an incoming scan to this record.',
  /*
   * Corrected: the ingest path looks a terminal up by serial and writes nothing back, so this
   * never fills itself in. The old wording had operators waiting for it.
   */
  'device.editor.field.serialIdentity.missing':
    'There is no serial number, so every scan this terminal sends is refused as coming from an unregistered terminal. It will not fill itself in — take the serial from the terminal menu or the label on the unit and enter it here.',
  'device.editor.field.vendor': 'Make and protocol',
  'device.editor.field.vendor.hint':
    'Cannot be changed once the device exists. Every raw event and ID mapping on this record belongs to that protocol’s semantics, so changing it would reinterpret the history rather than change the connection. For a terminal of another make, add a new record and deactivate the old one.',

  'integration.holiday.never': 'Never synced',
  'integration.holiday.enabled': 'Enable public holidays',
  'integration.holiday.enabled.hint':
    'Switched off, public holidays no longer count as days off in leave calculations. Weekly rest days still apply.',
  'integration.holiday.autoSync': 'Auto-sync',
  'integration.holiday.autoSync.hint':
    'Refreshes the list on the interval below. Switching it off leaves the list as it is — which is not the same as switching public holidays off.',
  'integration.holiday.year': 'Scheduled sync year',
  'integration.holiday.year.hint':
    'The year auto-sync will pull. The Sync button below uses the year currently shown, not this one.',
  'integration.holiday.cache': 'Refresh every',
  'integration.holiday.cache.hint': 'Minutes. 1440 is a day. Zero means every time.',

  'integration.holiday.offices': 'States the organisation operates in',
  'integration.holiday.offices.count': '{count} of 16 selected',
  'integration.holiday.offices.note':
    'Tick every state this organisation has an office in. A sync pulls the lists for these states in one pass, and a day observed in more than one state is listed as nationwide.',
  /*
   * The reason the union of ticked states is used rather than the library's own national list.
   *
   * Measured, not assumed: that list carries Deepavali and Nuzul Al-Quran, which Sarawak does not
   * gazette. Writing them would take two working days a year out of the divisor payroll divides by,
   * and nothing on any screen would look wrong.
   */
  'integration.holiday.offices.warning':
    'Only days gazetted by the ticked states are written. This matters: the library’s "national" list includes Deepavali and Nuzul Al-Quran, which Sarawak does not gazette — writing them would stop two working days a year counting as working days in the divisor payroll uses.',

  'integration.holiday.sync': 'Sync',
  'integration.holiday.synced': '{count} holidays synced for {year}.',
  'integration.holiday.dirty':
    'Save the state list first. A sync stores holidays against the saved list, not against the ticks on screen.',
  'integration.holiday.error.list': 'Could not load the holiday list',
  'integration.holiday.error.sync': 'Holiday sync failed',

  'integration.holiday.list.title': 'Holidays in {year} — {count} days',
  'integration.holiday.list.hidden':
    '{count} more days belong to states with no office here, hidden.',
  'integration.holiday.list.empty': 'No holidays for this year. Press Sync to pull them.',
  'integration.holiday.list.year': 'Year shown',
  'integration.holiday.list.scope': 'List scope',
  'integration.holiday.list.scope.offices': 'Our offices',
  'integration.holiday.list.scope.all': 'All states',

  'integration.holiday.column.date': 'Date',
  'integration.holiday.column.day': 'Day',
  'integration.holiday.column.name': 'Holiday',
  'integration.holiday.column.type': 'Type',
  'integration.holiday.column.states': 'States',
  'integration.holiday.type.national': 'Nationwide',
  'integration.holiday.type.state': 'State',
  'integration.holiday.type.company': 'Organisation',
  'integration.holiday.allStates': 'All offices',
};

/**
 * Batch 11f: on-site connectors.
 *
 * `connector` throughout, not `agent`. The Malay source uses the English word already, and
 * "agent" in an English interface reads as a person — the machine is the thing being named, and
 * an operator comparing this screen with the installer output has to match the words.
 *
 * The three status chips are uppercase in the source and stay uppercase here, like
 * `device.status.*` beside them.
 */
export const EN_LABELS_AGENT: Partial<Record<LabelKey, string>> = {
  'agent.tab': 'Connector',
  'agent.count': '{count} connectors',
  'agent.subtitle':
    'The on-site machines that dial this server. Everything is started by the connector, so a site publishes one outbound firewall rule and no inbound one.',
  'agent.add': 'Add Connector',
  'agent.search': 'Search connector names…',
  'agent.empty':
    'No connectors yet. Add one for a site this server cannot reach directly.',
  'agent.error.load': 'Could not load connectors',
  'agent.error.create': 'Could not create the connector',
  'agent.error.reissue': 'Could not issue an enrolment token',

  'agent.note.protocols':
    'One connector serves both Hikvision ISAPI and ZKTeco TA Push, so a mixed site is one connector. Once it has enrolled, this tab names any terminal assigned to a build that cannot drive it.',

  'agent.detail.protocols': 'Protocols driven',
  'agent.detail.protocols.unreported': 'not reported — a build before 0.3.0 did not report them',
  'agent.detail.protocols.none': 'none',
  'agent.detail.protocols.unknown': '{protocol}',

  'agent.mismatch.note':
    '{count} terminal at this site use a protocol this connector’s build cannot drive: {terminals}. Those terminals will report nothing and will appear offline — that is not a faulty terminal. Update the connector, or move the terminals.',

  'agent.column.name': 'Site name',
  'agent.column.devices': 'Terminals',
  'agent.column.queued': 'Queued',
  'agent.row.backlog': '{count} scans not delivered yet',
  'agent.detail.backlog': 'Scans still on site',
  'agent.detail.backlog.unknown': 'Not reported yet',
  'agent.detail.backlog.none': 'None — everything has arrived',
  'agent.detail.backlog.held': '{count} scans, the oldest {minutes} minutes ago',
  'agent.column.version': 'Build',
  'agent.column.address': 'LAN address',
  'agent.column.seen': 'Seen',

  'agent.status.pending': 'NOT ENROLLED',
  'agent.status.active': 'ACTIVE',
  'agent.status.revoked': 'REVOKED',
  'agent.status.silent': 'NOT REPORTING',

  'agent.row.neverSeen': 'never',
  'agent.row.noAddress': 'not reported yet',
  'agent.row.reissue': 'Issue a new enrolment token',
  'agent.row.revoke': 'Withdraw the connector credential',
  'agent.row.revokeBlocked':
    'Cannot withdraw: {count} terminals are still assigned. Move them to another connector or to LAN mode first.',
  'agent.row.delete': 'Remove connector',
  'agent.row.deleteBlocked.devices':
    'Cannot remove: {count} terminals are still assigned. Move them to another connector or to LAN mode first.',
  'agent.row.deleteBlocked.active':
    'Withdraw the credential first. A connector that is still active means a machine on site is contacting this server.',

  'agent.pending.note':
    'A connector that has not enrolled means the installer was never run at that site. Terminals assigned to it will report nothing until it enrols — that is not a broken terminal.',

  'agent.dialog.new': 'New connector',
  'agent.dialog.new.description':
    'Creates a connector and issues its enrolment token. The token is shown once.',
  'agent.dialog.name': 'Site name',
  'agent.dialog.name.hint':
    'Where this machine is installed — a hospital, a clinic, or a block. This name appears in every log line for that site, so two names differing by one character is how a terminal ends up assigned to the wrong place.',
  'agent.dialog.submit': 'Create & issue token',
  'agent.created': 'Connector “{name}” created.',

  'agent.reveal.title': 'Connector installation command',
  'agent.reveal.label': 'Run this as root on the machine at the site',
  'agent.reveal.note':
    'This is the only time this token is shown. It is single-use and expires in {minutes} minutes — if you miss it, issue a new one from the list.',
  'agent.reveal.hint':
    'The installer exchanges this token for a working credential during enrolment. That credential is written to {path} on the site machine and is never shown here.',

  'agent.reissue.title': 'New enrolment token',
  'agent.reissue.note':
    'The connector already running at that site keeps reporting attendance until the new install enrols. Nothing is revoked now.',

  'agent.revoke.title': 'Withdraw the credential for “{name}”?',
  'agent.revoke.description':
    'That connector immediately loses the ability to deliver attendance. This server will not dial the terminals at that site itself, so the site stops recording until the connector is reinstalled.',
  'agent.revoke.submit': 'Yes, withdraw it',
  'agent.revoked': 'The credential for “{name}” was withdrawn.',

  'agent.delete.title': 'Remove the connector “{name}”?',
  'agent.delete.description':
    'This row holds no history — a connector is transport, and no attendance references it. What is lost is its name and when it was last seen. To install that site again, create a new connector.',
  'agent.delete.submit': 'Yes, remove it',
  'agent.deleted': 'Connector “{name}” was removed.',

  // Connector details, and the self-update.
  'agent.row.view': 'View connector details',
  'agent.detail.title': 'Connector details',
  'agent.detail.subtitle':
    'What this connector reports about itself, and whether it is running the current build.',

  'agent.detail.reported': 'Reported by the connector',
  'agent.detail.target': 'This installation would install',
  'agent.build.current': 'CURRENT',
  'agent.build.outdated': 'OUT OF DATE',
  'agent.build.unknown': 'NOT REPORTED',

  'agent.detail.lan': 'Terminals push to',
  'agent.detail.publicAddress': 'Last public address',
  'agent.detail.enrolled': 'Enrolled',
  'agent.detail.lastSeen': 'Seen',
  'agent.detail.devices': 'Terminals served',
  'agent.detail.queued': 'Commands queued',
  'agent.detail.never': 'never',

  'agent.update.action': 'Update connector',
  'agent.update.disabled.current':
    'Already on build {version}, which is what this installation would install.',
  'agent.update.disabled.unknown':
    'This connector has not reported its build, so there is nothing to compare. Run the installer at that site first.',
  'agent.update.disabled.pending': 'A request is already waiting to be collected.',
  'agent.update.note':
    'The connector collects this request on its next heartbeat, builds the new code, then exits so systemd starts it again. No inbound port is opened and no root access is needed. If the build fails it stays on the old code and reports the reason here.',
  'agent.update.requested': 'Update requested. The connector will collect it on its next heartbeat.',
  'agent.update.pending': 'An update request has been waiting since {time}.',
  'agent.update.failed': 'The last update failed {time}: {reason}',
  'agent.update.stage.preflight':
    'The connector service cannot write where the update needs to, so it stays on the old code. Allow it in the systemd unit (ReadWritePaths and HOME), then try again.',
  'agent.update.stage.fetch': 'The new code could not be fetched, so the connector stays on the old code.',
  'agent.update.stage.source':
    'The latest code in the repository is not the build the cloud asked for, so nothing was built. Usually the cloud has not been updated to the same commit yet.',
  'agent.update.stage.space':
    'Not enough disk space to install dependencies, so the connector stays on the old code. Free some space on that machine, then try again.',
  'agent.update.stage.install':
    'Installing dependencies failed. The connector is still running the old code but must NOT be restarted until this is fixed by hand.',
  'agent.update.stage.packages': 'Building the packages failed, so the connector stays on the old code.',
  'agent.update.stage.build': 'Building the connector failed, so it stays on the old code.',
  'agent.update.stage.entry':
    'The build finished but left no connector entry point, so the restart was cancelled and it stays on the old code.',
  'agent.error.update': 'Could not request the update',

  // The device editor, when the terminal is reached through a connector rather than dialled.
  'device.editor.viaAgent.read':
    'This terminal is served by the “{agent}” connector, so the values below come from the connector’s last sweep rather than a live read. The timestamp above says when they were taken.',
  'device.editor.viaAgent.write':
    'Changes are queued rather than applied immediately — the connector collects them on its next poll, so the screen says “queued” and not “done”.',
  'device.editor.viaAgent.stale':
    'The most recent sweep failed: {reason}. The values below are the last ones read successfully, so they may no longer match the terminal.',
  'device.editor.live.snapshotAt': 'Connector report {time}',

  // Who reaches this terminal, chosen per device rather than per installation.
  'device.editor.field.agent': 'Reached through',
  'device.editor.field.agent.direct': 'This server directly (LAN)',
  'device.editor.field.agent.hint':
    'Choose a connector for a terminal this server cannot reach directly. Live reads stop working after that — status and clock come from the connector’s reports — and writes are queued rather than immediate.',
};

/**
 * Batch 10: the request modules brought to the leave and claim design — overtime, expenses and
 * recruitment — plus the notices every module with a queue now shares.
 */
export const EN_LABELS_HR_SCREENS: Partial<Record<LabelKey, string>> = {
  // Shared idioms
  'app.description.hint': 'Shown under the name in this list.',
  'app.search.codeName': 'Search code or name…',

  // The heading of every request queue, counted across all dates
  'hr.queue.none': 'No applications awaiting a decision',
  'hr.queue.pending': '{count} awaiting a decision',

  // Why a bin on a row of master data is disabled
  'hr.row.locked': '{count} applications use it — deactivate it instead',
  'hr.row.locked.inactive': '{count} applications use it, so it stays as a record',

  // Notices after an act, shared by every module with a queue
  'hr.record.created': '{number} recorded.',
  'hr.request.withdrawn': '{number} withdrawn.',
  'hr.decision.rejected': '{number} rejected.',
  'hr.decision.approved': '{number} approved — {amount}.',
  // The slot carries its own leading space and full stop, exactly as in the source.
  'hr.decision.signed': '{number}: level {level} of {total} signed.{awaiting}',
  'hr.decision.signed.awaiting': 'Awaiting level {level} ({name}).',

  // Overtime
  'overtime.hours.value': '{hours} hours',
  'overtime.new.staff.hint':
    'Choosing someone loads the hours the engine measured on the work date, and their hourly rate.',
  'overtime.rates.count': '{count} overtime rates',
  'overtime.rates.row.edit': 'Update rate',
  'overtime.rates.row.remove': 'Remove rate',
  'overtime.rates.saved': 'Rate “{code}” saved.',
  'overtime.rates.removed': 'Rate “{code}” removed.',
  'overtime.rates.form.create': 'Add overtime rate',
  'overtime.rates.form.edit': 'Update overtime rate',
  'overtime.rates.form.dayType.option': '{dayType} (min {floor}×)',
  'overtime.rates.form.isDefault.hint':
    'Preselected when a reviewer approves an application on this day type. One per day type — ticking it here unticks the others.',
  'overtime.rates.form.inactiveDefault': 'An inactive rate cannot be the default rate.',

  // Expenses
  'expense.new.detail.hint': 'What the money was spent on — the reviewer reads it alongside the receipt.',
  'expense.new.overCap': 'Over the category cap of {cap}. The server will refuse it.',
  'expense.new.noReceipt': 'Without a receipt this expense can be recorded, but not approved.',
  'expense.new.receiptNext':
    'No receipt attached — it cannot be approved until one is uploaded from the list.',
  'expense.new.uploadFailed':
    'The receipt failed to upload. The expense is already recorded — attach it again from the list.',
  'expense.receipt.removed': 'Receipt for {number} removed.',
  'expense.categories.count': '{count} expense categories',
  'expense.categories.row.edit': 'Update category',
  'expense.categories.row.remove': 'Remove category',
  'expense.categories.saved': 'Category “{code}” saved.',
  'expense.categories.removed': 'Category “{code}” removed.',
  'expense.categories.form.create': 'Add expense category',
  'expense.categories.form.edit': 'Update expense category',

  // Claims
  'claim.types.saved': 'Claim type “{code}” saved.',

  // Recruitment — postings
  'recruit.posting.count': '{count} postings',
  'recruit.posting.search': 'Search code or position…',
  'recruit.posting.row.locked': '{count} applicants refer to this posting — close it instead',
  'recruit.posting.row.lockedClosed': '{count} applicants refer to this posting, so it stays as a record',
  'recruit.posting.notice.saved': 'Posting {code} saved.',
  'recruit.posting.notice.published': 'Posting {code} published.',
  'recruit.posting.notice.closed': 'Posting {code} closed.',
  'recruit.posting.notice.removed': 'Posting {code} removed.',
  'recruit.posting.form.create': 'New job posting',
  'recruit.posting.form.edit': 'Update job posting',
  'recruit.archive.count': '{count} closed postings',
  'recruit.archive.noAccess':
    'Your role cannot view postings or applicants. This archive shows both, so it needs View on Job Postings or Applicants.',

  // Recruitment — applicants
  'recruit.applicant.count': '{count} applicants',
  'recruit.applicant.search': 'Search applicant no., name, IC no., email or phone…',
  'recruit.applicant.filter.allPostings': 'All postings',
  'recruit.applicant.row.locked': 'Already hired as staff — the staff record refers to this application',
  'recruit.applicant.remove.title': 'Remove applicant {number}',
  'recruit.applicant.notice.removed': 'Applicant {number} removed.',
  'recruit.advance.done': '{number}: {status}.',
  'recruit.decide.done.rejected': '{number} unsuccessful.',
  'recruit.decide.done.offered': '{number} offered the position.',
};

/**
 * Batch 13: KPI & Appraisal and Payroll & Compensation brought onto the Leave/Claims design.
 *
 * Counts in the section headings, notices that name the record, the reason on a disabled bin, staff
 * pickers in place of ID fields, and the review queue's lock reasons and decision dialogs.
 */
export const EN_LABELS_KPI_PAY_SCREENS: Partial<Record<LabelKey, string>> = {
  // KPI — forms
  'kpi.template.count': '{count} appraisal forms',
  'kpi.template.row.locked': '{count} appraisals use it — deactivate it instead',
  'kpi.template.row.locked.inactive': '{count} appraisals use it, so it stays as a record',
  'kpi.template.saved': 'Form “{code}” saved.',
  'kpi.template.removed': 'Form “{code}” removed.',
  'kpi.template.form.create': 'New appraisal form',
  'kpi.template.form.edit': 'Update appraisal form',
  'kpi.template.form.item.lastRow': 'A form needs at least one competency',
  'kpi.template.form.retired':
    '“{name}” has been deactivated in the catalogue. Remove that line or choose another competency before saving.',
  // KPI — periods
  'kpi.period.count': '{count} appraisal periods',
  'kpi.period.delete.closed': 'A closed period is a historical record and cannot be removed',
  'kpi.period.notice.saved': 'Period {code} saved.',
  'kpi.period.notice.closed': 'Period {code} closed.',
  'kpi.period.notice.removed': 'Period {code} removed.',
  'kpi.period.form.create': 'New appraisal period',
  'kpi.period.form.create.description':
    'A period is created already open, so appraisals can be assigned straight away. It only moves forward: open → closed.',
  'kpi.period.close.title': 'Close period {code}',
  'kpi.period.close.final':
    'A closed period is not reopened: the grades in it have already been read, and may already have driven a bonus.',
  // KPI — assignments
  'kpi.assignment.count': '{count} appraisals',
  'kpi.assignment.search': 'Search name or staff no.…',
  'kpi.assignment.filter.allPeriods': 'All periods',
  'kpi.assignment.column.reviewer': 'Reviewer',
  'kpi.assignment.delete.finalised': 'A finalised appraisal is a grade on record and cannot be removed',
  'kpi.assignment.notice.removed': 'Appraisal of {name} removed.',
  'kpi.assignment.notice.created': 'Appraisal of {name} assigned to {reviewer}.',
  'kpi.assignment.form.create': 'Assign an appraisal',
  'kpi.assignment.form.staff.hint':
    'Type a name or staff number. A person can only be appraised once per period.',
  'kpi.assignment.form.nothingToAssign':
    'There is no open period or active form. Create a period under Appraisal Periods and a form under KPI Forms first.',
  'kpi.assignment.form.reviewer.none':
    'No account can fill in a review. Give a role Edit on Appraisal Reviews first.',
  'kpi.assignment.form.selfReview': 'Nobody can review themselves. Choose another reviewer.',
  'kpi.assignment.remove.title': 'Remove the appraisal of {name}',
  'kpi.assignment.remove.body':
    '{count} scores already entered are removed with this appraisal. They cannot be restored.',
  // KPI — reviews
  'kpi.review.action.fill': 'Fill in form',
  'kpi.review.action.view': 'View form',
  'kpi.review.notice.saved': 'Scores for {name} saved — {scored} of {total} answered.',
  'kpi.review.notice.submitted': 'Appraisal of {name} submitted: {total}% — grade {grade}.',
  'kpi.review.notice.finalised': 'Appraisal of {name} finalised — grade {grade}.',
  'kpi.review.notice.reopened': 'Appraisal of {name} sent back to its reviewer.',
  'kpi.review.finalise.title': 'Finalise the appraisal of {name}',
  'kpi.review.finalise.warning':
    'Once finalised, this grade is a record: it cannot be reopened or removed, and it appears in KPI Results.',
  'kpi.review.finalise.note': 'Decision note',
  'kpi.review.finalise.note.hint':
    'Optional. Stored with the grade, and sent to the person appraised when notifications are on.',
  'kpi.review.reopen.title': 'Reopen the appraisal of {name}',
  'kpi.review.reopen.note.hint': 'The reviewer reads this on the form. At least 3 characters.',
  'kpi.review.reopen.closed':
    'The period is closed — this appraisal can only be finalised, not reopened',
  'kpi.review.form.items.hint':
    'Score each competency 0–100. Save at any time; every one must be answered before submitting.',
  'kpi.review.form.weightOf': 'Weight {weight}%',
  'kpi.review.form.score.range': 'Between 0 and {max}.',
  'kpi.review.form.total': 'Weighted total',
  'kpi.review.form.gradeFrozen': 'Grade {grade}, frozen at submission.',
  'kpi.review.form.reopenedBecause': 'Reopened: {note}',
  'kpi.review.form.decisionNote': 'Decision note: {note}',
  'kpi.review.note.periodClosed': 'Period {code} is closed — scores can no longer be written.',
  'kpi.review.note.submitted':
    'This appraisal has been submitted and is waiting to be finalised. Scores can only change after it is reopened.',
  'kpi.review.note.noEdit': 'Your role can read appraisals but not fill them in.',
  // KPI — results
  'kpi.result.count': '{count} results',
  // KPI — settings
  'kpi.settings.subtitle':
    'The competency catalogue, grade bands, notifications and email templates for this module. There is no Approval Flow tab: an appraisal moves through scoring, not signatures, so no level is ever waiting.',
  'kpi.competency.count': '{count} competencies',
  'kpi.competency.search': 'Search competencies…',
  'kpi.competency.row.locked': '{count} forms ask about it — deactivate it instead',
  'kpi.competency.row.locked.inactive': '{count} forms ask about it, so it stays as a record',
  'kpi.competency.notice.saved': 'Competency “{name}” saved.',
  'kpi.competency.notice.removed': 'Competency “{name}” removed.',
  'kpi.competency.form.create': 'New competency',
  'kpi.competency.form.edit': 'Update competency',
  'kpi.competency.form.inUse':
    '{count} forms ask about this competency. Renaming it updates those forms; appraisals already created keep the wording that was put to them.',
  'kpi.competency.form.status.hint':
    'Inactive: gone from the picker for new forms, but kept on forms that already ask about it.',
  'kpi.grade.count': '{count} grades',
  'kpi.grade.row.remove': 'Remove from the set — finalised appraisals keep naming this grade',
  'kpi.grade.notice.saved': 'Grade set saved — {count} grades.',
  'kpi.grade.unsaved':
    'There are unsaved changes. The grade set is only saved when this button is pressed.',
  'kpi.grade.form.create': 'New grade',
  'kpi.grade.form.edit': 'Update grade',
  'kpi.grade.form.description':
    'Added to the set below first. The set is saved once with Save grade set, because bands are only valid together.',
  'kpi.grade.form.apply.add': 'Add to the set',
  'kpi.grade.form.apply.update': 'Update the set',
  // Payroll — bonuses and commissions
  'pay.bonus.count': '{count} bonuses',
  'pay.commission.count': '{count} commissions',
  'pay.award.search': 'Search name, staff no. or description…',
  'pay.award.form.staff.hint': 'Type a name or staff number. Only active staff are listed.',
  'pay.award.form.noOpenPeriod':
    'No payroll period is still a draft. The record can be saved without one, but approval needs it.',
  'pay.award.form.periodLocked':
    'Period {period} has been processed. Choose a period that is still a draft, or No period.',
  'pay.award.notice.saved': '“{name}” for {staff} saved.',
  'pay.award.notice.approved': '{reference} approved — paid by period {period}.',
  'pay.award.notice.cancelled': '{reference} cancelled.',
  'pay.award.notice.removed': '{reference} removed.',
  'pay.award.row.approve': 'Approve',
  'pay.award.row.cancel': 'Cancel',
  'pay.award.approve.noPeriod':
    'Choose a payroll period on this record first — the run reads records by period, so one without a period is never paid',
  'pay.award.approve.locked':
    'Period {period} has been processed — choose a draft period on this record first',
  'pay.award.cancel.locked':
    'Period {period} has been processed — make an adjustment in a following period',
  'pay.award.remove.locked.approved':
    'Approved — cancel it first; removing the row loses the record of what was approved',
  'pay.award.remove.locked.paid': 'Already paid — it stays as the payslip’s record',
  'pay.award.remove.confirm': 'Record {reference} is removed outright and cannot be restored.',
  'pay.bonus.generate.kpiOption':
    '{code} — {name} · {finalised} finalised, {generated} already have a bonus',
  'pay.bonus.generate.none':
    'There is no closed KPI period. Bonuses are generated from grades finalised in a cycle that has closed.',
  'pay.bonus.generate.noOpenPeriod':
    'No payroll period is still a draft to pay them. Create one under Run Payroll first.',
  // Payroll — loans and advances
  'pay.loan.count': '{count} loans',
  'pay.advance.count': '{count} advances',
  'pay.lending.search': 'Search name or staff no.…',
  'pay.lending.form.staff.hint':
    'Type a name or staff number. The instalments are deducted from this person’s pay.',
  'pay.lending.form.previewPending':
    'Fill in the amount and the months to see the monthly deduction.',
  'pay.lending.form.total': 'Total recovered: RM{total} over {months} months',
  'pay.lending.form.startsEarly': 'Deductions cannot start before the money is issued.',
  'pay.loan.form.preview': 'Monthly instalment: RM{amount}',
  'pay.loan.form.shortfall':
    '{months} instalments of RM{instalment} total RM{total}, less than the principal of RM{principal}. The balance would never clear.',
  'pay.lending.notice.created': 'Saved for {staff}: RM{amount} a month, awaiting approval.',
  'pay.lending.notice.approved': '{reference} approved — deductions start {date}.',
  'pay.lending.notice.cancelled': '{reference} cancelled.',
  'pay.lending.notice.removed': '{reference} removed.',
  'pay.lending.row.approve': 'Approve',
  'pay.lending.row.cancel': 'Cancel',
  'pay.lending.cancel.locked': '{count} instalments already deducted — refund it as an adjustment',
  'pay.lending.remove.locked.active': 'Active — cancel it first, then remove it',
  'pay.lending.remove.confirm': 'Record {reference} is removed outright and cannot be restored.',
  // Payroll — allowances
  'pay.allowance.count': '{count} staff allowances',
  'pay.allowance.search': 'Search name or staff no.…',
  'pay.allowance.notice.saved': '{type} for {staff} saved.',
  'pay.allowance.notice.removed': '{type} for {staff} removed.',
  'pay.form.endBeforeStart': 'Cannot be before the start date.',
  'pay.allowance.form.value.positive': 'Must be more than zero.',
  'pay.allowance.form.staff.hint':
    'Type a name or staff number. The allowance is paid by every run while it is active and in effect.',
  'pay.allowance.form.status.hint': 'Inactive: not paid by the next run, but kept as a record.',
  'pay.allowance.type.count': '{count} allowance types',
  'pay.allowance.type.row.locked': '{count} staff allowances use it — deactivate it instead',
  'pay.allowance.type.row.locked.inactive':
    '{count} staff allowances use it, so it stays as a record',
  'pay.allowance.type.notice.saved': 'Allowance type “{code}” saved.',
  'pay.allowance.type.notice.removed': 'Allowance type “{code}” removed.',
  'pay.allowance.type.form.taxable.hint':
    'Recorded only. PCB is not computed by this system, so this mark changes no deduction — tax is entered on the payslip.',
  // Payroll — periods and payslips
  'pay.period.count': '{count} payroll periods',
  'pay.period.notice.saved': 'Period {code} saved.',
  'pay.period.notice.processed': '{code}: {count} payslips built, net RM{net}.',
  'pay.period.notice.paid': 'Period {code} marked as paid.',
  'pay.period.notice.closed': 'Period {code} closed.',
  'pay.period.notice.removed': 'Period {code} removed.',
  'pay.payslip.count': '{count} payslips',
  'pay.payslip.search': 'Search name or staff no.…',
  'pay.payslip.notice.saved': 'Payslip {no} saved.',
  'pay.payslip.detail.epfEmployer': 'EPF',
  'pay.payslip.detail.socsoEmployer': 'SOCSO',
  'pay.payslip.detail.eisEmployer': 'EIS',
  // Payroll — settings
  'pay.settings.rates.subtitle':
    'Employee and employer rates for each contribution, and the day wages are paid. Used by the next payroll run.',
  'pay.settings.review.done': 'Confirmed',
  'pay.settings.review.pending': 'Not confirmed',
  'pay.settings.save.hint':
    'New rates are used by the next run, including a draft processed again. Payslips already approved keep the figures they were calculated with.',

  // ---------------------------------------------------------------------------
  // Agent 1 (p6-ot-elaun): overtime counting rules, automatic allowances, preview
  // ---------------------------------------------------------------------------
  'otAllow.tab.rules': 'Counting rules',
  'otAllow.rules.intro': 'These rules recount the overtime minutes already APPROVED when payslips are built. How staff claim and how approvers approve does not change. Everything is OFF until the master switch is turned on.',
  'otAllow.rules.order': 'Order of counting: dinner break, then the lateness offset, the daily minimum, rounding, the daily cap, the period cap, and finally the price (including the after-midnight rate). Check the effect under Payroll Periods › OT & allowance preview before processing payroll.',
  'otAllow.master.title': 'Use the overtime counting rules in the payroll run',
  'otAllow.master.hint': 'When off, payslips pay the amount stored at approval, exactly as before. Payslips in periods already approved, paid or closed never change.',
  'otAllow.readOnly': 'You can view only. Changing these rules needs the Configure permission for Overtime.',
  'otAllow.section.round': 'Rounding',
  'otAllow.round.block': 'Block (minutes)',
  'otAllow.round.block.hint': '0 = no rounding. For example 15 or 30. Rounding up never goes past the approved minutes.',
  'otAllow.round.mode': 'Direction',
  'otAllow.round.mode.down': 'Down',
  'otAllow.round.mode.nearest': 'Nearest',
  'otAllow.round.mode.up': 'Up',
  'otAllow.section.limits': 'Minimum and maximum',
  'otAllow.limit.minDaily': 'Daily minimum (minutes)',
  'otAllow.limit.minDaily.hint': 'A day\'s overtime below this counts as none. 0 = no minimum.',
  'otAllow.limit.maxDaily': 'Daily cap (minutes)',
  'otAllow.limit.maxPeriod': 'Cap per payroll period (minutes)',
  'otAllow.limit.max.hint': '0 = no cap. The existing 104-hours-a-month limit is still checked when a claim is made.',
  'otAllow.section.early': 'Early overtime before the shift',
  'otAllow.early.title': 'Count time checked in before the shift as overtime',
  'otAllow.early.hint': 'Early minutes can be claimed, and are paid only through an approved claim. Only time inside the first block\'s "before" window on the work pattern is detected.',
  'otAllow.early.min': 'Minimum early minutes',
  'otAllow.early.min.hint': 'Arriving early by less than this does not count. 0 = any minutes.',
  'otAllow.section.late': 'Lateness offset',
  'otAllow.late.title': 'Take late minutes off the same day\'s overtime',
  'otAllow.late.hint': 'Late minutes are taken from the earliest overtime minutes.',
  'otAllow.section.midnight': 'Rate after midnight',
  'otAllow.midnight.title': 'Pay minutes between 00:00 and 06:00 at a different multiplier',
  'otAllow.midnight.multiplier': 'Multiplier (×)',
  'otAllow.midnight.hint': 'Used only when higher than the multiplier the approver chose. It never pays below the approved rate, and the existing overtime rates do not change.',
  'otAllow.section.dinner': 'Dinner break',
  'otAllow.dinner.title': 'Deduct a break when overtime covers a time window',
  'otAllow.dinner.from': 'From',
  'otAllow.dinner.to': 'To',
  'otAllow.dinner.minutes': 'Minutes deducted',
  'otAllow.dinner.hint': 'Deducted only when overtime covers the whole window. For "take 30 minutes off when working past 19:30", set 19:00 to 19:30.',
  'otAllow.notice.saved': 'Overtime rules saved.',
  'otAllow.tab.auto': 'Automatic allowances',
  'otAllow.auto.master.title': 'Include automatic allowances in the payroll run',
  'otAllow.auto.master.hint': 'When off, none of the rules below pays anything. Check Payroll Periods › OT & allowance preview before turning it on.',
  'otAllow.auto.on': 'ON',
  'otAllow.auto.off': 'OFF',
  'otAllow.auto.turnOn': 'Turn on',
  'otAllow.auto.turnOff': 'Turn off',
  'otAllow.auto.note': 'Amounts are entered by you; the system assumes no rate. Check with KWSP and PERKESO whether each allowance is subject to contributions.',
  'otAllow.auto.rules': 'Allowance rules',
  'otAllow.auto.add': 'Add rule',
  'otAllow.auto.edit': 'Edit rule',
  'otAllow.auto.remove': 'Remove rule',
  'otAllow.auto.empty': 'No rules. No automatic allowance is paid.',
  'otAllow.column.code': 'Code',
  'otAllow.column.name': 'Name',
  'otAllow.column.kind': 'Type',
  'otAllow.column.condition': 'Condition',
  'otAllow.column.days': 'Day types',
  'otAllow.column.amount': 'Amount',
  'otAllow.kind.shift': 'Shift allowance',
  'otAllow.kind.meal': 'Meal allowance',
  'otAllow.kind.fullAttendance': 'Full attendance',
  'otAllow.kind.shift.hint': 'Each day worked on the chosen shift (a record that is on time, late or left early).',
  'otAllow.kind.meal.hint': 'Each day whose counted overtime reaches the minimum minutes.',
  'otAllow.kind.fullAttendance.hint': 'Once per period with no lateness, absence or unpaid leave.',
  'otAllow.cond.shift': 'Shift {shift}',
  'otAllow.cond.meal': 'Overtime ≥ {minutes} minutes',
  'otAllow.cond.fullAttendance': 'No lateness, absence or unpaid leave',
  'otAllow.unit.perDay': '{amount} a day',
  'otAllow.unit.perPeriod': '{amount} per period',
  'otAllow.dayType.weekday': 'Normal day',
  'otAllow.dayType.restDay': 'Rest day',
  'otAllow.dayType.holiday': 'Public holiday',
  'otAllow.field.code': 'Code',
  'otAllow.field.name': 'Name on the payslip',
  'otAllow.field.kind': 'Allowance type',
  'otAllow.field.amount': 'Amount (RM)',
  'otAllow.field.shift': 'Shift',
  'otAllow.field.minOt': 'Minimum overtime a day (minutes)',
  'otAllow.field.days': 'Applies on',
  'otAllow.field.days.hint': 'Rest days follow the staff roster; public holidays follow the holiday calendar.',
  'otAllow.field.epf': 'Subject to EPF, SOCSO and EIS',
  'otAllow.field.epf.hint': 'When ticked, this allowance counts towards contribution wages like a standing allowance marked the same way.',
  'otAllow.field.active': 'Active',
  'otAllow.field.note': 'Note',
  'otAllow.shiftMissing': 'Shift missing or inactive: pays nothing',
  'otAllow.usedOnPayslips': 'On {count} payslip lines',
  'otAllow.epf.yes': 'Contributory',
  'otAllow.epf.no': 'No contributions',
  'otAllow.notice.ruleSaved': 'Allowance rule saved.',
  'otAllow.notice.switched': 'Automatic allowance switch updated.',
  'otAllow.tab.preview': 'OT & allowance preview',
  'otAllow.preview.period': 'Payroll period',
  'otAllow.preview.noPeriods': 'No payroll periods yet. Create one on the Payroll Periods tab.',
  'otAllow.preview.intro': 'Approved overtime and automatic allowances for each person, with the reason for each line, before payslips are built. Worked out with every active rule, even while the master switch is off.',
  'otAllow.preview.ot.on': 'Overtime rules ON: the "By the rules" column goes onto the payslips when this period is processed.',
  'otAllow.preview.ot.off': 'Overtime rules OFF: payslips pay the "Approved" column. The "By the rules" column is a preview only.',
  'otAllow.preview.allow.on': 'Automatic allowances ON: the allowances below go onto the payslips when this period is processed.',
  'otAllow.preview.allow.off': 'Automatic allowances OFF: the allowances below are a preview only and are not paid.',
  'otAllow.preview.locked': 'This period is {status}. Its payslips will not be rebuilt; this preview changes nothing.',
  'otAllow.preview.notFinished': 'This period has not ended. Attendance, and the figures here, can still change.',
  'otAllow.preview.empty': 'No approved overtime or automatic allowance in this period.',
  'otAllow.preview.stat.staff': 'Staff',
  'otAllow.preview.stat.approved': 'Approved OT',
  'otAllow.preview.stat.counted': 'OT by the rules',
  'otAllow.preview.stat.allowances': 'Automatic allowances',
  'otAllow.preview.stat.difference': 'Difference',
  'otAllow.column.staff': 'Staff',
  'otAllow.column.approved': 'Approved',
  'otAllow.column.counted': 'By the rules',
  'otAllow.column.allowances': 'Allowances',
  'otAllow.column.difference': 'Difference',
  'otAllow.column.date': 'Date',
  'otAllow.column.reasons': 'Reason',
  'otAllow.preview.days': 'Overtime by day',
  'otAllow.preview.noChange': 'No change',
  'otAllow.preview.allowanceLine': '{name}: {count} × {unit} = {amount}',
  'otAllow.preview.misses': 'Not eligible',
  'otAllow.step.early': 'Includes {minutes} early minutes before the shift',
  'otAllow.step.beyondRecord': '{minutes} approved minutes beyond the current record, placed after the shift',
  'otAllow.step.noTimes': 'No times in the attendance record: dinner break and night rate not applied',
  'otAllow.step.dinner': 'Dinner break {from}–{to}: {minutes} minutes',
  'otAllow.step.late': 'Late {late} minutes: {minutes} minutes',
  'otAllow.step.belowMinimum': 'Below the {min}-minute minimum: {minutes} minutes',
  'otAllow.step.round': 'Rounding to {block}-minute blocks: {minutes} minutes',
  'otAllow.step.roundUpCapped': 'Rounding up stopped at the {approved} approved minutes',
  'otAllow.step.dailyCap': 'Daily cap of {cap} minutes: {minutes} minutes',
  'otAllow.step.periodCap': 'Period cap of {cap} minutes: {minutes} minutes',
  'otAllow.step.midnight': '{minutes} minutes after midnight at {rate}× (approved at {base}×)',
  'otAllow.step.midnightNotHigher': 'Night rate {rate}× is not above the approved {base}×: not applied',
  'otAllow.step.rateUnknown': 'The claim\'s rate changed after approval: night rate not applied, stored amount scaled',
  'otAllow.miss.absent': '{name}: absent {count} days',
  'otAllow.miss.late': '{name}: late on {count} days',
  'otAllow.miss.unpaidLeave': '{name}: unpaid leave {count} days',
  'otAllow.miss.noWorkedDays': '{name}: no days worked',
  // AGENT 2 — Shifts and leave
  'nav.shiftLeave.tab.shifts': 'Patterns & shifts',
  'nav.shiftLeave.tab.rules': 'Flexi & auto-shift',
  'nav.shiftLeave.tab.calendar': 'Calendar',
  'nav.shiftLeave.tab.delegation': 'Delegates',
  'nav.shiftLeave.tab.bulk': 'Bulk update',
  'perm.note.shiftLeave.bulk': 'Department, location, work pattern and manager only, with a preview and an audit entry per person. Changing the work pattern also needs Roster: edit. Salary and leave balances cannot be changed here.',
  'shiftLeave.common.all': 'All',
  'shiftLeave.common.date': 'Date',
  'shiftLeave.common.staff': 'Staff',
  'shiftLeave.common.department': 'Department',
  'shiftLeave.common.location': 'Location',
  'shiftLeave.common.from': 'From',
  'shiftLeave.common.to': 'To',
  'shiftLeave.common.note': 'Note',
  'shiftLeave.rules.title': 'Flexible hours & automatic shifts',
  'shiftLeave.rules.subtitle': 'Flexible-hours rules per work pattern, and groups of staff whose shift is chosen from their clock-in time. Both stay off until switched on.',
  'shiftLeave.switch.title': 'Switches',
  'shiftLeave.switch.flexi': 'Flexible working hours',
  'shiftLeave.switch.flexi.hint': 'Lateness, early leaving and overtime are measured by each pattern\'s flexible rule, for days from the date beside it.',
  'shiftLeave.switch.auto': 'Automatic shift detection',
  'shiftLeave.switch.auto.hint': 'For group members on days with no roster entry, the shift is chosen from the first scan.',
  'shiftLeave.switch.from': 'Starting',
  'shiftLeave.switch.fromHint': 'Not earlier than today. Blank = today.',
  'shiftLeave.switch.on': 'On from {date}',
  'shiftLeave.switch.off': 'Off',
  'shiftLeave.switch.save': 'Save',
  'shiftLeave.switch.saved': 'Switches saved.',
  'shiftLeave.flexi.title': 'Flexible hours per pattern',
  'shiftLeave.flexi.subtitle': 'Only single-block patterns that do not cross midnight.',
  'shiftLeave.flexi.how': 'Arriving inside the flexible start window is not late. Expected end = arrival + required minutes + break, but never before the core hours end. Overtime never starts earlier than under the fixed pattern. Days in an approved, paid or closed payroll period, and half-day leave days, stay on the fixed pattern.',
  'shiftLeave.flexi.empty': 'No work patterns.',
  'shiftLeave.flexi.column.pattern': 'Pattern',
  'shiftLeave.flexi.column.window': 'Flexible start',
  'shiftLeave.flexi.column.core': 'Core hours',
  'shiftLeave.flexi.column.required': 'Required',
  'shiftLeave.flexi.column.state': 'State',
  'shiftLeave.flexi.notEligible': 'Not eligible (two blocks / overnight)',
  'shiftLeave.flexi.none': 'No rule',
  'shiftLeave.flexi.active': 'Active',
  'shiftLeave.flexi.inactive': 'Saved, inactive',
  'shiftLeave.flexi.edit': 'Set flexible hours',
  'shiftLeave.flexi.remove': 'Remove rule',
  'shiftLeave.flexi.removed': 'Flexible-hours rule removed.',
  'shiftLeave.flexi.saved': 'Flexible-hours rule for {name} saved.',
  'shiftLeave.flexi.dialog.title': 'Flexible hours: {name}',
  'shiftLeave.flexi.field.enabled': 'Use this rule',
  'shiftLeave.flexi.field.enabled.hint': 'Takes effect only while the flexible-hours switch is on.',
  'shiftLeave.flexi.field.from': 'Earliest start',
  'shiftLeave.flexi.field.to': 'Latest start',
  'shiftLeave.flexi.field.coreStart': 'Core hours start',
  'shiftLeave.flexi.field.coreEnd': 'Core hours end',
  'shiftLeave.flexi.field.required': 'Required minutes per day',
  'shiftLeave.flexi.field.required.hint': '60 to 960, excluding the break ({minutes} minutes in this pattern).',
  'shiftLeave.flexi.try': 'Try',
  'shiftLeave.flexi.try.in': 'In',
  'shiftLeave.flexi.try.out': 'Out',
  'shiftLeave.flexi.try.result': 'Late {late} min · early {early} min · overtime {ot} min · worked {worked} min · expected end {end}',
  'shiftLeave.group.title': 'Shift detection groups',
  'shiftLeave.group.subtitle': 'Staff in a group get the shift whose start is nearest their first scan, within the tolerance.',
  'shiftLeave.group.add': 'New group',
  'shiftLeave.group.edit': 'Edit group',
  'shiftLeave.group.remove': 'Remove group',
  'shiftLeave.group.members': 'Members',
  'shiftLeave.group.membersOf': 'Members: {name}',
  'shiftLeave.group.empty': 'No groups.',
  'shiftLeave.group.noShifts': 'Create shifts first on the Patterns & shifts tab.',
  'shiftLeave.group.column.name': 'Name',
  'shiftLeave.group.column.shifts': 'Candidate shifts',
  'shiftLeave.group.column.tolerance': 'Tolerance',
  'shiftLeave.group.column.members': 'Members',
  'shiftLeave.group.inactive': 'Inactive',
  'shiftLeave.group.field.tolerance': 'Tolerance (minutes)',
  'shiftLeave.group.field.tolerance.hint': '15 to 240. A first scan further than this from every shift: the person\'s default pattern is used.',
  'shiftLeave.group.field.active': 'Active',
  'shiftLeave.group.saved': 'Group {name} saved.',
  'shiftLeave.group.removed': 'Group {name} removed.',
  'shiftLeave.group.membersSaved': 'Members of {name} updated.',
  'shiftLeave.group.pick.hint': 'Active staff. A person is in one group only; picking them here moves them.',
  'shiftLeave.group.pick.add': 'Add',
  'shiftLeave.group.pick.remove': 'Remove',
  'shiftLeave.group.noMembers': 'No members.',
  'shiftLeave.detect.title': 'Detected shifts',
  'shiftLeave.detect.subtitle': 'What was chosen and why. A correction is written to the roster and audited.',
  'shiftLeave.detect.reason': 'Reason',
  'shiftLeave.detect.reason.nearest': 'Nearest',
  'shiftLeave.detect.reason.outOfTolerance': 'Outside tolerance',
  'shiftLeave.detect.empty': 'No detections in this period.',
  'shiftLeave.detect.firstPunch': 'First scan',
  'shiftLeave.detect.shift': 'Shift',
  'shiftLeave.detect.candidates': 'Candidates (minutes off)',
  'shiftLeave.detect.correct': 'Correct shift',
  'shiftLeave.detect.correct.hint': 'The day gets a roster entry with this shift and is recomputed. Days in a locked payroll period cannot be changed.',
  'shiftLeave.detect.corrected': 'corrected by {by}',
  'shiftLeave.detect.corrected.notice': 'Shift corrected and the day recomputed.',
  'shiftLeave.calendar.title': 'Leave calendar',
  'shiftLeave.calendar.subtitle': 'Who is on leave each day. Approved leave from the roster; pending leave is outlined.',
  'shiftLeave.calendar.month': 'Month',
  'shiftLeave.calendar.showPending': 'Show pending',
  'shiftLeave.calendar.pending': 'Pending',
  'shiftLeave.calendar.leave': 'Leave',
  'shiftLeave.calendar.empty': 'No leave this month.',
  'shiftLeave.calendar.perDay': 'Per day',
  'shiftLeave.calendar.settings': 'Calendar and warning settings',
  'shiftLeave.calendar.settings.threshold': 'Warning threshold',
  'shiftLeave.calendar.settings.threshold.hint': 'Warn when deciding if colleagues away on one day reach this number. 0 = off.',
  'shiftLeave.calendar.settings.pending': 'Count pending requests',
  'shiftLeave.calendar.settings.staff': 'Staff can see their department calendar',
  'shiftLeave.calendar.settings.staff.hint': 'In My › Requests: own department, approved leave, only “Leave” with no type or reason.',
  'shiftLeave.calendar.settings.saved': 'Calendar settings saved.',
  'shiftLeave.colleagues.title': '{count} colleagues in {department} are away on these days (at most {peak} a day)',
  'shiftLeave.colleagues.warn': 'Note: {count} colleagues in {department} are away on these days, up to {peak} a day',
  'shiftLeave.colleagues.none': 'Nobody else in {department} is away on these days.',
  'shiftLeave.colleagues.more': 'and {count} more',
  'shiftLeave.colleagues.info': 'Information only; the decision is not blocked.',
  'shiftLeave.delegation.title': 'Delegate approvers',
  'shiftLeave.delegation.subtitle': 'Name someone to decide the leave requests waiting for you, for a period.',
  'shiftLeave.delegation.list': 'Delegations',
  'shiftLeave.delegation.add': 'Name a delegate',
  'shiftLeave.delegation.how': 'A delegate only takes your turns on the leave approval chain, and must already be able to approve leave. Nobody decides their own request, and nobody signs one request twice. Every decision records on whose behalf it was taken. Without an approval chain a delegation has no effect.',
  'shiftLeave.delegation.empty': 'No delegations.',
  'shiftLeave.delegation.column.who': 'Approver → delegate',
  'shiftLeave.delegation.column.period': 'Period',
  'shiftLeave.delegation.column.reason': 'Reason',
  'shiftLeave.delegation.column.status': 'Status',
  'shiftLeave.delegation.createdBy': 'created by {name}',
  'shiftLeave.delegation.decisions': '{count} decisions made',
  'shiftLeave.delegation.status.inForce': 'In force',
  'shiftLeave.delegation.status.active': 'Upcoming',
  'shiftLeave.delegation.status.revoked': 'Revoked',
  'shiftLeave.delegation.status.expired': 'Ended',
  'shiftLeave.delegation.revoke': 'Revoke',
  'shiftLeave.delegation.revoked': 'Delegation revoked.',
  'shiftLeave.delegation.saved': 'Delegate named.',
  'shiftLeave.delegation.field.delegator': 'On behalf of (blank = yourself)',
  'shiftLeave.delegation.field.delegator.hint': 'Leave settings administrators can name a delegate for another approver.',
  'shiftLeave.delegation.field.delegate': 'Delegate',
  'shiftLeave.delegation.field.delegate.hint': 'Only active accounts that can approve leave.',
  'shiftLeave.bulk.title': 'Bulk update',
  'shiftLeave.bulk.subtitle': 'Change department, location, work pattern or manager for many staff at once, with a preview and confirmation. Every person is audited.',
  'shiftLeave.bulk.step.select': '1. Select staff',
  'shiftLeave.bulk.step.change': '2. What to change',
  'shiftLeave.bulk.step.preview': '3. Preview',
  'shiftLeave.bulk.search': 'Name or staff no.',
  'shiftLeave.bulk.find': 'Find',
  'shiftLeave.bulk.found': '{shown} shown of {total}; {selected} selected.',
  'shiftLeave.bulk.limit': 'At most {limit} at once; narrow the filters.',
  'shiftLeave.bulk.selectAll': 'Select all',
  'shiftLeave.bulk.field.pattern': 'Work pattern',
  'shiftLeave.bulk.field.manager': 'Manager',
  'shiftLeave.bulk.change': 'Change {field}',
  'shiftLeave.bulk.none': '— None —',
  'shiftLeave.bulk.choose': 'Choose…',
  'shiftLeave.bulk.patternNeedsRoster': 'Needs permission to edit the roster.',
  'shiftLeave.bulk.manager.hint': 'Leave empty to remove the manager.',
  'shiftLeave.bulk.warning': 'Salary and leave balances cannot be changed here. Attendance already computed is not recomputed automatically after a work-pattern change.',
  'shiftLeave.bulk.preview': 'Preview',
  'shiftLeave.bulk.preview.summary': '{changed} staff will change; {unchanged} already match.',
  'shiftLeave.bulk.preview.change': 'Before → after',
  'shiftLeave.bulk.preview.nothing': 'Nothing to change.',
  'shiftLeave.bulk.confirm': 'Confirm changes',
  'shiftLeave.bulk.reason': 'Reason (recorded in the audit log)',
  'shiftLeave.bulk.sure': 'I have checked the preview for {count} staff',
  'shiftLeave.bulk.done': '{count} staff updated.',
  'my.shiftLeave.calendar.title': 'Department leave calendar',
  'my.shiftLeave.calendar.subtitle': '{department}: approved leave only.',
  'my.shiftLeave.calendar.empty': 'No approved leave this month.',
  // -------------------------------------------------------------------------
  // AGENT 3 — Statutory payroll: Tax & Statutory, Payment Files, My Tax
  // -------------------------------------------------------------------------
  'nav.statutory.tax': 'Tax & Statutory',
  'nav.statutory.files': 'Payment Files',
  'perm.note.statutory.tax':
    "Staff TP1/TP3, PCB suggestions and the yearly remuneration summary. Writing PCB onto a payslip also needs Edit on Periods & Payslips.",
  'perm.note.statutory.files': 'Bank file templates and the log of files generated.',
  'perm.note.statutory.generate':
    "Generates the bank file and the PERKESO file. This puts staff bank account numbers in the file, so give it to payroll officers only.",
  'statutory.action.generate': 'Generate files',
  'statutory.action.remove': 'Remove',
  'statutory.yes': 'Yes',
  'statutory.no': 'No',
  'statutory.notRecorded': 'Not recorded',

  'statutory.title': 'Tax & Statutory',
  'statutory.subtitle': 'Staff TP1/TP3, PCB suggestions, yearly remuneration summary and statutory settings.',
  'statutory.tab.tax': 'TP1/TP3',
  'statutory.tab.pcb': 'PCB Suggestions',
  'statutory.tab.yearly': 'Yearly Summary',
  'statutory.tab.settings': 'Settings',

  'statutory.field.year': 'Year',
  'statutory.field.period': 'Pay period',
  'statutory.field.taxNo': 'Income tax no.',
  'statutory.field.marital': 'Marital status',
  'statutory.field.spouseWorking': 'Spouse working',
  'statutory.field.children': 'Number of children',
  'statutory.field.residency': 'Residency status',
  'statutory.field.childrenUnder18': 'Children under 18',
  'statutory.field.childrenStudying': 'Children studying (18 and over)',
  'statutory.field.childrenDisabled': 'Disabled children',
  'statutory.field.disabledSelf': 'Employee is disabled',
  'statutory.field.spouseDisabled': 'Spouse is disabled',
  'statutory.field.prevEmployerName': 'Previous employer',
  'statutory.field.prevEmployerTaxNo': "Previous employer's E no.",
  'statutory.field.prevFrom': 'From',
  'statutory.field.prevTo': 'To',
  'statutory.field.prevGross': 'Previous gross remuneration (RM)',
  'statutory.field.prevEpf': 'Previous EPF (RM)',
  'statutory.field.prevPcb': 'Previous PCB (RM)',
  'statutory.field.prevZakat': 'Previous zakat (RM)',
  'statutory.field.prevOther': 'Previous other deductions (RM)',
  'statutory.field.note': 'Note',
  'statutory.residency.resident': 'Resident',
  'statutory.residency.nonResident': 'Non-resident',

  'statutory.tax.note':
    "Enter the details from the LHDN TP1 and TP3 forms the staff member handed in. The system does not check relief limits; check against that year's form.",
  'statutory.tax.pickHint': 'Pick a staff member to see their TP1/TP3 for the selected year.',
  'statutory.tax.staffFacts': 'From the staff record',
  'statutory.tax.staffFactsHint': 'Change these in the staff record, not here.',
  'statutory.tax.tp3Title': 'TP3 and tax details {year}',
  'statutory.tax.tp3Hint': 'Remuneration from previous employers in the same year, and family details for PCB.',
  'statutory.tax.save': 'Save TP3',
  'statutory.tax.saved': 'TP3 details saved.',
  'statutory.tax.fault.year': 'Invalid year.',
  'statutory.tax.fault.children': 'Number of children must be a whole number from 0 to 30.',
  'statutory.tax.fault.amount': 'Amount must be 0 or more, in sen.',
  'statutory.tax.fault.prevOutsideYear': 'Dates must be in the same year.',
  'statutory.tax.fault.prevOrder': 'End date cannot be before the start date.',
  'statutory.tax.fault.prevEmployer': 'Name the previous employer when there are TP3 amounts.',

  'statutory.relief.title': 'TP1: deductions and rebates {year}',
  'statutory.relief.hint': 'One line for each claim on the TP1 form, by the month it was handed in.',
  'statutory.relief.add': 'Add TP1 line',
  'statutory.relief.edit': 'Edit TP1 line',
  'statutory.relief.empty': 'No TP1 lines for this year.',
  'statutory.relief.categoryHint': 'Write the category as it appears on the LHDN TP1 form.',
  'statutory.relief.saved': 'TP1 line saved.',
  'statutory.relief.removed': 'TP1 line removed.',
  'statutory.relief.kind.relief': 'Deduction',
  'statutory.relief.kind.rebate': 'Rebate',
  'statutory.relief.kind.zakat': 'Zakat / fitrah',
  'statutory.relief.fault.month': 'Month must be from 1 to 12.',
  'statutory.relief.fault.kind': 'Invalid type.',
  'statutory.relief.fault.category': 'Category is required (at most 120 characters).',
  'statutory.relief.fault.amount': 'Amount must be more than 0, in sen.',
  'statutory.column.month': 'Month',
  'statutory.column.kind': 'Type',
  'statutory.column.category': 'Category',
  'statutory.column.amount': 'Amount (RM)',
  'statutory.column.staff': 'Staff',
  'statutory.column.gross': 'Gross (RM)',
  'statutory.column.currentPcb': 'PCB on payslip',
  'statutory.column.suggestion': 'Suggestion',
  'statutory.column.payslips': 'Payslips',
  'statutory.column.epf': 'EPF',
  'statutory.column.socso': 'SOCSO/EIS',
  'statutory.column.pcb': 'PCB',

  'statutory.pcb.disclaimer':
    "Suggested figures follow LHDN's published PCB calculation specification and must be checked with LHDN's own PCB calculator. This system is not approved by LHDN. PCB can still be entered by hand on the payslip.",
  'statutory.pcb.off': 'PCB calculation is switched off in Settings. Enter PCB by hand on the payslip as usual.',
  'statutory.pcb.specPending':
    "PCB calculation for {year} is not available yet: LHDN's Computerised PCB Calculation Method Specification has not been obtained. Enter PCB by hand on the payslip.",
  'statutory.pcb.locked': 'This period is approved, paid or closed. Its payslips are not changed.',
  'statutory.pcb.compute': 'Calculate suggestions',
  'statutory.pcb.computed': 'PCB suggestions calculated. Check every figure before accepting.',
  'statutory.pcb.engine': 'Calculation: {title}',
  'statutory.pcb.empty': 'No payslips in this period.',
  'statutory.pcb.noDeclaration': 'no TP1/TP3',
  'statutory.pcb.stale': 'Figures have changed; recalculate',
  'statutory.pcb.accept': 'Accept suggestion',
  'statutory.pcb.accepted': 'PCB written to the payslip.',
  'statutory.pcb.override': 'Enter a different figure',
  'statutory.pcb.overrideHint': "System suggestion: RM {amount}. The figure you enter will be written to the payslip.",
  'statutory.pcb.overridden': 'Your PCB figure was written to the payslip.',
  'statutory.pcb.fault.amount': 'Amount must be in sen.',
  'statutory.pcb.status.suggested': 'Suggested',
  'statutory.pcb.status.accepted': 'Accepted',
  'statutory.pcb.status.overridden': 'Replaced',
  'statutory.error.pcbDisabled': 'PCB calculation is switched off in Settings. PCB can still be entered by hand on the payslip.',
  'statutory.error.stale': 'The payslip figures or TP1/TP3 have changed since the suggestion was calculated. Recalculate first.',
  'statutory.error.locked': 'This period is locked. Nothing was written.',
  'statutory.error.notApproved': 'Files are generated only from approved periods.',
  'statutory.error.employerCode': 'The PERKESO employer code is not set in Tax & Statutory Settings.',
  'statutory.error.cancelled': 'This payslip has been cancelled.',

  'statutory.yearly.notEa':
    'Not the official Form EA. This summary adds up the payslips paid in that year, for copying into the LHDN Form EA.',
  'statutory.yearly.unpaid': '{count} period(s) in this year are approved but not yet paid, so they are not counted yet.',
  'statutory.yearly.empty': 'No payslips paid in this year.',

  'statutory.settings.readOnly': 'Only holders of Edit on Payroll Settings can change these settings.',
  'statutory.settings.pcbEnabled': 'Switch on PCB suggestions',
  'statutory.settings.pcbEnabledHint':
    'Off by default. Even when on, no figure is written to a payslip until an officer accepts or replaces it, and locked periods are not changed.',
  'statutory.settings.employerTaxNo': 'LHDN employer no. (E no.)',
  'statutory.settings.employerTaxNoHint': 'Printed on the yearly remuneration summary.',
  'statutory.settings.employerEpfNo': 'EPF employer no.',
  'statutory.settings.perkesoEmployerCode': 'PERKESO employer code',
  'statutory.settings.perkesoEmployerCodeHint': 'Up to 12 letters and digits, as in ASSIST. Needed for the PERKESO file.',
  'statutory.settings.perkesoSsmNo': 'MyCoID / SSM no.',
  'statutory.settings.saved': 'Settings saved.',
  'statutory.settings.fault.pcbEnabled': 'Invalid value.',
  'statutory.settings.fault.employerTaxNo': 'E no.: letters, digits and spaces only (up to 20).',
  'statutory.settings.fault.employerEpfNo': 'EPF no.: letters and digits only (up to 20).',
  'statutory.settings.fault.perkesoEmployerCode': 'PERKESO employer code: letters and digits only (up to 12).',
  'statutory.settings.fault.perkesoSsmNo': 'MyCoID/SSM no.: letters, digits and hyphens only (up to 20).',
  'statutory.sources.title': 'Official documents',
  'statutory.sources.hint': 'Formats and figures are taken only from official documents that have been read. Those not yet obtained must be downloaded by the system owner.',
  'statutory.sources.obtained': 'Obtained and used',
  'statutory.sources.needed': 'Needed (not yet obtained)',

  'statutory.files.title': 'Payment Files',
  'statutory.files.subtitle': 'Bank file and PERKESO contribution file from approved payslips.',
  'statutory.files.tab.generate': 'Generate Files',
  'statutory.files.tab.templates': 'Bank Templates',
  'statutory.files.tab.logs': 'Log',
  'statutory.files.noGenerate': 'You can view this screen but cannot generate files.',
  'statutory.files.periodHint': 'Only periods that are approved, paid or closed.',
  'statutory.files.noPeriods': 'No approved periods',
  'statutory.files.bankTitle': 'Bank file',
  'statutory.files.bankHint':
    "Net pay of every approved payslip, in the bank template's layout. Account numbers are opened only for this file and every file is recorded in the log.",
  'statutory.files.noTemplates': "No active bank template yet. Set one up from your bank's file format document in the Bank Templates tab.",
  'statutory.files.template': 'Bank template',
  'statutory.files.skipMissing': 'Generate without staff who have no account number',
  'statutory.files.skipMissingHint': 'They are left out and must be paid another way. Their list is recorded in the log.',
  'statutory.files.bankGenerate': 'Generate bank file',
  'statutory.files.perkesoTitle': 'PERKESO contribution file (SOCSO + EIS + LINDUNG 24 Jam)',
  'statutory.files.perkesoHint':
    'Text file for ASSIST following PERKESO\'s "Combine SOCSO + EIS Contribution Text File Format" v2.1. Figures are taken straight from the payslips.',
  'statutory.files.perkesoGenerate': 'Generate PERKESO file',
  'statutory.files.pending':
    'The EPF e-Caruman file, the LHDN CP39 file and the official Form EA are not built yet because their official format documents have not been obtained. See the list under Tax & Statutory › Settings.',
  'statutory.files.generated': 'File generated and recorded in the log.',

  'statutory.template.count': '{count} template(s)',
  'statutory.template.hint': "No bank format is supplied. Each template is set up from that bank's own file format document.",
  'statutory.template.add': 'New template',
  'statutory.template.edit': 'Edit template',
  'statutory.template.empty': 'No templates yet.',
  'statutory.template.warning':
    "Set this layout up exactly as your bank's file specification document says. Check the preview and test with the bank before using it for real payments.",
  'statutory.template.name': 'Template name',
  'statutory.template.bankName': 'Bank',
  'statutory.template.source': 'Source document',
  'statutory.template.sourceHint': "Title and version of the bank's file format document.",
  'statutory.template.layout': 'Layout',
  'statutory.template.layout.delimited': 'Delimited',
  'statutory.template.layout.fixed': 'Fixed width',
  'statutory.template.delimiter': 'Delimiter',
  'statutory.template.tab': 'Tab',
  'statutory.template.quoting': 'Quoting',
  'statutory.template.quoting.none': 'None',
  'statutory.template.quoting.asNeeded': 'When needed',
  'statutory.template.quoting.all': 'All',
  'statutory.template.lineEnding': 'Line ending',
  'statutory.template.fileName': 'File name',
  'statutory.template.header': 'Header lines',
  'statutory.template.columns': 'Columns of each record',
  'statutory.template.footer': 'Footer lines',
  'statutory.template.addLine': 'Add line',
  'statutory.template.removeLine': 'Remove line',
  'statutory.template.line': 'Line {number}',
  'statutory.template.addColumn': 'Add column',
  'statutory.template.moveUp': 'Up',
  'statutory.template.moveDown': 'Down',
  'statutory.template.col.source': 'Source',
  'statutory.template.col.value': 'Text',
  'statutory.template.col.format': 'Format',
  'statutory.template.col.width': 'Width',
  'statutory.template.col.align': 'Align',
  'statutory.template.col.pad': 'Fill',
  'statutory.template.col.truncate': 'Cut',
  'statutory.template.auto': 'Auto',
  'statutory.template.align.left': 'Left',
  'statutory.template.align.right': 'Right',
  'statutory.template.pad.none': 'None',
  'statutory.template.pad.space': 'Space',
  'statutory.template.pad.zero': 'Zero',
  'statutory.template.active': 'Active',
  'statutory.template.inactive': 'Inactive',
  'statutory.template.preview': 'Preview',
  'statutory.template.saved': 'Template saved.',
  'statutory.template.removed': 'Template removed.',
  'statutory.template.fault.layout': 'Invalid layout.',
  'statutory.template.fault.delimiter': 'Choose a delimiter for a delimited layout.',
  'statutory.template.fault.quoting': 'Invalid quoting choice.',
  'statutory.template.fault.lineEnding': 'Invalid line ending.',
  'statutory.template.fault.noColumns': 'A record needs at least one column.',
  'statutory.template.fault.tooManyLines': 'At most 5 header lines and 5 footer lines.',
  'statutory.template.fault.tooManyColumns': 'At most 60 columns per line.',
  'statutory.template.fault.emptyLine': 'Every line needs at least one column.',
  'statutory.template.fault.source': 'Column source is not valid here.',
  'statutory.template.fault.literal': 'Fixed text must be ASCII characters, up to 200.',
  'statutory.template.fault.format': 'Format does not suit the column source.',
  'statutory.template.fault.widthRequired': 'A fixed-width layout needs a width for every column.',
  'statutory.template.fault.width': 'Width must be from 1 to 500.',
  'statutory.template.fault.align': 'Invalid alignment.',
  'statutory.template.fault.pad': 'Invalid fill, or fill without a width.',
  'statutory.template.fault.truncate': 'Account numbers, IC numbers, employee numbers and payslip numbers cannot be cut.',
  'statutory.source.literal': 'Fixed text',
  'statutory.source.sequence': 'Sequence number',
  'statutory.source.staff.employeeNo': 'Employee no.',
  'statutory.source.staff.fullName': 'Staff name',
  'statutory.source.staff.icNo': 'IC no.',
  'statutory.source.staff.bankName': "Staff's bank name",
  'statutory.source.staff.bankAccount': 'Bank account no.',
  'statutory.source.payslip.payslipNo': 'Payslip no.',
  'statutory.source.payslip.netPay': 'Net pay',
  'statutory.source.period.code': 'Period code',
  'statutory.source.period.paymentDate': 'Payment date',
  'statutory.source.summary.count': 'Number of records',
  'statutory.source.summary.total': 'Total net pay',
  'statutory.source.file.date': 'Date file generated',
  'statutory.format.asIs': 'As recorded',
  'statutory.format.upper': 'UPPER CASE',
  'statutory.format.digits': 'Digits only',
  'statutory.format.decimal': '1234.56',
  'statutory.format.cents': 'Cents (123456)',

  'statutory.log.empty': 'No files generated yet.',
  'statutory.log.when': 'Time',
  'statutory.log.kind': 'Type',
  'statutory.log.file': 'File',
  'statutory.log.rows': 'Records',
  'statutory.log.by': 'By',
  'statutory.log.kind.bank': 'Bank file',
  'statutory.log.kind.perkeso': 'PERKESO file',
  'statutory.log.kind.yearly': 'Yearly summary',

  'my.statutory.link': 'My tax (TP1/TP3)',
  'my.statutory.title': 'My tax {year}',
  'my.statutory.subtitle': 'TP1 and TP3 details recorded by HR.',
  'my.statutory.note': 'To change anything here, hand the LHDN TP1 or TP3 form to HR.',
  'my.statutory.tp3': 'TP3: previous employer',
  'my.statutory.tp1': 'TP1: deductions and rebates',
  'my.statutory.none': 'No TP3 recorded for this year.',
  'my.statutory.noReliefs': 'No TP1 recorded for this year.',
  // Agent 4 (Wave 1): Staff Records — documents, expiry dates, company assets, insurance,
  // rank and salary history, announcements. Menu, permission notes and My Space too.
  // ---------------------------------------------------------------------------
  'nav.staffRec': 'Staff Records',
  'nav.self.records': 'My Records',
  'perm.note.staffRec.documents':
    'Upload, view and manage staff documents. Every time a document is opened or downloaded, who opened it and when is recorded on that document.',
  'perm.note.staffRec.records':
    'Passports, work permits, probation, insurance and rank history. The salary column of the history needs the "Monthly Salary" permission on Staff Directory.',
  'perm.note.staffRec.assets': 'Register company assets, lend them to staff and take them back.',
  'perm.note.staffRec.announcements':
    'Write announcements, memos and policies, and see who has and has not read them. Publishing to staff needs the Publish permission.',
  'perm.action.staffRec.publish': 'Publish',
  'perm.action.staffRec.publish.note':
    'Separate from Edit: publishing puts the announcement in front of every targeted member of staff, and it cannot be edited after that.',
  'staffRec.documents.title': 'Staff Documents',
  'staffRec.records.title': 'Expiry Dates & Records',
  'staffRec.assets.title': 'Company Assets',
  'staffRec.announcements.title': 'Announcements & Memos',
  'nav.staffRec.documents': 'Documents',
  'staffRec.tab': 'Records',
  'staffRec.tab.none': 'Your role gives no access to any part of the staff records.',
  'staffRec.documents.subtitle':
    'IC copies, contracts, certificates, permits and other documents for each member of staff. Every open and download is recorded.',
  'staffRec.documents.count': '{count} documents',
  'staffRec.documents.upload': 'Upload document',
  'staffRec.documents.empty': 'No documents.',
  'staffRec.documents.search': 'Search title, name or staff no.…',
  'staffRec.documents.open': 'Open',
  'staffRec.documents.download': 'Download',
  'staffRec.documents.log': 'Access log',
  'staffRec.documents.edit': 'Edit document',
  'staffRec.documents.remove': 'Remove document',
  'staffRec.documents.removeHint': 'The file is removed from the server. The document\'s access log is kept.',
  'staffRec.documents.field.title': 'Title',
  'staffRec.documents.field.category': 'Category',
  'staffRec.documents.field.file': 'File',
  'staffRec.documents.field.fileHint':
    'JPEG, PNG or PDF, up to {size} MB. Location and camera details in photos are removed.',
  'staffRec.documents.field.visible': 'Staff can see it in My Records',
  'staffRec.documents.field.visibleHint': 'Leave unticked for internal documents, such as a medical report.',
  'staffRec.category.ic': 'IC copy',
  'staffRec.category.passport': 'Passport',
  'staffRec.category.permit': 'Permit / Visa',
  'staffRec.category.contract': 'Contract',
  'staffRec.category.certificate': 'Certificate',
  'staffRec.category.letter': 'Letter',
  'staffRec.category.medical': 'Medical',
  'staffRec.category.other': 'Other',
  'staffRec.column.staff': 'Staff',
  'staffRec.column.document': 'Document',
  'staffRec.column.file': 'File',
  'staffRec.column.shared': 'Staff can see',
  'staffRec.column.uploaded': 'Uploaded',
  'staffRec.shared.yes': 'Yes',
  'staffRec.shared.no': 'No',
  'staffRec.field.note': 'Note',
  'staffRec.staffHint': 'Search by name or staff no.',
  'staffRec.file.choose': 'Choose file',
  'staffRec.file.tooLarge': 'The file is larger than {size} MB.',
  'staffRec.notice.saved': 'Saved.',
  'staffRec.notice.uploaded': 'Document uploaded.',
  'staffRec.notice.removed': 'Removed.',
  'staffRec.log.title': 'Access log: {title}',
  'staffRec.log.empty': 'No access yet.',
  'staffRec.log.when': 'When',
  'staffRec.log.who': 'By',
  'staffRec.log.what': 'Action',
  'staffRec.log.action.upload': 'Upload',
  'staffRec.log.action.update': 'Edit',
  'staffRec.log.action.view': 'Open',
  'staffRec.log.action.download': 'Download',
  'staffRec.log.action.delete': 'Remove',
  'staffRec.log.action.selfView': 'Opened by the staff member',
  'my.staffRec.documents': 'My Documents',
  'my.staffRec.documents.hint': 'Documents HR has shared with you.',
  'my.staffRec.documents.empty': 'No documents shared.',
  'my.staffRec.open': 'Open',
  'nav.staffRec.expiry': 'Expiry Dates',
  'staffRec.expiry.subtitle':
    'Passports, work permits, visas, probation, insurance and certificates of active staff, soonest first. The bell shows counts only, never names.',
  'staffRec.expiry.count': '{count} records',
  'staffRec.expiry.empty': 'No dated records.',
  'staffRec.expiry.search': 'Search name or staff no.…',
  'staffRec.expiry.kind': 'All kinds',
  'staffRec.expiry.column.item': 'Item',
  'staffRec.expiry.column.date': 'Expires on',
  'staffRec.expiry.settings': 'Reminder windows',
  'staffRec.expiry.settings.hint':
    'How many days before the expiry date the reminder starts, for each kind (1 to 730 days).',
  'staffRec.expiry.settings.certificates': 'Training certificates follow the Training setting: {count} days.',
  'staffRec.kind.passport': 'Passport',
  'staffRec.kind.workPermit': 'Work permit',
  'staffRec.kind.visa': 'Visa',
  'staffRec.kind.otherPermit': 'Other permit',
  'staffRec.kind.probation': 'Probation',
  'staffRec.kind.insurance': 'Insurance',
  'staffRec.kind.certificate': 'Training certificate',
  'staffRec.permits.title': 'Passports, permits and visas',
  'staffRec.permits.add': 'Add passport/permit',
  'staffRec.permits.edit': 'Edit passport/permit',
  'staffRec.permits.remove': 'Remove passport/permit',
  'staffRec.permits.empty': 'No passport or permit recorded.',
  'staffRec.permits.column.kind': 'Kind',
  'staffRec.permits.column.number': 'Number',
  'staffRec.permits.column.issued': 'Issued',
  'staffRec.permits.issuer': 'Issued by / country',
  'staffRec.permits.document': 'Document copy',
  'staffRec.permits.reveal': 'Show full number (recorded)',
  'staffRec.permits.numberHint': 'Stored encrypted. Lists show only the last four characters.',
  'staffRec.permits.numberKeep': 'Leave blank to keep the stored number.',
  'staffRec.probation.title': 'Probation',
  'staffRec.probation.add': 'Record probation',
  'staffRec.probation.edit': 'Edit probation',
  'staffRec.probation.remove': 'Remove probation record',
  'staffRec.probation.none': 'No probation recorded.',
  'staffRec.probation.startsOn': 'Starts',
  'staffRec.probation.endsOn': 'Ends',
  'staffRec.probation.confirmedOn': 'Confirmed on',
  'staffRec.probation.originally': 'Originally: {date}',
  'staffRec.probation.hint': 'A record only: confirming does not change pay, leave or attendance.',
  'staffRec.probation.status.onProbation': 'On probation',
  'staffRec.probation.status.extended': 'Extended',
  'staffRec.probation.status.confirmed': 'Confirmed',
  'staffRec.probation.status.ended': 'Ended (not confirmed)',
  'my.staffRec.expiries': 'My Expiry Dates',
  'my.staffRec.expiries.hint':
    'Your passport, permits, probation, insurance and certificates. Contact HR if anything needs renewing.',
  'my.staffRec.expiries.empty': 'No expiry dates recorded.',
  'nav.staffRec.assets': 'Assets',
  'staffRec.assets.subtitle':
    'Laptops, phones, keys, uniforms and other assets lent to staff, with the history of every loan.',
  'staffRec.assets.count': '{count} active assets',
  'staffRec.assets.add': 'Register asset',
  'staffRec.assets.edit': 'Edit asset',
  'staffRec.assets.remove': 'Remove asset',
  'staffRec.assets.empty': 'No assets.',
  'staffRec.assets.search': 'Search tag, name, serial no. or borrower…',
  'staffRec.asset.tag': 'Asset tag',
  'staffRec.asset.type': 'Type',
  'staffRec.asset.typeHint': 'For example: Laptop, Phone, Key, Uniform.',
  'staffRec.asset.name': 'Name / model',
  'staffRec.asset.serial': 'Serial no.',
  'staffRec.asset.column.asset': 'Asset',
  'staffRec.asset.column.condition': 'Condition',
  'staffRec.asset.column.holder': 'With',
  'staffRec.asset.column.lent': 'Lent',
  'staffRec.asset.column.returned': 'Returned',
  'staffRec.asset.condition.new': 'New',
  'staffRec.asset.condition.good': 'Good',
  'staffRec.asset.condition.fair': 'Fair',
  'staffRec.asset.condition.damaged': 'Damaged',
  'staffRec.asset.status.active': 'Active',
  'staffRec.asset.status.retired': 'Retired',
  'staffRec.asset.status.lost': 'Lost',
  'staffRec.asset.view.available': 'Available',
  'staffRec.asset.view.onLoan': 'On loan',
  'staffRec.asset.view.overdue': 'Overdue',
  'staffRec.asset.view.leavers': 'Leaving staff',
  'staffRec.asset.leavers.hint':
    'Assets still with inactive staff, or with staff whose leaving checklist is still open.',
  'staffRec.asset.since': 'Since {date}',
  'staffRec.asset.due': 'Due {date}',
  'staffRec.asset.lend': 'Lend',
  'staffRec.asset.lendTitle': 'Lend {tag}',
  'staffRec.asset.lent': 'Asset lent.',
  'staffRec.asset.return': 'Take back',
  'staffRec.asset.returned': 'Return recorded.',
  'staffRec.asset.history': 'Loan history',
  'staffRec.asset.lentOn': 'Lent on',
  'staffRec.asset.dueOn': 'Due back',
  'staffRec.asset.returnedOn': 'Returned on',
  'staffRec.asset.loans.title': 'Assets lent',
  'staffRec.asset.loans.empty': 'No loans.',
  'my.staffRec.assets': 'My Company Assets',
  'my.staffRec.assets.hint':
    'Assets the company has lent you. Return them to HR before your last working day.',
  'my.staffRec.assets.empty': 'No assets lent.',
  'my.staffRec.assets.withYou': 'With you',
  'my.staffRec.assets.returned': 'Returned {date}',
  'nav.staffRec.insurance': 'Insurance',
  'staffRec.insurance.title': 'Insurance',
  'staffRec.insurance.subtitle':
    'Insurance policies covering staff, with beneficiaries or dependants. Policy end dates also appear in the Expiry Dates list.',
  'staffRec.insurance.count': '{count} policies',
  'staffRec.insurance.add': 'Add policy',
  'staffRec.insurance.edit': 'Edit policy',
  'staffRec.insurance.remove': 'Remove policy',
  'staffRec.insurance.empty': 'No insurance policies.',
  'staffRec.insurance.search': 'Search insurer, policy no. or staff…',
  'staffRec.insurance.policy': 'Policy',
  'staffRec.insurance.period': 'Period',
  'staffRec.insurance.insurer': 'Insurer / takaful operator',
  'staffRec.insurance.policyNo': 'Policy no.',
  'staffRec.insurance.coverage': 'Coverage',
  'staffRec.insurance.endsHint': 'Leave blank if the policy has no end date.',
  'staffRec.insurance.beneficiaries': 'Beneficiaries / dependants',
  'staffRec.insurance.person.name': 'Name',
  'staffRec.insurance.person.relationship': 'Relationship',
  'staffRec.insurance.person.role': 'Role',
  'staffRec.insurance.person.beneficiary': 'Beneficiary',
  'staffRec.insurance.person.dependant': 'Dependant',
  'staffRec.insurance.person.add': 'Add person',
  'staffRec.insurance.kind.medical': 'Medical',
  'staffRec.insurance.kind.hospitalisation': 'Hospitalisation',
  'staffRec.insurance.kind.life': 'Life',
  'staffRec.insurance.kind.personalAccident': 'Personal accident',
  'staffRec.insurance.kind.workerCompensation': 'Workers\' compensation',
  'staffRec.insurance.kind.other': 'Other',
  'my.staffRec.insurance': 'My Insurance',
  'my.staffRec.insurance.hint':
    'Policies the company has recorded for you. Contact HR if a beneficiary needs updating.',
  'my.staffRec.insurance.empty': 'No policies recorded.',
  'staffRec.career.title': 'Rank and salary history',
  'staffRec.career.add': 'Add entry',
  'staffRec.career.edit': 'Edit entry',
  'staffRec.career.remove': 'Remove entry',
  'staffRec.career.empty': 'No history recorded.',
  'staffRec.career.current': 'Current',
  'staffRec.career.effectiveOn': 'Effective',
  'staffRec.career.change': 'Change',
  'staffRec.career.salary': 'Basic salary',
  'staffRec.career.recordedBy': 'Recorded by',
  'staffRec.career.position': 'Position',
  'staffRec.career.grade': 'Grade',
  'staffRec.career.basicSalary': 'New basic salary (RM)',
  'staffRec.career.previousSalary': 'Previous basic salary (RM)',
  'staffRec.career.auto': 'Staff form',
  'staffRec.career.hint':
    'A history record only. Pay follows the Monthly Salary on the staff form; an entry here does not change pay or any payslip.',
  'staffRec.career.autoHint':
    'This entry was written by the staff form. Its salary and date cannot be changed here; position, grade, kind and note can be added.',
  'staffRec.career.kind.start': 'Joined',
  'staffRec.career.kind.promotion': 'Promotion',
  'staffRec.career.kind.increment': 'Increment',
  'staffRec.career.kind.transfer': 'Transfer',
  'staffRec.career.kind.regrade': 'Regrade',
  'staffRec.career.kind.demotion': 'Demotion',
  'staffRec.career.kind.correction': 'Correction',
  'staffRec.career.kind.other': 'Salary change / other',
  'my.staffRec.career': 'Rank and Salary History',
  'my.staffRec.career.hint': 'Your promotions, transfers and changes to your basic salary.',
  'my.staffRec.career.empty': 'No history recorded.',
  'nav.staffRec.announcements': 'Announcements',
  'staffRec.ann.subtitle':
    'Company announcements, memos and policies with read acknowledgement. No email or notification is sent; staff see them in Saya.',
  'staffRec.ann.count': '{count} announcements',
  'staffRec.ann.add': 'Write announcement',
  'staffRec.ann.edit': 'Edit draft',
  'staffRec.ann.remove': 'Remove draft',
  'staffRec.ann.open': 'Open',
  'staffRec.ann.search': 'Search title',
  'staffRec.ann.empty': 'No announcements.',
  'staffRec.ann.titleField': 'Title',
  'staffRec.ann.body': 'Content',
  'staffRec.ann.kind': 'Type',
  'staffRec.ann.kind.announcement': 'Announcement',
  'staffRec.ann.kind.memo': 'Memo',
  'staffRec.ann.kind.policy': 'Policy',
  'staffRec.ann.status.draft': 'Draft',
  'staffRec.ann.status.published': 'Published',
  'staffRec.ann.status.archived': 'Archived',
  'staffRec.ann.audience': 'Audience',
  'staffRec.ann.audience.all': 'All staff',
  'staffRec.ann.audience.selected': 'Selected departments / locations',
  'staffRec.ann.departments': 'Departments',
  'staffRec.ann.locations': 'Locations',
  'staffRec.ann.targetsHint':
    'Staff in any ticked department or location will see it, including those who join later.',
  'staffRec.ann.requiresAck': 'Ask for "I have read this"',
  'staffRec.ann.requiresAckHint': 'The time each person presses the button is recorded.',
  'staffRec.ann.noAck': 'No acknowledgement',
  'staffRec.ann.expiresOn': 'Show until',
  'staffRec.ann.expiresHint': 'Leave empty to show until archived.',
  'staffRec.ann.until': 'until {date}',
  'staffRec.ann.attachment': 'PDF attachment (optional)',
  'staffRec.ann.attachmentHint': 'PDF only, up to {size} MB.',
  'staffRec.ann.attachmentCurrent': 'Current attachment ({size}).',
  'staffRec.ann.attachmentRemove': 'Remove attachment',
  'staffRec.ann.draftHint':
    'Saved as a draft. Once published it cannot be changed; archive it and write a new one.',
  'staffRec.ann.saveDraft': 'Save draft',
  'staffRec.ann.acks': 'Acknowledged',
  'staffRec.ann.notYet': 'Not yet',
  'staffRec.ann.done': 'Acknowledged',
  'staffRec.ann.searchPeople': 'Search staff',
  'staffRec.ann.nobody': 'No staff.',
  'staffRec.ann.more': 'Showing {shown} of {total}.',
  'staffRec.ann.publishedBy': 'Published by {name}, {when}',
  'staffRec.ann.publish': 'Publish',
  'staffRec.ann.archive': 'Archive',
  'staffRec.ann.publishConfirm': 'Publish announcement?',
  'staffRec.ann.archiveConfirm': 'Archive announcement?',
  'staffRec.ann.publishHint':
    'It will appear in Saya for: {audience}. No email or notification is sent. Once published it cannot be changed.',
  'staffRec.ann.archiveHint': 'Staff will no longer see it. The record of who acknowledged it is kept.',
  'staffRec.ann.published': 'Announcement published.',
  'staffRec.ann.archived': 'Announcement archived.',
  'my.staffRec.announcements': 'Announcements',
  'my.staffRec.announcements.hint': 'Company announcements, memos and policies for you.',
  'my.staffRec.announcements.pending': '{count} waiting for your acknowledgement.',
  'my.staffRec.announcements.empty': 'No announcements at the moment.',
  'my.staffRec.announcements.unread': 'Not acknowledged',
  'my.staffRec.announcements.ack': 'I have read this',
  'my.staffRec.announcements.acked': 'Acknowledged {when}',
  'my.staffRec.announcements.all': 'See all',
  // Agent 5: phone app API (prefix mobile.)
  // ---------------------------------------------------------------------------
  'mobile.perm.screen': 'Users: Phone App',
  'mobile.perm.action.selfie': 'View Selfies',
  'perm.note.mobile.screen':
    'Phone app settings, bound phones, push providers and punches from the app. "Suspend" ends a person\'s app tokens.',
  'perm.note.mobile.selfie':
    'Opens the selfie taken with a punch. Every opening is recorded in the selfie access log.',
  'exception.gps_low_accuracy': 'Weak or missing GPS',
  'exception.geofence_unset': 'Work location has no coordinates',
  'exception.app_time_suspect': 'Doubtful phone punch time',
  'exception.fake_gps': 'Suspected fake GPS',
  'mobile.fix.location': 'Set the work location\'s coordinates',
  'mobile.fix.review': 'Review that day\'s punches',
  'mobile.source.app': 'Phone app',
  'mobile.tab': 'Phone App',
  'mobile.section.devices': 'Bound Phones',
  'mobile.section.punches': 'App Punches',
  'mobile.section.push': 'Push',
  'mobile.error.load': 'Could not load the phone app data.',
  'mobile.error.save': 'Could not save. Try again.',
  'mobile.search': 'Search name or employee no.',
  'mobile.settings.subtitle': 'Everything is OFF until switched on here.',
  'mobile.settings.note':
    'App punches are only for accounts with "Allow check-in through the app" on the Staff tab. The geofence radius is set on each work location under Staff › Departments.',
  'mobile.settings.enabled': 'Turn on the phone app',
  'mobile.settings.enabled.hint': 'Sign-in, punches and push from the app. When off, app tokens are refused at once.',
  'mobile.settings.selfieEnabled': 'Selfie with punch',
  'mobile.settings.selfieEnabled.hint': 'Optional for each punch. No face matching. Deleted automatically after the retention period.',
  'mobile.settings.pushEnabled': 'Push notifications',
  'mobile.settings.pushEnabled.hint': 'A push provider must be on as well. Content is a generic sentence only.',
  'mobile.group.tokens': 'Sign-in Tokens',
  'mobile.group.checks': 'Punch Checks',
  'mobile.settings.accessTtlMinutes': 'Access token (minutes)',
  'mobile.settings.refreshTtlDays': 'Refresh token (days)',
  'mobile.settings.minAccuracyM': 'GPS accuracy limit (m)',
  'mobile.settings.offlineMaxAgeHours': 'Offline punch age (hours)',
  'mobile.settings.futureToleranceSeconds': 'Future time tolerance (seconds)',
  'mobile.settings.clockDriftWarnSeconds': 'Phone clock warning (seconds)',
  'mobile.settings.maxSpeedKmh': 'Plausible speed (km/h)',
  'mobile.settings.selfieRetentionDays': 'Keep selfies (days)',
  'mobile.settings.range': '{min} to {max}',
  'mobile.settings.saved': 'Phone app settings saved.',
  'mobile.devices.subtitle': 'One account, one phone.',
  'mobile.devices.note':
    'To change someone\'s phone, use "Release the device binding" on the Staff tab. "End app tokens" only forces a new sign-in on the same phone.',
  'mobile.devices.empty': 'No bound phones.',
  'mobile.devices.signedIn': 'Signed in',
  'mobile.devices.signedOut': 'Signed out',
  'mobile.devices.revoke': 'End app tokens',
  'mobile.devices.revoke.title': 'End {name}\'s app tokens?',
  'mobile.devices.revoke.body': 'That phone will need to sign in again. The phone binding is not released.',
  'mobile.devices.revoke.submit': 'End tokens',
  'mobile.devices.revoked': '{name}\'s app tokens ended.',
  'mobile.column.staff': 'Staff',
  'mobile.column.phone': 'Phone',
  'mobile.column.lastSeen': 'Last seen',
  'mobile.column.state': 'State',
  'mobile.column.time': 'Punch time',
  'mobile.column.distance': 'Distance',
  'mobile.column.flags': 'Flags',
  'mobile.column.selfie': 'Selfie',
  'mobile.punches.subtitle': 'Every punch from the app, including flagged ones.',
  'mobile.punches.note': 'Flagged punches also appear under Attendance › Exceptions, where they are resolved.',
  'mobile.punches.empty': 'No punches from the app.',
  'mobile.punches.flagged': 'Flagged',
  'mobile.punches.clean': 'Clean',
  'mobile.punches.notCounted': 'Not counted',
  'mobile.punches.viewSelfie': 'View selfie',
  'mobile.punches.hasSelfie': 'Has a selfie',
  'mobile.punches.selfieDeleted': 'Selfie deleted',
  'mobile.selfie.title': '{name}\'s selfie',
  'mobile.selfie.note': 'Every opening is recorded.',
  'mobile.selfie.log': 'Access log',
  'mobile.selfie.action.upload': 'Uploaded',
  'mobile.selfie.action.view': 'Viewed',
  'mobile.selfie.action.purge': 'Deleted',
  'mobile.push.note':
    'No notification is sent until "Push notifications" is on in Settings and a provider below is on with its credentials. Credentials are stored encrypted and never shown again.',
  'mobile.push.provider.fcm': 'Firebase Cloud Messaging (Android)',
  'mobile.push.provider.apns': 'Apple Push Notification (iPhone)',
  'mobile.push.provider.hms': 'Huawei Push Kit (Huawei)',
  'mobile.push.devices': '{count} phones registered',
  'mobile.push.enable': 'Turn on this provider',
  'mobile.push.secretSet': 'Already set; leave empty to keep',
  'mobile.push.saved': '{provider} settings saved.',
  'mobile.push.field.projectId': 'Project ID',
  'mobile.push.field.clientEmail': 'Service account email',
  'mobile.push.field.privateKey': 'Private key (PEM)',
  'mobile.push.field.teamId': 'Team ID',
  'mobile.push.field.keyId': 'Key ID',
  'mobile.push.field.bundleId': 'Bundle ID',
  'mobile.push.field.sandbox': 'Apple test environment (sandbox)',
  'mobile.push.field.appId': 'App ID',
  'mobile.push.field.clientSecret': 'Client secret',

  'admin.title': 'Administrator',
  'admin.nav': 'Administrator menu',
  'admin.tenants': 'Tenants',
  'admin.tenants.help': 'Each tenant is a separate organisation with its own data. A tenant never sees another tenant.',
  'admin.administrators': 'Administrators',
  'admin.administrators.help': 'Administrators look after all tenants. They are not staff of any tenant.',
  'admin.visits': 'Log',
  'admin.visits.help': 'Visits into a tenant are recorded here and in that tenant\'s own log. Actions are what administrators did to tenants, to other administrators and to the settings.',
  'admin.new': 'New tenant',
  'admin.search': 'Search name or owner email',
  'admin.column.tenant': 'Tenant',
  'admin.column.owner': 'Owner',
  'admin.column.staff': 'Staff',
  'admin.column.terminals': 'Terminals',
  'admin.column.activity': 'Last activity',
  'admin.column.status': 'Status',
  'admin.column.actions': 'Actions',
  'admin.column.name': 'Name',
  'admin.column.email': 'Email',
  'admin.column.twoFactor': '2FA',
  'admin.column.lastLogin': 'Last sign-in',
  'admin.column.administrator': 'Administrator',
  'admin.column.entered': 'Entered',
  'admin.column.left': 'Left',
  'admin.column.changes': 'Changes',
  'admin.status.all': 'All',
  'admin.status.active': 'Active',
  'admin.status.pending': 'Pending',
  'admin.status.suspended': 'Suspended',
  'admin.type.company': 'Company',
  'admin.type.ngo': 'NGO',
  'admin.type.ministry': 'Ministry',
  'admin.type.agency': 'Government agency',
  'admin.none': 'None',
  'admin.never': 'Never',
  'admin.unknown': 'Could not be read',
  'admin.notGiven': 'Not given',
  'admin.notYet': 'Not yet',
  'admin.inside': 'Still inside',
  'admin.on': 'On',
  'admin.off': 'Off',
  'admin.empty': 'No tenant matches.',
  'admin.visits.empty': 'No visits yet.',
  'admin.manage': 'Manage',
  'admin.back': 'Back to tenants',
  'admin.cancel': 'Cancel',
  'admin.create': 'Create tenant',
  'admin.group.organisation': 'Organisation',
  'admin.group.owner': 'Owner',
  'admin.group.owner.help': 'The first account in this tenant. The owner creates the other users, roles and departments.',
  'admin.group.data': 'Starting data',
  'admin.group.data.help': 'Leave types and public holidays can be changed later by the tenant.',
  'admin.group.usage': 'Usage',
  'admin.group.access': 'Access',
  'admin.group.access.help': 'When suspended, nobody in this tenant can sign in. Its data is kept and terminals still record attendance.',
  'admin.field.name': 'Name',
  'admin.field.type': 'Type',
  'admin.field.registration': 'Registration no.',
  'admin.field.registration.optional': 'Registration no. (optional)',
  'admin.field.language': 'Language',
  'admin.field.created': 'Created',
  'admin.field.fullName': 'Full name',
  'admin.field.email': 'Email',
  'admin.field.leaveTypes': 'Malaysian leave types',
  'admin.field.holidays': 'Malaysian public holidays',
  'admin.field.holidays.none': 'Not needed',
  'admin.field.terminals': 'Terminals online',
  'admin.field.files': 'Stored files',
  'admin.field.backup': 'Last backup',
  'admin.error.name': 'Enter the organisation name.',
  'admin.error.owner': 'Enter the owner\'s name.',
  'admin.error.email': 'Enter a valid email.',
  'admin.error.load': 'Could not load. Try again.',
  'admin.invite.again': 'Send invitation again',
  'admin.invite.sent': 'Invitation sent to {email}.',
  'admin.invite.link': 'No email was sent. Give this link to {email}. It works for 7 days and is shown only once.',
  'admin.invite.copy': 'Copy link',
  'admin.invite.copied': 'Copied',
  'admin.suspend': 'Suspend tenant',
  'admin.suspend.title': 'Suspend {name}?',
  'admin.restore': 'Restore access',
  'admin.managing': 'You are managing {name}. This visit is recorded.',
  'admin.leave': 'Leave tenant',
  'invite.title': 'Set your password',
  'invite.body': 'This is the first account for {name}.',
  'invite.email': 'Sign-in email',
  'invite.password': 'New password',
  'invite.repeat': 'Repeat the password',
  'invite.short': 'Use at least {count} characters.',
  'invite.different': 'The two passwords are not the same.',
  'invite.submit': 'Save and sign in',
  'invite.invalid': 'This link is not valid or has ended. Ask the administrator to send a new one.',
  'invite.error': 'Could not save. Try again.',
  'error.tenant.suspended': 'This organisation is suspended. Contact the system administrator.',
  'error.tenant.email': 'This email is already used.',
  'error.tenant.name': 'This name is already used.',
  'error.tenant.missing': 'This tenant could not be found.',
  'error.tenant.ownPage': 'This page belongs to the tenant\'s own users.',
  'error.tenant.scheduled': 'This organisation\'s access period has not started. Contact the system administrator.',
  'error.tenant.expired': 'This organisation\'s access period has ended. Contact the system administrator.',
  'error.tenant.period': 'The end date must be on or after the start date.',
  'error.tenant.accepted': 'The owner has accepted the invitation, so that account is managed inside the tenant.',
  'error.tenant.already': 'The status of this tenant has changed. Reload the page.',
  'error.tenant.deleteOpen': 'Suspend this tenant before deleting it.',
  'error.tenant.deleteOriginal': 'The organisation this system began with cannot be deleted from the screen.',
  'error.tenant.deleteNoBackup': 'The last copy cannot be made because mysqldump is not on the server. Nothing was deleted.',
  'error.tenant.deleteName': 'The name typed is not the name of the tenant.',
  'error.letter.size': 'The file must be 8 MB or smaller.',
  'error.letter.kind': 'The file must be a PDF, JPEG or PNG.',
  'error.letter.missing': 'This letter was not found.',
  'error.admin.locked': 'This account is locked for now. Try again in {seconds}s.',
  'error.admin.confirm': 'The password or 2FA code is not right.',
  'error.admin.missing': 'This administrator was not found.',
  'error.admin.self': 'You cannot do this to your own account.',
  'error.admin.setup': 'This QR code has ended. Reload the page and scan the new one.',
  'error.admin.mailPassword': 'Enter the mail server password.',
  'error.admin.mailNone': 'Mail is not set up yet.',
  'admin.status.scheduled': 'Not started',
  'admin.status.expired': 'Ended',
  'admin.column.ends': 'Ends',
  'admin.group.period': 'Access period',
  'admin.group.period.help': 'From the start of the first day to the end of the last. Outside it nobody in the tenant can sign in. Its data is kept and its terminals go on recording attendance. Leave a date empty for no limit.',
  'admin.field.starts': 'Start date',
  'admin.field.ends': 'End date',
  'admin.noLimit': 'No limit',
  'admin.ends.left': '{count} days left',
  'admin.group.letters': 'Letters',
  'admin.group.letters.help': 'Optional. For example an offer letter from the government, or a letter of acceptance. Only administrators can read them. PDF, JPEG or PNG, up to 8 MB.',
  'admin.letter.kind': 'Kind of letter',
  'admin.letter.offer': 'Offer letter',
  'admin.letter.acceptance': 'Letter of acceptance',
  'admin.letter.other': 'Other',
  'admin.letter.reference': 'Reference no. (optional)',
  'admin.letter.date': 'Letter date (optional)',
  'admin.letter.file': 'File',
  'admin.letter.none': 'No letters.',
  'admin.letter.add': 'Add letter',
  'admin.letter.upload': 'Upload',
  'admin.letter.open': 'Open',
  'admin.letter.remove': 'Remove',
  'admin.letter.remove.title': 'Remove this letter?',
  'admin.letter.remove.body': 'Its file is deleted and cannot be brought back.',
  'admin.letter.noFile': 'Choose a file.',
  'admin.letter.failed': 'The tenant was created, but its letter was not uploaded: {reason}',
  'admin.edit': 'Edit',
  'admin.save': 'Save',
  'admin.edit.owner.help': 'Can be changed until the owner accepts the invitation. A new email ends the old link and sends a new invitation.',
  'admin.delete': 'Delete tenant',
  'admin.delete.title': 'Delete {name}?',
  'admin.delete.body': 'This tenant leaves the system and its terminals stop recording. One full copy of its data and files is kept on the server. Bringing it back can only be done on the server.',
  'admin.delete.type': 'Type {name} to confirm',
  'admin.proof.password': 'Your password',
  'admin.proof.code': 'Your 2FA code',
  'admin.add': 'New administrator',
  'admin.add.submit': 'Send invitation',
  'admin.administrator.active': 'Active',
  'admin.administrator.invited': 'Invited',
  'admin.administrator.off': 'Off',
  'admin.administrator.you': 'You',
  'admin.administrator.again': 'Reset access',
  'admin.administrator.again.title': 'Reset access for {name}?',
  'admin.administrator.again.body': 'Their old password and 2FA stop working at once, and a new link is sent. Use this for a lost phone, or to bring somebody back.',
  'admin.administrator.stop': 'Turn off',
  'admin.administrator.stop.title': 'Turn off {name}?',
  'admin.administrator.stop.body': 'They are signed out at once and cannot enter any tenant again.',
  'admin.account': 'My account',
  'admin.account.profile': 'Profile',
  'admin.account.password': 'Password',
  'admin.account.password.help': 'All your other sessions are signed out when the password changes.',
  'admin.account.password.change': 'Change password',
  'admin.account.password.done': 'Password changed.',
  'admin.account.twoFactor': '2FA',
  'admin.account.twoFactor.help': 'Change this when you change phones. Codes from the old phone stop working.',
  'admin.account.twoFactor.change': 'Change 2FA device',
  'admin.account.twoFactor.done': '2FA device changed.',
  'admin.account.saved': 'Saved.',
  'admin.twoFactor.scan': 'Scan this QR code with an authenticator app, such as Google Authenticator or Microsoft Authenticator.',
  'admin.twoFactor.qr': 'QR code for the authenticator app',
  'admin.twoFactor.key': 'Or type this key',
  'admin.twoFactor.code': '6-digit code from the app',
  'admin.mail': 'Invitation mail',
  'admin.mail.help': 'The mail server that sends invitations to tenant owners and new administrators. Each tenant\'s mail to its own staff is set inside that tenant.',
  'admin.mail.server': 'Mail server',
  'admin.mail.sender': 'Sender',
  'admin.mail.host': 'Server address',
  'admin.mail.port': 'Port',
  'admin.mail.encryption': 'Encryption',
  'admin.mail.encryption.none': 'None',
  'admin.mail.username': 'Username (optional)',
  'admin.mail.password': 'Password',
  'admin.mail.password.kept': 'Stored. Leave empty to keep it.',
  'admin.mail.fromName': 'Sender name',
  'admin.mail.fromEmail': 'Sender email',
  'admin.mail.test': 'Send test email',
  'admin.mail.test.sent': 'The server accepted a test email for {email}.',
  'admin.mail.test.failed': 'The mail server refused: {reason}',
  'admin.mail.remove': 'Remove settings',
  'admin.mail.saved': 'Mail settings saved.',
  'admin.mail.state.none': 'Not set up. Invitation links are shown on the screen for you to pass on.',
  'admin.mail.state.server': 'Using the settings on the server. What is saved here is used first.',
  'admin.log.visits': 'Visits',
  'admin.log.actions': 'Actions',
  'admin.log.tabs': 'Kind of log',
  'admin.column.action': 'Action',
  'admin.column.subject': 'Subject',
  'admin.column.at': 'Time',
  'admin.actions.empty': 'No actions yet.',
  'admin.action.tenant.create': 'Created tenant',
  'admin.action.tenant.edit': 'Edited tenant',
  'admin.action.tenant.invite': 'Sent owner invitation',
  'admin.action.tenant.suspend': 'Suspended tenant',
  'admin.action.tenant.restore': 'Restored tenant',
  'admin.action.tenant.delete': 'Deleted tenant',
  'admin.action.letter.add': 'Added letter',
  'admin.action.letter.remove': 'Removed letter',
  'admin.action.administrator.invite': 'Invited administrator',
  'admin.action.administrator.off': 'Turned off administrator',
  'admin.action.mail.change': 'Changed invitation mail',
  'admin.action.account.password': 'Changed own password',
  'admin.action.account.twoFactor': 'Changed own 2FA',
  'admin.ending': 'This organisation\'s access ends on {date}. Contact the system administrator to extend it.',
  'invite.administrator.title': 'Set up your administrator account',
};
