export {
  DEFAULT_CLOCK_DRIFT_WARN_SECONDS,
  DEFAULT_DEDUP_WINDOW_SECONDS,
  DEVICE_LIMITS,
} from './limits.js';
export {
  DriverOperation,
  declares,
  supports,
  unavailableReason,
  type DriverCapabilities,
  type Reachability,
  type UnavailableReason,
  type WriteModel,
} from './capabilities.js';

export {
  LABELS,
  LABEL_GROUPS,
  labelEntries,
  labelGroup,
  type LabelKey,
} from './labels.js';

export {
  exceptionDetailText,
  readExceptionDetail,
  type ExceptionDetailLabel,
} from './exception-detail.js';

export { readPayslipLine, type PayslipLineLabel } from './payslip-line.js';

export {
  APPROVAL_QUEUES,
  APPROVAL_QUEUE_SCREEN,
  type ApprovalQueue,
  type PendingApprovals,
} from './approvals.js';

export {
  GROUP_DOMAIN,
  NAV_DOMAINS,
  NavDomain,
  domainForGroup,
  groupByDomain,
  type NavGroupTitleKey,
} from './domains.js';

export {
  LIBRARY_NUMERIC,
  STATES,
  STATE_CODES,
  STATE_LABEL,
  libraryStateCode,
  normaliseStateCode,
  parseStateCodes,
  stateLabel,
  type StateCode,
} from './states.js';

export {
  AccountStatus,
  AccountType,
  AgentStatus,
  AttendanceStatus,
  AuditAction,
  ConnectorMode,
  DeviceProtocol,
  DeviceStatus,
  DeviceVendor,
  ExceptionKind,
  PunchDirection,
  PunchSource,
  RawEventKind,
  REQUEST_RESPONSE_PROTOCOLS,
  VENDOR_PROTOCOLS,
  VerifyMethod,
  defaultProtocolFor,
  isCallbackProtocol,
  isProtocolFor,
  usesStoredCredentials,
  DRIVERLESS_PROTOCOLS,
  OFFERED_VENDORS,
  protocolHasDriver,
} from './enums.js';

export {
  AGENT_EVENT_BATCH_MAX,
  AGENT_UPDATE_STAGES,
  AGENT_VERSION,
  formatAgentUpdateFailure,
  parseAgentUpdateFailure,
  agentCommandOutcomeSchema,
  agentDeviceReportSchema,
  agentEnrolSchema,
  agentEventBatchSchema,
  agentFaceEnrolArgs,
  agentFaceRemoveArgs,
  agentHeartbeatSchema,
  agentPersonRemoveArgs,
  agentPersonUpsertArgs,
  agentAttendanceModeArgs,
  agentCallbackClearArgs,
  agentDoorArgs,
  agentClockSyncArgs,
  agentNtpArgs,
  agentRemoteCheckDisableArgs,
  agentPushConfigureArgs,
  agentReaderArgs,
  agentRebootArgs,
  agentSnapshotBatchSchema,
  agentSnapshotSchema,
  SnapshotKind,
  terminalEventWireSchema,
  type AgentAttendanceModeArgs,
  type AgentCallbackClearArgs,
  type AgentDoorArgs,
  type AgentNtpArgs,
  type AgentPushConfigureArgs,
  type AgentReaderArgs,
  type AgentFaceEnrolArgs,
  type AgentFaceRemoveArgs,
  type AgentPersonRemoveArgs,
  type AgentPersonUpsertArgs,
  type AgentCommandItem,
  type AgentCommandOutcome,
  type AgentDeviceAssignment,
  type AgentDeviceReport,
  type AgentEnrol,
  type AgentEnrolReply,
  type AgentEventBatch,
  type AgentHeartbeat,
  type AgentHeartbeatReply,
  type AgentUpdateStage,
  type AgentSnapshot,
  type AgentSnapshotBatch,
  type TerminalEventPayload,
  type TerminalEventWire,
} from './schemas/agent.js';

export {
  CITIZENSHIP_VALUES,
  LINDUNG_STATUS_VALUES,
  MARITAL_STATUS_VALUES,
  bankAccountSchema,
  doorPinSchema,
  employeeNoSchema,
  staffInputSchema,
  staffNameSchema,
  staffQuerySchema,
  staffUpdateSchema,
  type CitizenshipValue,
  type LindungStatusValue,
  type MaritalStatusValue,
  type StaffInput,
  type StaffQuery,
  type StaffUpdate,
} from './schemas/staff.js';

export { MYKAD_MIN_WORKING_AGE, dateOfBirthFromMyKad, maskBankAccount } from './mykad.js';
export {
  HALF_DAY_VALUES,
  completedMonthsInYear,
  isHalfDay,
  leaveDaysCharged,
  payslipDays,
  proratedEntitlement,
  type HalfDay,
} from './leave.js';

export { isSelfServiceOnly } from './self-service.js';
