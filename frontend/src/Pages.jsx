import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Clock3,
  Download,
  FileCheck2,
  FileText,
  Filter,
  IndianRupee,
  Mail,
  MapPin,
  Megaphone,
  Network,
  Pencil,
  Plane,
  Plus,
  ReceiptText,
  RotateCcw,
  Search,
  ScanFace,
  ShieldCheck,
  Trash2,
  Upload,
  UserRound,
  UsersRound,
  X,
  XCircle,
} from "lucide-react";
import { useNavigate } from "./router.jsx";
import {
  adminApi,
  allowanceApi,
  attendanceApi,
  biometricApi,
  employeeApi,
  holidayApi,
  leaveApi,
  reportsApi,
  workArrangementApi,
  SERVER_FACE_ENABLED,
} from "./services/api.js";
import BiometricEnrollment from "./BiometricEnrollment.jsx";
import "./allowance-policy.css";
import "./leave-review.css";

const formatDate = (value) =>
  new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
const formatTime = (value) =>
  value
    ? new Intl.DateTimeFormat("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))
    : "—";
const capitalize = (value) =>
  String(value || "")
    .replaceAll("_", " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
const formatLeaveDays = (value) =>
  `${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })} days`;
const formatLeaveDuration = (value) => {
  const minutes = Math.max(0, Math.round(Number(value) || 0));
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
};
const formatDateTime = (value) => value
  ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

function addMonthsISO(dateIso, monthsToAdd) {
  if (!dateIso || !Number.isFinite(Number(monthsToAdd))) return "";
  const raw = new Date(dateIso);
  if (Number.isNaN(raw.getTime())) return "";
  const targetMonthIndex = raw.getMonth() + Number(monthsToAdd);
  const targetYear = raw.getFullYear() + Math.floor(targetMonthIndex / 12);
  const clampedMonth = ((targetMonthIndex % 12) + 12) % 12;
  const lastDayOfTarget = new Date(targetYear, clampedMonth + 1, 0).getDate();
  const day = Math.min(raw.getDate(), lastDayOfTarget);
  const result = new Date(targetYear, clampedMonth, day);
  return result.toISOString().slice(0, 10);
}
const expectedProbationEnd = (joiningDateIso, durationMonths) =>
  addMonthsISO(joiningDateIso, durationMonths);

function PageHeader({ eyebrow = "My Space", title, description, action }) {
  return (
    <div className="page-title-row">
      <div>
        <p className="breadcrumb">
          Home <span>›</span> {title}
        </p>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}

function Pagination({ page, totalItems, pageSize, onChange }) {
  const pages = Math.ceil(totalItems / pageSize);
  if (pages <= 1) return null;
  return <nav className="table-pagination" aria-label="Table pagination"><span>Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, totalItems)} of {totalItems}</span><div><button type="button" disabled={page === 1} onClick={() => onChange(page - 1)}>‹ Previous</button>{Array.from({ length: pages }, (_, index) => index + 1).map(number => <button type="button" key={number} className={number === page ? "active" : ""} aria-current={number === page ? "page" : undefined} onClick={() => onChange(number)}>{number}</button>)}<button type="button" disabled={page === pages} onClick={() => onChange(page + 1)}>Next ›</button></div></nav>;
}
function StateMessage({ children, error = false }) {
  return (
    <div className={`state-message ${error ? "error" : ""}`}>{children}</div>
  );
}
function StatusBadge({ status, label }) {
  return <span className={`data-status ${status}`}>{label || capitalize(status)}</span>;
}
const INDIA_TIME_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kolkata",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function derivedLateMinutes(record) {
  if (!record?.checkIn?.time || record.attendanceMode === "wfh") return 0;
  const parts = Object.fromEntries(
    INDIA_TIME_PARTS.formatToParts(new Date(record.checkIn.time))
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );
  const minutesAfterCutoff = (parts.hour * 60 + parts.minute) - (10 * 60 + 15);
  return Math.max(Number(record.lateMinutes) || 0, minutesAfterCutoff, 0);
}
const punctualityFor = (record) => !record?.checkIn?.time
  ? null
  : (derivedLateMinutes(record) > 0 || record.status === "late" || record.halfDayReason === "three_late_arrivals")
    ? "late"
    : "on_time";
const punctualityLabel = (record, long = false) => {
  const status = punctualityFor(record);
  if (status !== "late") return status === "on_time" ? "On time" : "—";
  const minutes = derivedLateMinutes(record);
  return `Late${minutes ? ` · ${minutes}${long ? " minutes" : "m"}` : ""}`;
};
function formatMinToHhmm(totalMinutes) {
  if (totalMinutes == null || Number.isNaN(Number(totalMinutes))) return "—";
  const mins = Number(totalMinutes);
  const sign = mins < 0 ? "-" : "";
  const abs = Math.abs(mins);
  return `${sign}${Math.floor(abs / 60)}h ${String(abs % 60).padStart(2, "0")}m`;
}
function formatDdMm(dateValue) {
  if (!dateValue) return "";
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function startOfWeekISO(date) {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}
function getWeeksInMonth(year, month1Based) {
  const weeks = [];
  const firstOfMonth = new Date(year, month1Based - 1, 1);
  const lastOfMonth = new Date(year, month1Based, 0);
  let cursor = new Date(startOfWeekISO(firstOfMonth));
  while (cursor <= lastOfMonth) {
    const weekStart = new Date(cursor);
    const weekEnd = new Date(cursor);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const overlapStart = weekStart < firstOfMonth ? firstOfMonth : weekStart;
    const overlapEnd = weekEnd > lastOfMonth ? lastOfMonth : weekEnd;
    weeks.push({
      weekStartISO: weekStart.toISOString().slice(0, 10),
      weekStart,
      weekEnd,
      overlapStart,
      overlapEnd,
      label: `${new Intl.DateTimeFormat("en", { month: "short", day: "2-digit" }).format(weekStart)} – ${new Intl.DateTimeFormat("en", { month: "short", day: "2-digit" }).format(weekEnd)}`,
    });
    cursor.setDate(cursor.getDate() + 7);
  }
  return weeks;
}
function isWorkingDay(date, policy) {
  // Every day of the week is a working day now (all Saturdays and Sundays
  // included); the backend only excludes configured holidays.
  return true;
}
function renderDeadlineBadge(deadline) {
  if (!deadline) return null;
  const nowTs = Date.now();
  const deadlineTs = new Date(deadline).getTime();
  if (Number.isNaN(deadlineTs)) return null;
  if (nowTs < deadlineTs) {
    const diffDays = Math.ceil((deadlineTs - nowTs) / (1000 * 60 * 60 * 24));
    return <span className="deadline-badge">⏰ {diffDays}d left · Expires {formatDdMm(deadline)}</span>;
  }
  return <span className="deadline-badge expired">Expired · {formatDdMm(deadline)}</span>;
}
function renderAttendanceStatus(record) {
  const missing = record?.missingCheckout || {};
  const justificationStatus = missing.justificationStatus || "";
  const reviewAction = missing.reviewAction || "";
  const exceptionStatus = (record.exceptionStatus || "").toLowerCase();
  const recStatus = record.status || "";
  const isPendingException =
    exceptionStatus.includes("pending") ||
    (justificationStatus === "pending") ||
    (recStatus === "missing_checkout" && justificationStatus === "pending");
  if (recStatus === "missing_checkout" && justificationStatus === "pending") {
    return (
      <span className="status-pill-group">
        <span className="data-status pending">Missing Checkout – Justification Pending</span>
        {renderDeadlineBadge(missing.deadline)}
      </span>
    );
  }
  if (isPendingException) {
    return (
      <span className="status-pill-group">
        <span className="data-status pending">Missing Checkout – Justification Pending</span>
        {renderDeadlineBadge(missing.deadline)}
      </span>
    );
  }
  if (justificationStatus === "submitted") {
    return <span className="data-status submitted">Submitted – Awaiting Review</span>;
  }
  if (justificationStatus === "approved") {
    const restored = missing.restoredMinutes
      ? ` · Restored ${formatMinToHhmm(missing.restoredMinutes).replace("-", "")}`
      : "";
    return <span className="data-status approved">Approved{restored && <small style={{ display: "block", fontSize: "7.5px", opacity: 0.85, fontWeight: 500 }}>{restored.trim()}</small>}</span>;
  }
  if (justificationStatus === "rejected" || reviewAction === "rejected" || exceptionStatus.includes("rejected")) {
    return <span className="data-status rejected">Rejected – Leave applied</span>;
  }
  if (justificationStatus === "expired" || reviewAction === "expired" || exceptionStatus.includes("expired")) {
    return <span className="data-status rejected" style={{ background: "#fee2e2", color: "#7f1d1d", borderColor: "#fecaca" }}>Expired – Leave applied</span>;
  }
  return <StatusBadge status={recStatus} />;
}
function shouldShowCorrectCheckoutButton(record, canReviewCorrections, pendingCorrectionIds) {
  if (canReviewCorrections) return false;
  if (pendingCorrectionIds.has(String(record._id))) return false;
  const missing = record?.missingCheckout || {};
  const justificationStatus = missing.justificationStatus || "";
  const deadlineTs = missing.deadline ? new Date(missing.deadline).getTime() : null;
  const nowTs = Date.now();
  if (record.status !== "missing_checkout") return false;
  if ((record.checkOut?.source || "") !== "system_auto") return false;
  if (justificationStatus === "pending" && deadlineTs && nowTs < deadlineTs) return true;
  if (!justificationStatus && (!deadlineTs || nowTs < deadlineTs)) return true;
  return false;
}
function shouldShowViewRequestLink(record) {
  const justificationStatus = record?.missingCheckout?.justificationStatus || "";
  return justificationStatus === "submitted";
}
function shouldHideEmployeeButton(record) {
  const missing = record?.missingCheckout || {};
  const justificationStatus = missing.justificationStatus || "";
  const deadlineTs = missing.deadline ? new Date(missing.deadline).getTime() : null;
  const nowTs = Date.now();
  if (justificationStatus === "expired") return true;
  if (deadlineTs && nowTs >= deadlineTs && justificationStatus !== "approved" && justificationStatus !== "rejected") return true;
  return false;
}

export function MySpacePage() {
  const navigate = useNavigate();
  const items = [
    {
      title: "Attendance",
      text: "Review your punches, hours and monthly history.",
      icon: Clock3,
      path: "/attendance",
      tone: "teal",
    },
    {
      title: "Leave",
      text: "View balances and apply for time away.",
      icon: Plane,
      path: "/leave",
      tone: "purple",
    },
    {
      title: "Requests",
      text: "Track leave and attendance requests.",
      icon: FileCheck2,
      path: "/requests",
      tone: "amber",
    },
  ];
  return (
    <>
      <PageHeader
        title="My Space"
        description="Everything related to your workday and personal requests."
      />
      <div className="feature-grid">
        {items.map(({ title, text, icon: Icon, path, tone }) => (
          <button
            className="feature-card"
            key={title}
            onClick={() => navigate(path)}
          >
            <span className={`feature-icon ${tone}`}>
              <Icon size={21} />
            </span>
            <span>
              <strong>{title}</strong>
              <small>{text}</small>
            </span>
            <ArrowRight size={18} />
          </button>
        ))}
      </div>
      <section className="content-card overview-panel">
        <div>
          <p className="eyebrow">This month</p>
          <h2>Your work snapshot</h2>
        </div>
        <div className="compact-metrics">
          <div>
            <span>Present</span>
            <strong>21</strong>
          </div>
          <div>
            <span>Late</span>
            <strong>3</strong>
          </div>
          <div>
            <span>Leave</span>
            <strong>2</strong>
          </div>
          <div>
            <span>Average hours</span>
            <strong>8h 21m</strong>
          </div>
        </div>
      </section>
    </>
  );
}

export function AttendancePage({ user }) {
  const now = new Date(),
    [month, setMonth] = useState(now.getMonth() + 1),
    [year, setYear] = useState(now.getFullYear()),
    [records, setRecords] = useState([]),
    [corrections, setCorrections] = useState([]),
    [faceRequests, setFaceRequests] = useState([]),
    [correctionRecord, setCorrectionRecord] = useState(null),
    [correctionForm, setCorrectionForm] = useState({ requestedCheckoutTime: "", reason: "" }),
    [selected, setSelected] = useState(null),
    [viewingPhoto, setViewingPhoto] = useState(null),
    [proofLoadingId, setProofLoadingId] = useState(null),
    [employeeFilter, setEmployeeFilter] = useState(""),
    [loading, setLoading] = useState(true),
    [exporting, setExporting] = useState(false),
    [correctionBusy, setCorrectionBusy] = useState(false),
    [arrangements, setArrangements] = useState([]),
    [arrangementOpen, setArrangementOpen] = useState(false),
    [arrangementBusy, setArrangementBusy] = useState(false),
    [approvalNotice, setApprovalNotice] = useState(null),
    [arrangementForm, setArrangementForm] = useState(() => { const date=new Date().toISOString().slice(0,10); return {type:"wfh",startDate:date,endDate:date,startTime:"09:00",endTime:"18:30",reason:"",clientName:"",destination:{name:"",address:"",latitude:"",longitude:"",allowedRadiusMeters:250}} }),
    [error, setError] = useState(""),
    [weeksViewMode, setWeeksViewMode] = useState("month"),
    [weeklySummaries, setWeeklySummaries] = useState({}),
    [attendanceLogTab, setAttendanceLogTab] = useState("daily"),
    [fillPunchOpen, setFillPunchOpen] = useState(false),
    [fillPunchRecord, setFillPunchRecord] = useState(null),
    [fillPunchForm, setFillPunchForm] = useState({
      missingType: "checkout",
      time: "18:31",
      checkinTime: "09:15",
      reason: "",
      action: "waive_no_deduction",
    }),
    [fillPunchBusy, setFillPunchBusy] = useState(false),
    [missingDayOpen, setMissingDayOpen] = useState(false),
    [missingDayForm, setMissingDayForm] = useState({ date: "", checkinTime: "09:15", checkoutTime: "18:31", reason: "" }),
    [missingDayBusy, setMissingDayBusy] = useState(false),
    [auditBusy, setAuditBusy] = useState(false);
  const [recordsPage, setRecordsPage] = useState(1);
  const [manualPage, setManualPage] = useState(1);
  const canExport = true;
  const canViewAllAttendance = ["super_admin", "admin", "hr_admin", "finance_admin", "it_admin"].includes(user.role);
  const canViewCompleteRoster = ["super_admin", "admin", "hr_admin"].includes(user.role);
  const canReviewCorrections = ["super_admin", "admin", "hr_admin"].includes(user.role);
  const canReviewFaceRequests = ["super_admin", "admin", "hr_admin", "manager"].includes(user.role);
  const canReviewArrangements = ["super_admin", "admin", "hr_admin", "it_admin", "manager"].includes(user.role);
  const previousMonth = () => {
    if (month === 1) { setMonth(12); setYear(value => value - 1); }
    else setMonth(value => value - 1);
  };
  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear(value => value + 1); }
    else setMonth(value => value + 1);
  };
  useEffect(() => {
    (canViewAllAttendance ? attendanceApi.allHistory(month, year, canViewCompleteRoster) : attendanceApi.history(month, year))
      .then(setRecords)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [month, year, canViewAllAttendance, canViewCompleteRoster]);
  useEffect(() => {
    attendanceApi
      .corrections(canReviewCorrections ? "all" : "mine")
      .then(setCorrections)
      .catch((e) => setError(e.message));
  }, [canReviewCorrections]);
  useEffect(() => {
    attendanceApi
      .manualRequests(canReviewFaceRequests ? "all" : "mine")
      .then(setFaceRequests)
      .catch((e) => setError(e.message));
  }, [canReviewFaceRequests]);
  useEffect(() => {
    const scope=["super_admin","admin","hr_admin","it_admin"].includes(user.role)?"all":user.role==="manager"?"team":"mine";
    workArrangementApi.list(scope).then(setArrangements).catch((e)=>setError(e.message));
  }, [user.role]);
  const summary = useMemo(
    () =>
      records.reduce(
        (result, item) => ({
          ...result,
          [item.status]: (result[item.status] || 0) + 1,
          punctualityLate: result.punctualityLate + (punctualityFor(item) === "late" ? 1 : 0),
        }),
        { punctualityLate: 0 },
      ),
    [records],
  );
  const weeksInMonth = useMemo(() => getWeeksInMonth(year, month), [year, month]);
  const currentWeekStartISO = startOfWeekISO(new Date());
  const metaPolicy = records.length && records[0]?.meta?.policy ? records[0].meta.policy : null;
  const policyFullDayMins = metaPolicy?.fullDayWorkingMinutes || 510;
  const policyHalfDayMins = metaPolicy?.halfDayWorkingMinutes || 255;
  const computedWeeklySummaries = useMemo(() => {
    const out = {};
    const byWeek = new Map();
    records.forEach((rec) => {
      const ws = startOfWeekISO(rec.date);
      if (!byWeek.has(ws)) byWeek.set(ws, []);
      byWeek.get(ws).push(rec);
    });
    weeksInMonth.forEach(({ weekStartISO, weekStart, weekEnd }) => {
      const existing = weeklySummaries[weekStartISO];
      if (existing) {
        out[weekStartISO] = existing;
        return;
      }
      const weekRecords = byWeek.get(weekStartISO) || [];
      let workingDayCount = 0;
      for (let d = new Date(weekStart); d <= weekEnd; d.setDate(d.getDate() + 1)) {
        if (isWorkingDay(new Date(d), metaPolicy)) workingDayCount += 1;
      }
      let fullDayLeaveAdjustment = 0;
      let halfDayLeaveAdjustment = 0;
      let approvedWorkingMinutes = 0;
      let pendingExceptionsCount = 0;
      weekRecords.forEach((rec) => {
        const leaveType = rec.leaveType || (rec.status === "leave" ? (rec.dayType || "full_day") : null);
        if (leaveType === "full_day" || rec.status === "leave") {
          if (rec.dayType === "half_day") {
            halfDayLeaveAdjustment += policyHalfDayMins;
          } else {
            fullDayLeaveAdjustment += policyFullDayMins;
          }
        } else if (rec.dayType === "half_day" && (rec.status === "half_day" || rec.halfDayReason)) {
          halfDayLeaveAdjustment += policyHalfDayMins;
        }
        const exceptionStatus = rec.exceptionStatus || "";
        const hasPendingException =
          exceptionStatus.toLowerCase().includes("pending") ||
          (rec.status === "missing_checkout" && rec.missingCheckout?.justificationStatus === "pending");
        if (!hasPendingException) {
          approvedWorkingMinutes += Number(rec.workingMinutes) || 0;
        }
        if (hasPendingException) pendingExceptionsCount += 1;
      });
      const originalScheduledMinutes = workingDayCount * policyFullDayMins;
      const adjustedTargetMinutes = originalScheduledMinutes - fullDayLeaveAdjustment - halfDayLeaveAdjustment;
      const shortfallExcessMinutes = approvedWorkingMinutes - adjustedTargetMinutes;
      let complianceStatusText = "On target";
      let complianceTone = "approved";
      if (shortfallExcessMinutes < -60) {
        complianceStatusText = "Non-compliant";
        complianceTone = "rejected";
      } else if (shortfallExcessMinutes < 0 || pendingExceptionsCount > 0) {
        complianceStatusText = "At risk";
        complianceTone = "pending";
      }
      out[weekStartISO] = {
        weekStartISO,
        originalScheduledMinutes,
        fullDayLeaveAdjustmentMinutes: fullDayLeaveAdjustment,
        halfDayLeaveAdjustmentMinutes: halfDayLeaveAdjustment,
        adjustedTargetMinutes,
        approvedWorkingMinutes,
        shortfallExcessMinutes,
        pendingExceptionsCount,
        complianceStatusText,
        complianceTone,
      };
    });
    return out;
  }, [records, weeksInMonth, weeklySummaries, metaPolicy, policyFullDayMins, policyHalfDayMins]);
  async function downloadExcel() {
    setExporting(true);
    setError("");
    try {
      const { blob, fileName } = await attendanceApi.exportExcel(month, year);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  }
  async function viewManualProof(request) {
    setProofLoadingId(request._id);
    setError("");
    try {
      const { blob } = await attendanceApi.manualProof(request._id);
      setViewingPhoto({
        src: URL.createObjectURL(blob),
        label: `${request.employee?.firstName || "Employee"} · Manual ${request.action?.replace("_", "-")} proof`,
        objectUrl: true,
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setProofLoadingId(null);
    }
  }
  function openCorrection(record) {
    const checkout = new Date(record.checkOut?.time || record.date);
    checkout.setMinutes(checkout.getMinutes() - checkout.getTimezoneOffset());
    setCorrectionForm({ requestedCheckoutTime: checkout.toISOString().slice(0, 16), reason: "" });
    setCorrectionRecord(record);
  }
  async function submitCorrection(event) {
    event.preventDefault();
    setCorrectionBusy(true);
    setError("");
    try {
      const created = await attendanceApi.requestCorrection(correctionRecord._id, correctionForm);
      setCorrections((items) => [created, ...items]);
      setCorrectionRecord(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setCorrectionBusy(false);
    }
  }
  async function reviewCorrection(request, decision) {
    const reviewNote = decision === "reject" ? window.prompt("Please enter the rejection reason") : "";
    if (decision === "reject" && !reviewNote) return;
    setCorrectionBusy(true);
    setError("");
    try {
      const updated = await attendanceApi.reviewCorrection(request._id, decision, reviewNote);
      setCorrections((items) => items.map((item) => item._id === updated._id ? updated : item));
      if (updated.attendance?._id) setRecords((items) => items.map((item) => item._id === updated.attendance._id ? { ...item, ...updated.attendance } : item));
    } catch (e) {
      setError(e.message);
    } finally {
      setCorrectionBusy(false);
    }
  }
  async function reviewFaceRequest(request, decision) {
    const reviewNote = decision === "reject" ? window.prompt("Please enter the rejection reason") : "";
    if (decision === "reject" && !reviewNote) return;
    setCorrectionBusy(true);
    setError("");
    setApprovalNotice(null);
    try {
      const updated = await attendanceApi.reviewManualRequest(request._id, decision, reviewNote);
      setFaceRequests((items) => items.map((item) => item._id === updated._id ? updated : item));
      const employeeName=request.employee?.firstName?`${request.employee.firstName} ${request.employee.lastName||""}`.trim():"Employee";
      setApprovalNotice({decision,employeeName,action:(request.action||"check_in").replace('_','-')});
      if (updated.attendance && decision === "approve") {
        const refreshed = canViewAllAttendance ? await attendanceApi.allHistory(month, year, canViewCompleteRoster) : await attendanceApi.history(month, year);
        setRecords(refreshed);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setCorrectionBusy(false);
    }
  }
  async function approveAllFaceRequests() {
    const ids = pendingFaceRequests.map((item) => item._id);
    if (!ids.length) return;
    if (!window.confirm(`Approve all ${ids.length} pending manual attendance requests?`)) return;
    setCorrectionBusy(true);
    setError("");
    setApprovalNotice(null);
    try {
      const result = await attendanceApi.reviewAllManualRequests(ids);
      const refreshedRequests = await attendanceApi.manualRequests(canReviewFaceRequests ? "all" : "mine");
      setFaceRequests(refreshedRequests);
      const refreshedHistory = canViewAllAttendance
        ? await attendanceApi.allHistory(month, year, canViewCompleteRoster)
        : await attendanceApi.history(month, year);
      setRecords(refreshedHistory);
      setApprovalNotice({
        decision: "approve",
        bulk: true,
        count: result.summary?.approved || ids.length,
        failed: result.summary?.failed || 0,
      });
      if (result.summary?.failed) {
        setError(`Approved ${result.summary.approved} requests. ${result.summary.failed} could not be processed and were left pending.`);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setCorrectionBusy(false);
    }
  }
  async function submitArrangement(event) {
    event.preventDefault();setArrangementBusy(true);setError("");
    try {
      const payload={...arrangementForm};
      if(payload.destination.latitude===""||payload.destination.longitude==="")throw new Error(`Use current location to capture the approved ${payload.type==="wfh"?"work-from-home location":"destination"}`)
      payload.destination={...payload.destination,name:payload.type==="wfh"?"Approved WFH location":payload.destination.name,latitude:Number(payload.destination.latitude),longitude:Number(payload.destination.longitude),allowedRadiusMeters:Number(payload.destination.allowedRadiusMeters)};
      const created=await workArrangementApi.create(payload);setArrangements(items=>[created,...items]);setArrangementOpen(false);
    } catch(e){setError(e.message)} finally{setArrangementBusy(false)}
  }
  function captureDestination(){
    if(!navigator.geolocation){setError("Location is not supported by this browser");return}
    setArrangementBusy(true);setError("");
    navigator.geolocation.getCurrentPosition(({coords})=>{setArrangementForm(form=>({...form,destination:{...form.destination,latitude:coords.latitude.toFixed(6),longitude:coords.longitude.toFixed(6)}}));setArrangementBusy(false)},()=>{setError("Unable to capture the destination. Enable precise location and retry.");setArrangementBusy(false)},{enableHighAccuracy:true,maximumAge:0,timeout:12000});
  }
  async function reviewArrangement(request,decision){
    const reviewNote=decision==="reject"?window.prompt("Please enter the rejection reason"):"";if(decision==="reject"&&!reviewNote)return;
    setArrangementBusy(true);setError("");try{const updated=await workArrangementApi.review(request._id,decision,reviewNote);setArrangements(items=>items.map(item=>item._id===updated._id?{...item,...updated}:item))}catch(e){setError(e.message)}finally{setArrangementBusy(false)}
  }
  const pendingCorrectionIds = new Set(corrections.filter((item) => item.status === "pending").map((item) => String(item.attendance?._id || item.attendance)));
  const visibleRecords = useMemo(() => {
    const query=employeeFilter.trim().toLowerCase();
    if(!canViewCompleteRoster||!query)return records;
    return records.filter(item=>`${item.employee?.firstName||""} ${item.employee?.lastName||""} ${item.employee?.employeeCode||""} ${item.employee?.officialEmail||""}`.toLowerCase().includes(query));
  },[records,employeeFilter,canViewCompleteRoster]);
  const pendingArrangements = arrangements.filter((item) => item.status === "pending");
  const pendingFaceRequests = faceRequests.filter((item) => item.status === "pending");
  const missingPunchRecords = useMemo(() => (
    visibleRecords.filter(item => {
      const hasCheckIn = !!(item.checkIn?.time);
      const hasCheckOut = !!(item.checkOut?.time);
      return !hasCheckIn || !hasCheckOut;
    }).sort((a, b) => {
      const aMiss = (!!a.checkIn?.time ? 0 : 2) + (!!a.checkOut?.time ? 0 : 1);
      const bMiss = (!!b.checkIn?.time ? 0 : 2) + (!!b.checkOut?.time ? 0 : 1);
      return bMiss - aMiss || new Date(b.date) - new Date(a.date);
    })
  ), [visibleRecords]);
  const missingPunchPageSize = 7;
  const [missingPunchPage, setMissingPunchPage] = useState(1);
  useEffect(() => {
    if ((missingPunchPage - 1) * missingPunchPageSize >= missingPunchRecords.length) {
      setMissingPunchPage(Math.max(1, Math.ceil(missingPunchRecords.length / missingPunchPageSize) || 1));
    }
  }, [missingPunchRecords.length, missingPunchPage]);
  const pagedMissingPunches = missingPunchRecords.slice((missingPunchPage - 1) * missingPunchPageSize, missingPunchPage * missingPunchPageSize);
  const pagedRecords = visibleRecords.slice((recordsPage - 1) * 7, recordsPage * 7);
  const pagedFaceRequests = faceRequests.slice((manualPage - 1) * 7, manualPage * 7);
  const orderedArrangements = [...arrangements].sort((left,right) => Number(right.status === "pending") - Number(left.status === "pending"));

  const openFillPunch = (record) => {
    const hasIn = !!record.checkIn?.time;
    const hasOut = !!record.checkOut?.time;
    let missingType;
    if (!hasIn && !hasOut) missingType = "both";
    else if (hasIn && !hasOut) missingType = "checkout";
    else missingType = "checkin";
    setFillPunchRecord(record);
    setFillPunchForm({
      missingType,
      time: missingType === "checkin" ? (record.checkIn?.time ? formatTime(record.checkIn.time) : "09:15") : "18:31",
      checkinTime: "09:15",
      reason: "",
      action: "waive_no_deduction",
    });
    setFillPunchOpen(true);
  };

  const submitFillPunch = async (event) => {
    event && event.preventDefault();
    if (!fillPunchRecord) return;
    if (!fillPunchForm.time || !/^\d{2}:\d{2}$/.test(fillPunchForm.time)) { setError("Enter HH:MM (24h)"); return; }
    if (!fillPunchForm.reason.trim()) { setError("Reason is required"); return; }
    const getBaseIso = (val) => {
      const pad = (n) => String(n).padStart(2, "0");
      if (val == null) {
        const t = new Date();
        return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`;
      }
      const dt = val instanceof Date ? val : (typeof val === 'string' || typeof val === 'number') ? new Date(val) : null;
      if (dt && !isNaN(dt.getTime())) {
        return `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())}`;
      }
      const t = new Date();
      return `${t.getFullYear()}-${pad(t.getMonth()+1)}-${pad(t.getDate())}`;
    };
    const baseDateIso = getBaseIso(fillPunchRecord.date);
    const toLocalIso = (hhmm) => {
      if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
      const [h,m] = hhmm.split(":").map(Number);
      const dt = new Date(`${baseDateIso}T${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:00`);
      if (isNaN(dt.getTime())) return null;
      return dt.toISOString();
    };
    setFillPunchBusy(true);
    try {
      const payMode = fillPunchForm.action === "mark_half_unpaid" ? "unpaid_half"
        : fillPunchForm.action === "mark_full_unpaid" ? "unpaid_full" : "waive_excused";
      let requestedCheckinTime = null;
      let requestedCheckoutTime = null;
      if (fillPunchForm.missingType === "checkin") {
        requestedCheckinTime = toLocalIso(fillPunchForm.time);
      } else if (fillPunchForm.missingType === "checkout") {
        requestedCheckoutTime = toLocalIso(fillPunchForm.time);
      } else {
        if (!fillPunchForm.checkinTime || !/^\d{2}:\d{2}$/.test(fillPunchForm.checkinTime)) {
          setError("Enter check-in HH:MM (24h) for both-punch mode");
          setFillPunchBusy(false);
          return;
        }
        requestedCheckinTime = toLocalIso(fillPunchForm.checkinTime);
        requestedCheckoutTime = toLocalIso(fillPunchForm.time);
      }
      if (!requestedCheckinTime && fillPunchForm.missingType === "checkin") { setError("Invalid check-in HH:MM"); setFillPunchBusy(false); return; }
      if (!requestedCheckoutTime && fillPunchForm.missingType === "checkout") { setError("Invalid checkout HH:MM"); setFillPunchBusy(false); return; }
      if (!requestedCheckinTime && !requestedCheckoutTime) { setError("At least one punch time must be valid"); setFillPunchBusy(false); return; }
      const existingIn = !!(fillPunchForm.missingType === "checkout" && fillPunchRecord?.checkIn?.time);
      const inTs = requestedCheckinTime ? new Date(requestedCheckinTime).getTime() : (existingIn ? new Date(fillPunchRecord.checkIn.time).getTime() : null);
      const outTs = requestedCheckoutTime ? new Date(requestedCheckoutTime).getTime() : null;
      if (inTs != null && outTs != null && !(outTs > inTs)) {
        const fmt = (t) => new Date(t).toString();
        const msg = `Requested checkout (${fmt(outTs)}) must be AFTER check-in (${fmt(inTs)}). Verify HH:MM (24h).`;
        setError(msg); setFillPunchBusy(false); alert(`❌ ${msg}`); return;
      }
      const employeeName = `${fillPunchRecord.employee?.firstName || "Employee"} ${fillPunchRecord.employee?.lastName || ""}`.trim();
      if (canReviewCorrections) {
        const body = {
          requestedCheckoutTime,
          requestedCheckinTime,
          reason: fillPunchForm.reason.trim(),
          hrCompensationDecision: fillPunchForm.action === "waive_no_deduction" ? "waive_no_deduction" : "unpaid",
          finalPayMode: payMode,
          missingPunchType: fillPunchForm.missingType,
          ...(fillPunchRecord.isRosterPlaceholder ? {
            rosterEmployeeId: String(fillPunchRecord.employee?._id || fillPunchRecord.employee || ""),
            rosterDate: fillPunchRecord.date,
          } : {}),
        };
        await attendanceApi.hrOverrideCorrection(fillPunchRecord._id, body);
        setApprovalNotice({ decision: "approve", action: "punch override", employeeName });
      } else {
        await attendanceApi.requestCorrection(fillPunchRecord._id, {
          requestedCheckinTime,
          requestedCheckoutTime,
          reason: fillPunchForm.reason.trim(),
        });
      }
      setFillPunchOpen(false);
      setFillPunchRecord(null);
      const refreshed = canViewAllAttendance ? await attendanceApi.allHistory(month, year, canViewCompleteRoster) : await attendanceApi.history(month, year);
      if (Array.isArray(refreshed)) setRecords(refreshed);
      if (!canReviewCorrections) {
        const refreshedCorrections = await attendanceApi.corrections("mine");
        if (Array.isArray(refreshedCorrections)) setCorrections(refreshedCorrections);
        alert("✅ Missing punch request submitted. HR will review and approve it.");
      }
    } catch (err) {
      const msg = err.message || "Failed";
      setError(msg);
      alert(`❌ Fill Punch validation failed\n\n${msg}`);
    } finally {
      setFillPunchBusy(false);
    }
  };

  const openMissingDay = () => {
    const pad = (n) => String(n).padStart(2, "0");
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const dateIso = `${yesterday.getFullYear()}-${pad(yesterday.getMonth() + 1)}-${pad(yesterday.getDate())}`;
    setMissingDayForm({ date: dateIso, checkinTime: "09:15", checkoutTime: "18:31", reason: "" });
    setError("");
    setMissingDayOpen(true);
  };

  const submitMissingDay = async (event) => {
    event.preventDefault();
    if (!missingDayForm.date) { setError("Select the date you missed the punch"); return; }
    if (!/^\d{2}:\d{2}$/.test(missingDayForm.checkinTime) || !/^\d{2}:\d{2}$/.test(missingDayForm.checkoutTime)) {
      setError("Enter check-in and check-out as HH:MM (24h)");
      return;
    }
    if (!missingDayForm.reason.trim() || missingDayForm.reason.trim().length < 10) {
      setError("Please provide a detailed reason (min 10 characters)");
      return;
    }
    const toIso = (hhmm) => {
      const [h, m] = hhmm.split(":").map(Number);
      const dt = new Date(`${missingDayForm.date}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`);
      return Number.isNaN(dt.getTime()) ? null : dt.toISOString();
    };
    const requestedCheckinTime = toIso(missingDayForm.checkinTime);
    const requestedCheckoutTime = toIso(missingDayForm.checkoutTime);
    if (!requestedCheckinTime || !requestedCheckoutTime) { setError("Invalid punch time"); return; }
    if (!(new Date(requestedCheckoutTime).getTime() > new Date(requestedCheckinTime).getTime())) {
      setError("Check-out time must be after check-in time");
      return;
    }
    setMissingDayBusy(true);
    setError("");
    try {
      await attendanceApi.requestCorrectionByDate({
        date: missingDayForm.date,
        requestedCheckinTime,
        requestedCheckoutTime,
        reason: missingDayForm.reason.trim(),
      });
      setMissingDayOpen(false);
      const refreshedCorrections = await attendanceApi.corrections("mine");
      if (Array.isArray(refreshedCorrections)) setCorrections(refreshedCorrections);
      alert("✅ Missing day request submitted. HR will review and approve it.");
    } catch (err) {
      setError(err.message || "Failed to submit missing day request");
    } finally {
      setMissingDayBusy(false);
    }
  };

  const waiveMissingPunch = async (record) => {
    if (!canReviewCorrections) return;
    const ok = window.confirm(`Waive & mark 0 hours as excused without leave deduction for ${formatDate(record.date)}?`);
    if (!ok) return;
    try {
      await attendanceApi.hrOverrideCorrection(record._id, {
        requestedCheckoutTime: null,
        reason: "HR / Admin waived: no working hours recorded",
        hrCompensationDecision: "waive_no_deduction",
        finalPayMode: "waive_excused",
        ...(record.isRosterPlaceholder ? {
          rosterEmployeeId: String(record.employee?._id || record.employee || ""),
          rosterDate: record.date,
        } : {}),
      });
      const refreshed = await attendanceApi.allHistory(month, year, canViewCompleteRoster);
      if (Array.isArray(refreshed)) setRecords(refreshed);
    } catch (err) {
      const msg = err.message || "Failed to waive";
      setError(msg);
      alert(`❌ Waive failed\n\n${msg}`);
    }
  };

  const runAttendanceAudit = async (fromPage = "Attendance") => {
    if (auditBusy) return;
    setAuditBusy(true);
    try {
      const result = await attendanceApi.triggerAuditNow();
      const r = result?.data || {};
      alert(`✅ Audit Complete (${fromPage})\n\n` + [
        `Detected missing checkouts: ${r.detectedMissing ?? 0}`,
        `Justification alerts sent: ${r.alertsSent ?? 0}`,
        `Checkout reminders: ${r.reminders ?? 0}`,
        `Finalized expired: ${r.finalized ?? 0}`,
        `Escalations: ${r.escalations ?? 0}`,
        `Weekly shortfall mails: ${r.weeklyShortfallSent ?? 0}`,
      ].join("\n"));
    } catch (err) {
      alert(`❌ Audit failed: ${err.message || "Network"}`);
    } finally { setAuditBusy(false); }
  };

  useEffect(() => setRecordsPage(1), [month, year, employeeFilter]);
  useEffect(() => setMissingPunchPage(1), [attendanceLogTab, month, year, employeeFilter]);
  useEffect(() => { if ((recordsPage - 1) * 7 >= visibleRecords.length) setRecordsPage(Math.max(1, Math.ceil(visibleRecords.length / 7))); }, [visibleRecords.length, recordsPage]);
  useEffect(() => { if ((manualPage - 1) * 7 >= faceRequests.length) setManualPage(Math.max(1, Math.ceil(faceRequests.length / 7))); }, [faceRequests.length, manualPage]);
  return (
    <>
      <PageHeader
        title="Attendance"
        description={canViewAllAttendance ? "Monthly attendance, shift hours and punch details for all employees." : "Your monthly attendance, shift hours and daily punch details."}
        action={
          <div className="attendance-page-actions">
          <div className="month-control">
            <button
              onClick={previousMonth}
            >
              ‹
            </button>
            <span>
              {new Intl.DateTimeFormat("en", { month: "long" }).format(
                new Date(year, month - 1),
              )}{" "}
              {year}
            </span>
            <button
              onClick={nextMonth}
            >
              ›
            </button>
          </div>
          <div className="view-toggle-segmented" role="group" aria-label="Attendance view mode">
            <button type="button" className={weeksViewMode === "month" ? "active" : ""} onClick={() => setWeeksViewMode("month")}>Month view</button>
            <button type="button" className={weeksViewMode === "week" ? "active" : ""} onClick={() => setWeeksViewMode("week")}>Week view</button>
          </div>
          {canExport && <button className="secondary-button attendance-export-button" disabled={exporting} onClick={downloadExcel}>
            <Download size={15} /> {exporting ? "Preparing…" : "Download Excel"}
          </button>}
          {canReviewCorrections && (
            <button className="secondary-button" disabled={auditBusy} onClick={() => runAttendanceAudit("Attendance")} title="Detect missing punches + send justification emails now">
              <AlertTriangle size={14} /> {auditBusy ? "Running…" : "Run audit now"}
            </button>
          )}
          <button className="primary-button" onClick={()=>setArrangementOpen(true)}><MapPin size={15}/> Request work mode</button>
          </div>
        }
      />
      {approvalNotice && <div className={`attendance-decision-notice ${approvalNotice.decision}`} role="status"><span><Check size={20}/></span><div><strong>{approvalNotice.bulk?`${approvalNotice.count} manual attendance requests approved`:approvalNotice.decision==="approve"?"Attendance approved successfully":"Attendance request rejected"}</strong><p>{approvalNotice.bulk?`${approvalNotice.count} pending manual attendance requests were recorded successfully.${approvalNotice.failed?` ${approvalNotice.failed} requests could not be processed and were left pending.`:""} Employees have been notified in AT Connect and by email where available.`:`${approvalNotice.employeeName}&apos;s manual ${approvalNotice.action} was ${approvalNotice.decision==="approve"?"recorded successfully. The employee has been notified in AT Connect and an email has been sent.":"rejected. The employee has been notified in AT Connect and by email."}`}</p></div><button type="button" aria-label="Dismiss confirmation" onClick={()=>setApprovalNotice(null)}>×</button></div>}
      <div className="summary-strip">
        <div>
          <span>Present</span>
          <strong>{summary.present || 0}</strong>
        </div>
        <div>
          <span>Late</span>
          <strong>{summary.punctualityLate}</strong>
        </div>
        <div>
          <span>WFH</span>
          <strong>{summary.wfh || 0}</strong>
        </div>
        <div>
          <span>Total records</span>
          <strong>{records.length}</strong>
        </div>
      </div>
      {weeksViewMode === "week" && computedWeeklySummaries[currentWeekStartISO] && (() => {
        const ws = computedWeeklySummaries[currentWeekStartISO];
        const weekMeta = weeksInMonth.find((w) => w.weekStartISO === currentWeekStartISO);
        const shortfallTone = ws.shortfallExcessMinutes < 0 ? "shortfall" : ws.shortfallExcessMinutes > 0 ? "excess" : "ontarget";
        return (
          <section className="content-card weekly-kpi-strip-card">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Current week summary</p>
                <h2>{weekMeta?.label || "This week"}</h2>
              </div>
            </div>
            <div className="weekly-kpi-strip">
              <article>
                <span>Original target</span>
                <strong>{formatMinToHhmm(ws.originalScheduledMinutes)}</strong>
              </article>
              <article>
                <span>Full-day leave adj</span>
                <strong className={ws.fullDayLeaveAdjustmentMinutes > 0 ? "non-acceptable-value" : ""}>
                  {ws.fullDayLeaveAdjustmentMinutes > 0 ? "-" : ""}{formatMinToHhmm(ws.fullDayLeaveAdjustmentMinutes)}
                </strong>
              </article>
              <article>
                <span>Half-day leave adj</span>
                <strong className={ws.halfDayLeaveAdjustmentMinutes > 0 ? "non-acceptable-value" : ""}>
                  {ws.halfDayLeaveAdjustmentMinutes > 0 ? "-" : ""}{formatMinToHhmm(ws.halfDayLeaveAdjustmentMinutes)}
                </strong>
              </article>
              <article>
                <span>Adjusted target</span>
                <strong>{formatMinToHhmm(ws.adjustedTargetMinutes)}</strong>
              </article>
              <article>
                <span>Approved hours</span>
                <strong>{formatMinToHhmm(ws.approvedWorkingMinutes)}</strong>
              </article>
              <article>
                <span>Shortfall / Excess</span>
                <strong className={`kpi-tone-${shortfallTone}`}>
                  {ws.shortfallExcessMinutes < 0
                    ? `Shortfall ${formatMinToHhmm(Math.abs(ws.shortfallExcessMinutes))}`
                    : ws.shortfallExcessMinutes > 0
                    ? `Excess +${formatMinToHhmm(ws.shortfallExcessMinutes).replace("-", "")}`
                    : "On target"}
                </strong>
              </article>
              <article>
                <span>Pending exceptions</span>
                <strong className={ws.pendingExceptionsCount > 0 ? "muted-value" : ""}>{ws.pendingExceptionsCount}</strong>
              </article>
              <article>
                <span>Compliance</span>
                <strong>
                  <StatusBadge status={ws.complianceTone} label={ws.complianceStatusText} />
                </strong>
              </article>
            </div>
          </section>
        );
      })()}
      {canReviewArrangements && <div className={`work-approval-banner ${pendingArrangements.length ? "has-pending" : ""}`}>
        <div><span>Work-mode approval queue</span><strong>{pendingArrangements.length ? `${pendingArrangements.length} request${pendingArrangements.length === 1 ? "" : "s"} waiting for review` : "No pending work-mode requests"}</strong><small>Review work-from-home, client-location and field-visit requests.</small></div>
        <button className="secondary-button" onClick={()=>document.getElementById("work-mode-approvals")?.scrollIntoView({behavior:"smooth",block:"start"})}>Review requests <ArrowRight size={15}/></button>
      </div>}
      {weeksViewMode === "week" && !loading && !error && (
        <section className="content-card weekly-summary-table-card">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Weekly report</p>
              <h2>Weekly attendance summary — {new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(year, month - 1))}</h2>
            </div>
          </div>
          <div className="data-table-wrap">
            <table className="data-table weekly-summary-table">
              <thead>
                <tr>
                  <th>Week</th>
                  <th>Original target</th>
                  <th>Full-day leave adj</th>
                  <th>Half-day leave adj</th>
                  <th>Adjusted target</th>
                  <th>Approved hours</th>
                  <th>Shortfall / Excess</th>
                  <th>Pending exceptions</th>
                  <th>Compliance</th>
                </tr>
              </thead>
              <tbody>
                {weeksInMonth.map(({ weekStartISO, label }) => {
                  const ws = computedWeeklySummaries[weekStartISO] || {};
                  const shortfallVal = Number(ws.shortfallExcessMinutes) || 0;
                  const shortfallCell = shortfallVal < 0
                    ? <td className="weekly-cell shortfall-cell"><strong className="non-acceptable-value">Shortfall {formatMinToHhmm(Math.abs(shortfallVal))}</strong></td>
                    : shortfallVal > 0
                    ? <td className="weekly-cell excess-cell"><strong className="acceptable-value">Excess +{formatMinToHhmm(shortfallVal).replace("-", "")}</strong></td>
                    : <td className="weekly-cell ontarget-cell"><strong>On target</strong></td>;
                  return (
                    <tr key={weekStartISO}>
                      <td><strong>{label}</strong></td>
                      <td>{formatMinToHhmm(ws.originalScheduledMinutes)}</td>
                      <td>{ws.fullDayLeaveAdjustmentMinutes > 0 ? `-${formatMinToHhmm(Math.abs(ws.fullDayLeaveAdjustmentMinutes))}` : formatMinToHhmm(0)}</td>
                      <td>{ws.halfDayLeaveAdjustmentMinutes > 0 ? `-${formatMinToHhmm(ws.halfDayLeaveAdjustmentMinutes)}` : formatMinToHhmm(0)}</td>
                      <td><strong>{formatMinToHhmm(ws.adjustedTargetMinutes)}</strong></td>
                      <td>{formatMinToHhmm(ws.approvedWorkingMinutes)}</td>
                      {shortfallCell}
                      <td>{ws.pendingExceptionsCount > 0 ? <strong className="muted-value">{ws.pendingExceptionsCount}</strong> : ws.pendingExceptionsCount ?? 0}</td>
                      <td>{ws.complianceStatusText ? <StatusBadge status={ws.complianceTone || "approved"} label={ws.complianceStatusText} /> : <span>—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
          <section className="content-card attendance-log-card">
            <div className="section-heading attendance-log-heading">
              <div className="attendance-log-heading-main">
                <p className="eyebrow">Attendance log</p>
                <div className="attendance-log-toolbar">
                  <h2>{weeksViewMode === "week" ? "Weekly daily records" : "Daily records"}</h2>
                  {!canReviewCorrections && (
                    <button type="button" className="correction-button correction-button-fill" onClick={openMissingDay} title="Forgot both punches? Request a missing attendance day">
                      <Plus size={14} /> Report missing day
                    </button>
                  )}
                  {canReviewCorrections && (
                    <div className="attendance-log-tabs" role="tablist" aria-label="Attendance log tabs">
                      <button
                        type="button"
                        role="tab"
                        aria-selected={attendanceLogTab==="daily"}
                        className={attendanceLogTab==="daily"?"active":""}
                        onClick={()=>setAttendanceLogTab("daily")}
                      >
                        <span>Daily records</span>
                      </button>
                      <button
                        type="button"
                        role="tab"
                        aria-selected={attendanceLogTab==="missing"}
                        className={attendanceLogTab==="missing"?"active":""}
                        onClick={()=>setAttendanceLogTab("missing")}
                      >
                        <span>Missing punches</span>
                        {missingPunchRecords.length > 0 && (
                          <strong className="attendance-log-tab-count">{missingPunchRecords.length}</strong>
                        )}
                      </button>
                    </div>
                  )}
                </div>
                <p className="attendance-log-subtitle">
                  {attendanceLogTab === "daily"
                    ? "Review punch timings, proof photos, attendance status, and correction actions in one place."
                    : "Review incomplete records quickly and take fill-punch or waive actions without leaving this screen."}
                </p>
                <div className="attendance-log-meta">
                  <span className="attendance-log-meta-pill">
                    {(attendanceLogTab === "daily" ? visibleRecords.length : missingPunchRecords.length).toLocaleString()}{" "}
                    {attendanceLogTab === "daily" ? "records" : "records need review"}
                  </span>
                  <span className="attendance-log-meta-pill soft">
                    {weeksViewMode === "week" ? "Week-aligned attendance view" : "Month-aligned attendance view"}
                  </span>
                </div>
              </div>
              {canViewCompleteRoster && attendanceLogTab==="daily" && (
                <label className="attendance-employee-filter">
                  <Search size={15}/>
                  <input value={employeeFilter} onChange={event=>setEmployeeFilter(event.target.value)} placeholder="Filter by employee name or ID" aria-label="Filter attendance by employee"/>
                  {employeeFilter&&<button type="button" onClick={()=>setEmployeeFilter("")} aria-label="Clear employee filter"><X size={14}/></button>}
                </label>
              )}
        </div>
        {loading ? (
          <StateMessage>Loading attendance…</StateMessage>
        ) : error ? (
          <StateMessage error>{error}</StateMessage>
        ) : (attendanceLogTab==="daily" ? visibleRecords : missingPunchRecords).length === 0 ? (
          <StateMessage>{attendanceLogTab==="daily" ? (employeeFilter ? "No employees match this filter." : "No attendance records for this month.") : "🎉 All punches present! No missing checkin/checkout records for the current filter."}</StateMessage>
        ) : attendanceLogTab === "daily" ? (
              <div className="data-table-wrap attendance-table-wrap">
                <table className="data-table attendance-log-table">
              <thead>
                <tr>
                  {canViewAllAttendance && <th>Employee</th>}
                  <th>Date</th>
                  <th>Shift</th>
                  <th>First in</th>
                  <th>Last out</th>
                  <th>Proof</th>
                  <th>Hours</th>
                  <th>Attendance</th>
                  <th>Punctuality</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pagedRecords.map((item) => (
                  <tr key={item._id}>
                    {canViewAllAttendance && <td className="attendance-employee-cell"><strong>{item.employee ? `${item.employee.firstName || ""} ${item.employee.lastName || ""}`.trim() : "Deleted employee"}</strong>{item.employee?.employeeCode && <small>{item.employee.employeeCode}</small>}</td>}
                    <td>
                      <strong>{formatDate(item.date)}</strong>
                    </td>
                    <td>{item.shift?.name || item.employee?.shift?.name || "General shift"}</td>
                    <td>{formatTime(item.checkIn?.time)}</td>
                    <td>{formatTime(item.checkOut?.time)}</td>
                    <td>
                      <div className="proof-thumbnails">
                        {item.checkIn?.photo && (
                          <button
                            title="View check-in photo"
                            onClick={() =>
                              setViewingPhoto({
                                src: item.checkIn.photo,
                                label: `Check-in · ${formatTime(item.checkIn.time)}`,
                              })
                            }
                          >
                            <img
                              src={item.checkIn.photo}
                              alt="Check-in proof"
                            />
                          </button>
                        )}
                        {item.checkOut?.photo && (
                          <button
                            title="View check-out photo"
                            onClick={() =>
                              setViewingPhoto({
                                src: item.checkOut.photo,
                                label: `Check-out · ${formatTime(item.checkOut.time)}`,
                              })
                            }
                          >
                            <img
                              src={item.checkOut.photo}
                              alt="Check-out proof"
                            />
                          </button>
                        )}
                        {!item.checkIn?.photo && <span>—</span>}
                      </div>
                    </td>
                    <td>
                      {Math.floor(item.workingMinutes / 60)}h{" "}
                      {item.workingMinutes % 60}m
                    </td>
                    <td>
                      {renderAttendanceStatus(item)}
                    </td>
                    <td>{punctualityFor(item) ? <StatusBadge status={punctualityFor(item)} label={punctualityLabel(item)} /> : <span>—</span>}</td>
                    <td>
                      <div className="attendance-row-actions">
                        {!item.isRosterPlaceholder && <button className="table-action" onClick={() => setSelected(item)}>View</button>}
                        {shouldShowCorrectCheckoutButton(item, canReviewCorrections, pendingCorrectionIds) && (
                          <button className="correction-button" onClick={() => openCorrection(item)}>Correct checkout</button>
                        )}
                        {!canViewAllAttendance && (!item.checkIn?.time || !item.checkOut?.time) && !pendingCorrectionIds.has(String(item._id)) && (
                          <button className="correction-button correction-button-fill" onClick={() => openFillPunch(item)}>Request fill punch</button>
                        )}
                        {shouldShowViewRequestLink(item) && (
                              <button className="correction-button correction-button-muted" disabled>
                            View request
                          </button>
                        )}
                        {canReviewCorrections && shouldHideEmployeeButton(item) && item.status === "missing_checkout" && (
                              <button className="correction-button correction-button-danger">
                            Override deadline
                          </button>
                        )}
                        {pendingCorrectionIds.has(String(item._id)) && <StatusBadge status="pending" />}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={recordsPage} totalItems={visibleRecords.length} pageSize={7} onChange={setRecordsPage} />
          </div>
        ) : (
          /* ==================== Missing Punches Tab ==================== */
              <div className="data-table-wrap attendance-table-wrap">
                <table className="data-table attendance-log-table">
              <thead>
                <tr>
                  {canViewAllAttendance && <th>Employee</th>}
                  <th>Date</th>
                  <th>Shift</th>
                  <th>Missing</th>
                  <th>First in</th>
                  <th>Last out</th>
                  <th>Hours</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedMissingPunches.map((item) => {
                  const missIn = !item.checkIn?.time;
                  const missOut = !item.checkOut?.time;
                  const label = (missIn && missOut) ? "Both punches" : missIn ? "Check-in" : "Checkout";
                  const tone = (missIn && missOut) ? "shortfall" : missIn ? "rejected" : "pending";
                  return (
                  <tr key={item._id}>
                    {canViewAllAttendance && <td className="attendance-employee-cell"><strong>{item.employee ? `${item.employee.firstName || ""} ${item.employee.lastName || ""}`.trim() : "Deleted employee"}</strong>{item.employee?.employeeCode && <small>{item.employee.employeeCode}</small>}</td>}
                    <td><strong>{formatDate(item.date)}</strong></td>
                    <td>{item.shift?.name || item.employee?.shift?.name || "General shift"}</td>
                    <td><StatusBadge status={tone} label={label} /></td>
                    <td>{formatTime(item.checkIn?.time) || <span style={{color:"#b91c1c"}}>—</span>}</td>
                    <td>{formatTime(item.checkOut?.time) || <span style={{color:"#b91c1c"}}>—</span>}</td>
                    <td>{Math.floor(item.workingMinutes/60)}h {item.workingMinutes%60}m</td>
                    <td>{renderAttendanceStatus(item)}</td>
                    <td>
                          <div className="attendance-row-actions attendance-row-actions-tight">
                            <button className="correction-button correction-button-fill" onClick={() => openFillPunch(item)} disabled={pendingCorrectionIds.has(String(item._id))}>{canReviewCorrections ? "Fill punch" : "Request fill punch"}</button>
                            {canReviewCorrections && <button className="table-action table-action-danger" onClick={() => waiveMissingPunch(item)} title="Waive: excuse 0h completed, no leave deduction">Waive · 0h</button>}
                        <button className="table-action" onClick={() => setSelected(item)}>View</button>
                      </div>
                    </td>
                  </tr>);
                })}
              </tbody>
            </table>
            <Pagination page={missingPunchPage} totalItems={missingPunchRecords.length} pageSize={missingPunchPageSize} onChange={setMissingPunchPage} />
          </div>
        )}
      </section>
      {(faceRequests.length > 0 || canReviewFaceRequests) && (
        <section className="content-card attendance-corrections-card" id="face-checkin-approvals">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Biometric attendance exceptions</p>
              <h2>{canReviewFaceRequests ? `Manual attendance approvals${pendingFaceRequests.length ? ` (${pendingFaceRequests.length})` : ""}` : "My manual attendance requests"}</h2>
            </div>
                {canReviewFaceRequests && pendingFaceRequests.length > 1 && (
                  <div className="section-heading-actions">
                    <button className="approve-button" type="button" disabled={correctionBusy} onClick={approveAllFaceRequests}>
                      <Check size={13} /> {correctionBusy ? "Approving..." : `Approve all (${pendingFaceRequests.length})`}
                    </button>
                  </div>
                )}
          </div>
          {faceRequests.length === 0 ? <StateMessage>No manual attendance requests.</StateMessage> : (
            <div className="attendance-correction-list face-request-list">
              {pagedFaceRequests.map((request) => (
                <article key={request._id}>
                  <span className="approval-avatar face-request-photo" title={request.biometricAttempt?.photoAvailable ? "Private proof available" : "No proof photo attached"}>
                    <ShieldCheck size={18} />
                  </span>
                  <div>
                    <strong>{request.employee?.firstName ? `${request.employee.firstName} ${request.employee.lastName || ""}` : "My attendance request"} · {request.action?.replace('_','-')}</strong>
                    <span>{formatDate(request.requestedAt || request.attemptedAt)} · Requested {formatTime(request.requestedAt || request.attemptedAt)} · Match {Math.round((request.faceMatchScore || 0) * 100)}%</span>
                    <p>{request.reasonLabel || request.reason}{request.remarks ? ` — ${request.remarks}` : ''} · {request.locationVerified?'Location verified':'Location exception'} · {request.riskLevel || 'normal'} risk</p>
                    {request.reviewNote && <small>Review note: {request.reviewNote}</small>}
                    {request.biometricAttempt?.photoAvailable && <button type="button" className="manual-proof-button" disabled={proofLoadingId === request._id} onClick={() => viewManualProof(request)}>
                      <Camera size={13} /> {proofLoadingId === request._id ? "Loading photo…" : "View photo"}
                    </button>}
                  </div>
                  <StatusBadge status={request.status} />
                  {canReviewFaceRequests && request.status === "pending" && <div className="correction-review-actions">
                    <button className="reject-button" disabled={correctionBusy} onClick={() => reviewFaceRequest(request, "reject")}>Reject</button>
                    <button className="approve-button" disabled={correctionBusy} onClick={() => reviewFaceRequest(request, "approve")}><Check size={13} /> Approve {request.action?.replace('_','-')}</button>
                  </div>}
                </article>
              ))}
              <Pagination page={manualPage} totalItems={faceRequests.length} pageSize={7} onChange={setManualPage} />
            </div>
          )}
        </section>
      )}
      <section className="content-card work-arrangements-card" id="work-mode-approvals">
        <div className="section-heading">
          <div><p className="eyebrow">Flexible attendance</p><h2>{canReviewArrangements ? "Work-mode approvals" : "My work-mode requests"}</h2></div>
          <button className="secondary-button" onClick={()=>setArrangementOpen(true)}><Plus size={15}/> New request</button>
        </div>
        {orderedArrangements.length===0?<StateMessage>No work-from-home, client-location, or field-visit requests yet.</StateMessage>:<div className="attendance-correction-list work-arrangement-list">{orderedArrangements.map(request=><article key={request._id}>
          <div><strong>{request.employee?.firstName?`${request.employee.firstName} ${request.employee.lastName||""}`:"My request"} · {request.type.replaceAll("_"," ")}</strong><span>{formatDate(request.startDate)} to {formatDate(request.endDate)} · {request.startTime}–{request.endTime}</span><p>{request.reason}{request.clientName?` · ${request.clientName}`:""}</p></div>
          <StatusBadge status={request.status}/>
          {canReviewArrangements&&request.status==="pending"&&<div className="correction-review-actions"><button className="reject-button" disabled={arrangementBusy} onClick={()=>reviewArrangement(request,"reject")}>Reject</button><button className="approve-button" disabled={arrangementBusy} onClick={()=>reviewArrangement(request,"approve")}><Check size={13}/> Approve</button></div>}
        </article>)}</div>}
      </section>
      {corrections.length > 0 && (
        <section className="content-card attendance-corrections-card">
          <div className="section-heading">
            <div><p className="eyebrow">Attendance corrections</p><h2>{canReviewCorrections ? "Correction approvals" : "My correction requests"}</h2></div>
          </div>
          <div className="attendance-correction-list">
            {corrections.map((request) => (
              <article key={request._id}>
                <div>
                  <strong>{request.employee?.firstName ? `${request.employee.firstName} ${request.employee.lastName || ""}` : "My attendance"}</strong>
                  <span>{formatDate(request.attendance?.date || request.date)} · {request.requestedCheckinTime ? `In ${formatTime(request.requestedCheckinTime)}` : ""}{request.requestedCheckinTime && request.requestedCheckoutTime ? " · " : ""}{request.requestedCheckoutTime ? `Out ${formatTime(request.requestedCheckoutTime)}` : ""}</span>
                  <p>{request.reason}</p>
                </div>
                <StatusBadge status={request.status} />
                {canReviewCorrections && request.status === "pending" && <div className="correction-review-actions">
                  <button className="reject-button" disabled={correctionBusy} onClick={() => reviewCorrection(request, "reject")}>Reject</button>
                  <button className="approve-button" disabled={correctionBusy} onClick={() => reviewCorrection(request, "approve")}><Check size={13} /> Approve</button>
                </div>}
              </article>
            ))}
          </div>
        </section>
      )}
      {selected && (
        <AttendanceDetailDrawer
          record={selected}
          close={() => setSelected(null)}
          viewPhoto={setViewingPhoto}
        />
      )}{" "}
      {viewingPhoto && (
        <PhotoViewer photo={viewingPhoto} close={() => { if (viewingPhoto.objectUrl) URL.revokeObjectURL(viewingPhoto.src); setViewingPhoto(null); }} />
      )}
      {arrangementOpen&&<div className="drawer-layer"><button className="drawer-backdrop" onClick={()=>setArrangementOpen(false)}/><aside className="form-drawer work-arrangement-drawer"><div className="drawer-heading"><div><p className="eyebrow">Flexible attendance</p><h2>Request a work mode</h2></div><button aria-label="Close work mode request" onClick={()=>setArrangementOpen(false)}><X size={20}/></button></div><form onSubmit={submitArrangement}><div className="work-arrangement-form-body">
        <label>Work mode *<select value={arrangementForm.type} onChange={e=>setArrangementForm({...arrangementForm,type:e.target.value})}><option value="wfh">Work from home</option><option value="client_location">Client location</option><option value="field_visit">Field visit / travelling</option></select></label>
        <div className="form-row"><label>From date *<input required type="date" value={arrangementForm.startDate} onChange={e=>setArrangementForm({...arrangementForm,startDate:e.target.value})}/></label><label>To date *<input required type="date" min={arrangementForm.startDate} value={arrangementForm.endDate} onChange={e=>setArrangementForm({...arrangementForm,endDate:e.target.value})}/></label></div>
        <div className="form-row"><label>Allowed from *<input required type="time" value={arrangementForm.startTime} onChange={e=>setArrangementForm({...arrangementForm,startTime:e.target.value})}/></label><label>Allowed until *<input required type="time" value={arrangementForm.endTime} onChange={e=>setArrangementForm({...arrangementForm,endTime:e.target.value})}/></label></div>
        {arrangementForm.type!=="wfh"&&<><label>Client / visit name *<input required value={arrangementForm.clientName} onChange={e=>setArrangementForm({...arrangementForm,clientName:e.target.value})} placeholder="Client or destination name"/></label><label>Destination address<input value={arrangementForm.destination.address} onChange={e=>setArrangementForm({...arrangementForm,destination:{...arrangementForm.destination,address:e.target.value}})} placeholder="Visit address"/></label></>}
        <button type="button" className="secondary-button location-capture-button" disabled={arrangementBusy} onClick={captureDestination}><MapPin size={15}/> {arrangementForm.destination.latitude?`Current location saved: ${arrangementForm.destination.latitude}, ${arrangementForm.destination.longitude}`:arrangementForm.type==="wfh"?"Use my current location for WFH":"Use my current location as destination"}</button>
        <label>Approved location radius (metres)<input required type="number" min="25" max="10000" value={arrangementForm.destination.allowedRadiusMeters} onChange={e=>setArrangementForm({...arrangementForm,destination:{...arrangementForm.destination,allowedRadiusMeters:e.target.value}})}/></label>
        <label>Reason *<textarea required minLength="10" maxLength="1000" rows="5" value={arrangementForm.reason} onChange={e=>setArrangementForm({...arrangementForm,reason:e.target.value})} placeholder="Explain why this work arrangement is required"/></label>
        <div className="arrangement-policy-note"><ShieldCheck size={17}/><span>Attendance is enabled only after approval. GPS, live face verification, and the enrolled identity match remain mandatory.</span></div></div>
        <div className="drawer-actions"><button type="button" className="secondary-button" onClick={()=>setArrangementOpen(false)}>Cancel</button><button className="primary-button" disabled={arrangementBusy}>{arrangementBusy?"Submitting…":"Send for approval"}</button></div>
      </form></aside></div>}
      {correctionRecord && (
        <div className="drawer-layer">
          <button className="drawer-backdrop" onClick={() => setCorrectionRecord(null)} />
          <aside className="form-drawer attendance-correction-drawer">
            <div className="drawer-heading">
              <div><p className="eyebrow">Missing checkout</p><h2>Request attendance correction</h2></div>
              <button onClick={() => setCorrectionRecord(null)}><X size={20} /></button>
            </div>
            <form onSubmit={submitCorrection}>
              <div className="auto-checkout-note"><Clock3 size={17} /><div><strong>System Auto Checkout</strong><span>The record was closed at the configured shift end because no checkout was received.</span></div></div>
              <label>Actual checkout date and time *<input required type="datetime-local" value={correctionForm.requestedCheckoutTime} onChange={(e) => setCorrectionForm({ ...correctionForm, requestedCheckoutTime: e.target.value })} /></label>
              <label>Correction reason *<textarea required minLength="10" maxLength="1000" rows="5" value={correctionForm.reason} onChange={(e) => setCorrectionForm({ ...correctionForm, reason: e.target.value })} placeholder="Explain why checkout was missed and confirm the actual checkout time" /></label>
              <div className="drawer-actions"><button type="button" className="secondary-button" onClick={() => setCorrectionRecord(null)}>Cancel</button><button className="primary-button" disabled={correctionBusy}>{correctionBusy ? "Submitting…" : "Send correction request"}</button></div>
            </form>
          </aside>
        </div>
      )}
      {fillPunchOpen && fillPunchRecord && (
        <div className="drawer-layer leave-modal-layer" role="dialog" aria-modal="true" aria-label="Fill missing punch">
          <button className="drawer-backdrop" onClick={() => setFillPunchOpen(false)} />
          <aside className="form-drawer leave-modal-card">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">{canReviewCorrections ? "HR / Admin override" : "Employee request"}</p>
                <h2>{canReviewCorrections ? "Fill missing punch" : "Request missing punch"} — {formatDate(fillPunchRecord.date)}</h2>
                <small style={{color:"#475569"}}>
                  {fillPunchRecord.employee ? `${fillPunchRecord.employee.firstName || ""} ${fillPunchRecord.employee.lastName || ""}`.trim() : "Employee"}
                  {fillPunchRecord.employee?.employeeCode ? ` · ${fillPunchRecord.employee.employeeCode}` : ""}
                </small>
              </div>
              <button aria-label="Close" onClick={() => setFillPunchOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={submitFillPunch}>
              {canReviewCorrections ? (
                <div className="leave-policy-note" style={{background:"#ecfdf5",borderColor:"#a7f3d0",color:"#064e3b"}}>
                  <ShieldCheck size={17}/>
                  <div>
                    <strong>Auto-approved override</strong>
                    <span>Applying here immediately updates the attendance record — no 2-step approval. Employee is notified in app + email.</span>
                  </div>
                </div>
              ) : (
                <div className="leave-policy-note" style={{background:"#eff6ff",borderColor:"#bfdbfe",color:"#1e3a8a"}}>
                  <ShieldCheck size={17}/>
                  <div>
                    <strong>Sent to HR for approval</strong>
                    <span>Your requested punch time(s) will be reviewed by HR. The record updates only after approval, and you are notified in app + email.</span>
                  </div>
                </div>
              )}
              <label>Missing punch type *
                {canReviewCorrections ? (
                  <select value={fillPunchForm.missingType} onChange={e=>setFillPunchForm({...fillPunchForm,missingType:e.target.value})}>
                    <option value="checkout">Missing Checkout (user checked-in, no checkout)</option>
                    <option value="checkin">Missing Check-in (no check-in received)</option>
                    <option value="both">Both (no punches for entire day)</option>
                  </select>
                ) : (
                  <input readOnly value={fillPunchForm.missingType === "both" ? "Both punches" : fillPunchForm.missingType === "checkin" ? "Missing Check-in" : "Missing Checkout"} />
                )}
              </label>
              <div className="form-row">
                {fillPunchForm.missingType === "both" ? (
                  <>
                    <label>Check-in time (HH:MM 24h) *
                      <input required type="time" value={fillPunchForm.checkinTime} onChange={e=>setFillPunchForm(prev=>({...prev, checkinTime: e.target.value}))} aria-label="Proposed check-in HH:MM"/>
                    </label>
                    <label>Check-out time (HH:MM 24h) *
                      <input required type="time" value={fillPunchForm.time} onChange={e=>setFillPunchForm(prev=>({...prev, time: e.target.value}))} aria-label="Proposed check-out HH:MM"/>
                    </label>
                  </>
                ) : (
                  <label>Proposed {fillPunchForm.missingType === "checkin" ? "Check-in" : "Checkout"} time (HH:MM 24h) *
                    <input required type="time" value={fillPunchForm.time} onChange={e=>setFillPunchForm({...fillPunchForm,time:e.target.value})} aria-label={`Proposed ${fillPunchForm.missingType} HH:MM`}/>
                  </label>
                )}
              </div>
              <label>Reason / justification notes *<textarea required minLength={canReviewCorrections ? "6" : "10"} maxLength="1000" rows="4" value={fillPunchForm.reason} onChange={e=>setFillPunchForm({...fillPunchForm,reason:e.target.value})} placeholder="e.g. CCTV confirms employee stayed until 18:31, forgot punch, manager approved via WhatsApp"/></label>
              {canReviewCorrections && (
              <fieldset style={{border:"1px solid #e2e8f0",borderRadius:12,padding:"14px 18px 18px",margin:"10px 0"}}>
                <legend style={{padding:"0 8px",color:"#0f172a",fontWeight:600}}>Compensation / Deduction</legend>
                <div style={{display:"flex",flexDirection:"column",gap:12}}>
                  <label style={{display:"flex",gap:10,alignItems:"flex-start",fontWeight:500,color:"#065f46",cursor:"pointer"}}>
                    <input type="radio" checked={fillPunchForm.action === "waive_no_deduction"} onChange={()=>setFillPunchForm({...fillPunchForm,action:"waive_no_deduction"})}/>
                    <div>
                      <strong>Waive · Mark as excused (no leave deduction)</strong>
                      <div style={{fontSize:13,color:"#475569",fontWeight:400}}>Use when employee's reason is justified (forgot, system glitch etc.) — hours based on filled punch count normally.</div>
                    </div>
                  </label>
                  <label style={{display:"flex",gap:10,alignItems:"flex-start",fontWeight:500,color:"#9a3412",cursor:"pointer"}}>
                    <input type="radio" checked={fillPunchForm.action === "mark_half_unpaid"} onChange={()=>setFillPunchForm({...fillPunchForm,action:"mark_half_unpaid"})}/>
                    <div><strong>Mark as ½ day unpaid</strong><div style={{fontSize:13,color:"#475569",fontWeight:400}}>0.5 day deducted from unpaid attendance — 4h15m target used.</div></div>
                  </label>
                  <label style={{display:"flex",gap:10,alignItems:"flex-start",fontWeight:500,color:"#991b1b",cursor:"pointer"}}>
                    <input type="radio" checked={fillPunchForm.action === "mark_full_unpaid"} onChange={()=>setFillPunchForm({...fillPunchForm,action:"mark_full_unpaid"})}/>
                    <div><strong>Mark as full day unpaid</strong><div style={{fontSize:13,color:"#475569",fontWeight:400}}>Entire day 0h counted + full day unpaid deduction recorded.</div></div>
                  </label>
                </div>
              </fieldset>
              )}
              <div className="drawer-actions">
                <button type="button" className="secondary-button" onClick={()=>setFillPunchOpen(false)} disabled={fillPunchBusy}>Cancel</button>
                <button className="primary-button" type="submit" disabled={fillPunchBusy}>
                  <Check size={14}/> {fillPunchBusy ? (canReviewCorrections ? "Applying…" : "Submitting…") : (canReviewCorrections ? "Apply & auto-approve" : "Send request to HR")}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
      {missingDayOpen && (
        <div className="drawer-layer leave-modal-layer" role="dialog" aria-modal="true" aria-label="Report missing day">
          <button className="drawer-backdrop" onClick={() => setMissingDayOpen(false)} />
          <aside className="form-drawer leave-modal-card">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">Employee request</p>
                <h2>Report a missing day</h2>
                <small style={{ color: "#475569" }}>No attendance record exists for the day you missed both punches.</small>
              </div>
              <button aria-label="Close" onClick={() => setMissingDayOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={submitMissingDay}>
              <div className="leave-policy-note" style={{ background: "#eff6ff", borderColor: "#bfdbfe", color: "#1e3a8a" }}>
                <ShieldCheck size={17} />
                <div>
                  <strong>Sent to HR for approval</strong>
                  <span>Enter the date and the check-in / check-out times you actually worked. A record is created only after HR approves.</span>
                </div>
              </div>
              <label>Date you missed both punches *
                <input required type="date" max={new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10)} value={missingDayForm.date} onChange={e => setMissingDayForm({ ...missingDayForm, date: e.target.value })} />
              </label>
              <div className="form-row">
                <label>Check-in time (HH:MM 24h) *
                  <input required type="time" value={missingDayForm.checkinTime} onChange={e => setMissingDayForm({ ...missingDayForm, checkinTime: e.target.value })} aria-label="Proposed check-in HH:MM" />
                </label>
                <label>Check-out time (HH:MM 24h) *
                  <input required type="time" value={missingDayForm.checkoutTime} onChange={e => setMissingDayForm({ ...missingDayForm, checkoutTime: e.target.value })} aria-label="Proposed check-out HH:MM" />
                </label>
              </div>
              <label>Reason / justification notes *<textarea required minLength="10" maxLength="1000" rows="4" value={missingDayForm.reason} onChange={e => setMissingDayForm({ ...missingDayForm, reason: e.target.value })} placeholder="e.g. Was on client site the whole day and forgot to punch in/out; manager can confirm" /></label>
              <div className="drawer-actions">
                <button type="button" className="secondary-button" onClick={() => setMissingDayOpen(false)} disabled={missingDayBusy}>Cancel</button>
                <button className="primary-button" type="submit" disabled={missingDayBusy}>
                  <Check size={14} /> {missingDayBusy ? "Submitting…" : "Send request to HR"}
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}

function AttendanceDetailDrawer({ record, close, viewPhoto }) {
  const location =
    record.checkIn?.latitude != null
      ? `${record.checkIn.latitude.toFixed(6)}, ${record.checkIn.longitude.toFixed(6)}`
      : "Not captured";
  const missing = record?.missingCheckout || {};
  const justificationStatus = missing.justificationStatus || "";
  const exceptionStatus = record.exceptionStatus || "";
  const deadlineTs = missing.deadline ? new Date(missing.deadline).getTime() : null;
  const nowTs = Date.now();
  const remainingDays = deadlineTs && nowTs < deadlineTs
    ? Math.ceil((deadlineTs - nowTs) / (1000 * 60 * 60 * 24))
    : null;
  const reviewNote = missing.reviewNote || record.reviewNote || "";
  const reviewAction = missing.reviewAction || "";
  const leaveRequestId = missing.leaveRequestId || record.leaveRequestId || "";
  const hasExceptionDetails = justificationStatus || exceptionStatus || missing.deadline || missing.alertSentAt || reviewNote || reviewAction || leaveRequestId;
  return (
    <div className="drawer-layer">
      <button className="drawer-backdrop" onClick={close} />
      <aside className="attendance-detail-drawer">
        <div className="drawer-heading">
          <div>
            <p className="eyebrow">Attendance details</p>
            <h2>{formatDate(record.date)}</h2>
          </div>
          <button onClick={close}>
            <X size={20} />
          </button>
        </div>
        <div className="attendance-detail-status">
          {renderAttendanceStatus(record)}
          {punctualityFor(record) && <StatusBadge status={punctualityFor(record)} label={punctualityLabel(record, true)} />}
          <span style={{ marginTop: 6 }}>{record.checkOut?.source === "system_auto" ? "System Auto Checkout · Configured shift end" : record.checkOut?.source === "hr_correction" ? "HR-approved corrected checkout" : "General shift · 10:00 AM – 6:30 PM"}</span>
        </div>
        <div className="attendance-time-grid">
          <div>
            <span>Check in</span>
            <strong>{formatTime(record.checkIn?.time)}</strong>
          </div>
          <div>
            <span>Check out</span>
            <strong>{formatTime(record.checkOut?.time)}</strong>
          </div>
          <div>
            <span>Effective hours</span>
            <strong>
              {Math.floor(record.workingMinutes / 60)}h{" "}
              {record.workingMinutes % 60}m
            </strong>
          </div>
          <div>
            <span>Location</span>
            <strong>
              {record.locationVerified ? "Verified" : "Unverified"}
            </strong>
          </div>
        </div>
        {hasExceptionDetails && (
          <section className="attendance-exception-detail-card">
            <p className="eyebrow">Exception details</p>
            <div className="attendance-detail-field-grid">
              <div>
                <span>Exception status</span>
                <strong>{exceptionStatus || "—"}</strong>
              </div>
              <div>
                <span>Justification status</span>
                <strong>{capitalize(justificationStatus.replaceAll("_", " ")) || "—"}</strong>
              </div>
              <div>
                <span>Deadline</span>
                <strong>
                  {missing.deadline
                    ? `${formatDate(missing.deadline)}${remainingDays ? ` · ${remainingDays} day${remainingDays === 1 ? "" : "s"} left` : nowTs >= deadlineTs ? " · Expired" : ""}`
                    : "—"}
                </strong>
              </div>
              <div>
                <span>Alert sent at</span>
                <strong>{missing.alertSentAt ? formatDate(missing.alertSentAt) + " · " + formatTime(missing.alertSentAt) : "—"}</strong>
              </div>
              {(reviewAction || reviewNote) && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <span>Review action</span>
                  <strong>
                    {reviewAction ? capitalize(reviewAction.replaceAll("_", " ")) : "—"}
                    {reviewNote && <small style={{ display: "block", marginTop: 4, color: "#6b7585", fontWeight: 500 }}>Note: {reviewNote}</small>}
                  </strong>
                </div>
              )}
              {leaveRequestId && (
                <div style={{ gridColumn: "1 / -1" }}>
                  <span>Leave link</span>
                  <strong>
                    <span className="data-status pending" style={{ marginTop: 4 }}>
                      Leave request #{String(leaveRequestId).slice(-6)}
                    </span>
                  </strong>
                </div>
              )}
            </div>
          </section>
        )}
        <section className="attendance-photos">
          <div>
            <div className="photo-heading">
              <span>Check-in photo</span>
              <small>{formatTime(record.checkIn?.time)}</small>
            </div>
            {record.checkIn?.photo ? (
              <button
                className="photo-view-button"
                onClick={() =>
                  viewPhoto({
                    src: record.checkIn.photo,
                    label: `Check-in · ${formatTime(record.checkIn.time)}`,
                  })
                }
              >
                <img
                  src={record.checkIn.photo}
                  alt="Employee check-in capture"
                />
                <span>View full photo</span>
              </button>
            ) : (
              <div className="photo-empty">
                <UserRound size={25} /> No check-in photo
              </div>
            )}
          </div>
          <div>
            <div className="photo-heading">
              <span>Check-out photo</span>
              <small>{formatTime(record.checkOut?.time)}</small>
            </div>
            {record.checkOut?.photo ? (
              <button
                className="photo-view-button"
                onClick={() =>
                  viewPhoto({
                    src: record.checkOut.photo,
                    label: `Check-out · ${formatTime(record.checkOut.time)}`,
                  })
                }
              >
                <img
                  src={record.checkOut.photo}
                  alt="Employee check-out capture"
                />
                <span>View full photo</span>
              </button>
            ) : (
              <div className="photo-empty">
                <UserRound size={25} /> No check-out photo
              </div>
            )}
          </div>
        </section>
        <div className="location-detail">
          <span>Captured coordinates</span>
          <strong>{location}</strong>
          {record.checkIn?.address && <small>{record.checkIn.address}</small>}
        </div>
      </aside>
    </div>
  );
}

function PhotoViewer({ photo, close }) {
  useEffect(() => {
    const escape = (event) => event.key === "Escape" && close();
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [close]);
  return (
    <div className="photo-lightbox">
      <button className="photo-lightbox-backdrop" onClick={close} />
      <div className="photo-lightbox-content">
        <div>
          <span>{photo.label}</span>
          <button onClick={close} aria-label="Close photo">
            <X size={21} />
          </button>
        </div>
        <img src={photo.src} alt={photo.label} />
      </div>
    </div>
  );
}

function LeaveDrawer({ close, saved, balance }) {
  const submittingRef = useRef(false);
  const [clientRequestId] = useState(() => crypto.randomUUID());
  const defaultLeaveType = balance?.plan?.canApplyPaidLeave ? "paid_leave" : "unpaid_leave";
  const [form, setForm] = useState({
      leaveType: defaultLeaveType,
      dayType: "full_day",
      startDate: "",
      endDate: "",
      reason: "",
      earlyLeaveMinutes: 120,
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const canApplyPaid = Boolean(balance?.plan?.canApplyPaidLeave);
  const isEarlyLeave = form.dayType === "early_leave";
  const workingDays = useMemo(() => {
    if (!form.startDate || !form.endDate) return 0;
    const s = new Date(form.startDate); const e = new Date(form.endDate);
    if (e < s) return 0;
    let count = 0; const cur = new Date(s);
    while (cur <= e) {
      const day = cur.getDay();
      const saturdayOccurrence = Math.ceil(cur.getDate() / 7);
      if (day !== 0 && (day !== 6 || [2, 4, 5].includes(saturdayOccurrence))) count += 1;
      cur.setDate(cur.getDate() + 1);
    }
    if (form.dayType === "half_day" && count > 0) return 0.5;
    if (form.dayType === "early_leave" && count > 0) return Number((Number(form.earlyLeaveMinutes) / 510).toFixed(4));
    return count;
  }, [form.startDate, form.endDate, form.dayType, form.earlyLeaveMinutes]);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const startDateObj = form.startDate ? new Date(form.startDate) : null;
  const calendarNoticeDays = startDateObj ? Math.max(0, Math.ceil((startDateObj - today) / (1000 * 60 * 60 * 24))) : 0;
  const isLongLeave = !isEarlyLeave && workingDays >= 4;
  const longLeaveNoticeOk = !isLongLeave || calendarNoticeDays >= 10;
  const approvalChain = useMemo(() => isEarlyLeave ? ["Manager", "HR", "Super Admin"] : (isLongLeave ? ["Manager", "HR", "Super Admin"] : ["Manager", "HR"]), [isLongLeave, isEarlyLeave]);
  const paymentPreview = useMemo(() => {
    if (isEarlyLeave) return { mode: "hr_decides", paid: 0, unpaid: 0 };
    const mode = form.leaveType === "unpaid_leave" ? "unpaid" : "paid";
    if (mode === "unpaid") return { mode: "unpaid", paid: 0, unpaid: workingDays };
    const available = Number(balance?.paidAvailable || 0);
    const paid = Math.min(available, workingDays);
    const unpaid = Math.max(0, workingDays - paid);
    return { mode: unpaid === workingDays ? "unpaid" : paid === workingDays ? "paid" : "partially_paid", paid, unpaid };
  }, [workingDays, form.leaveType, balance, isEarlyLeave]);
  async function submit(event) {
    if (event && typeof event.preventDefault === "function") {
      event.preventDefault();
      event.stopPropagation();
    }
    if (busy || submittingRef.current) return;
    if (!isEarlyLeave && form.leaveType === "paid_leave" && !canApplyPaid) {
      setError("Paid leaves are locked until your probation is confirmed. Please select unpaid leave.");
      return;
    }
    if (isEarlyLeave) {
      const minutes = Number(form.earlyLeaveMinutes);
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 509) {
        setError("Please enter valid minutes for early leave (1 – 509).");
        return;
      }
    }
    if (!form.startDate || !form.endDate) {
      setError("Please select start and end dates.");
      return;
    }
    if (!form.reason || form.reason.trim().length < 5) {
      setError("Please enter a reason (at least 5 characters).");
      return;
    }
    if (isLongLeave && !longLeaveNoticeOk) {
      setError(`4+ working days require applying at least 10 days in advance. You are ${10 - calendarNoticeDays} day(s) short.`);
      return;
    }
    submittingRef.current = true;
    setBusy(true);
    setError("");
    try {
      const days = Number(form.earlyLeaveMinutes);
      const finalEarly = isEarlyLeave && Number.isFinite(days) ? Math.max(1, Math.min(509, Math.floor(days))) : null;
      const payload = isEarlyLeave
        ? {
            ...form,
            clientRequestId,
            leaveType: "unpaid_leave",
            earlyLeaveMinutes: finalEarly,
            startDate: String(form.startDate).slice(0, 10),
            endDate: String(form.endDate || form.startDate).slice(0, 10),
            reason: String(form.reason || "").trim(),
          }
        : {
            ...form,
            clientRequestId,
            startDate: String(form.startDate).slice(0, 10),
            endDate: String(form.endDate).slice(0, 10),
            leaveType: form.leaveType,
            dayType: form.dayType,
            reason: String(form.reason || "").trim(),
          };
      saved(await leaveApi.create(payload));
      close();
    } catch (e) {
      const msg = (e && (e.details?.[0]?.message || e.message || String(e))) || "Could not submit leave request.";
      if (msg === "Authentication required" || (e && e.status === 401)) {
        setError("Your session is stale. Please sign out and sign back in, then try again.");
      } else if (/authentication/i.test(msg) || /unauthorized|401/i.test(String(e?.status || ""))) {
        setError("Permission or authentication issue — please sign in again and verify your role allows leave submissions.");
      } else {
        setError(msg);
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="drawer-layer leave-modal-layer">
      <button className="drawer-backdrop" onClick={close} />
      <aside className="form-drawer leave-drawer leave-modal-card">
        <div className="drawer-heading">
          <div>
            <p className="eyebrow">New request</p>
            <h2>Apply for leave</h2>
          </div>
          <button type="button" onClick={close} aria-label="Close"><X size={20} /></button>
        </div>

        {!canApplyPaid && (
          <div className="leave-policy-banner probation-banner">
            <Clock3 size={16} />
            <div>
              <strong>Paid leave eligibility</strong>
              <span>{balance?.plan?.blockedReason || "Paid leaves unlock once HR confirms your probation. You can still apply for unpaid leave."}</span>
            </div>
          </div>
        )}

        <form onSubmit={submit} noValidate action="javascript:void(0)" method="post" autoComplete="off">
          <label>
            Leave type
            <select
              value={form.leaveType}
              disabled={isEarlyLeave}
              onChange={(e) => setForm({ ...form, leaveType: e.target.value })}
            >
              <option value="paid_leave" disabled={!canApplyPaid && !isEarlyLeave}>Paid leave ({balance?.paidAvailable ?? 0} available)</option>
              <option value="unpaid_leave">Unpaid leave</option>
            </select>
            {isEarlyLeave && <small style={{color:"var(--color-muted)",fontSize:"12px",marginTop:"4px",display:"block"}}>HR will decide compensation during their review.</small>}
          </label>
          <fieldset className="leave-day-type">
            <legend>Duration</legend>
            <div>
              <button type="button" className={form.dayType === "full_day" ? "active" : ""} aria-pressed={form.dayType === "full_day"} onClick={() => setForm({ ...form, dayType: "full_day" })}>
                <strong>Full day</strong><span>1 complete working day</span>
              </button>
              <button type="button" className={form.dayType === "half_day" ? "active" : ""} aria-pressed={form.dayType === "half_day"} onClick={() => setForm({ ...form, dayType: "half_day", endDate: form.startDate || form.endDate })}>
                <strong>Half day</strong><span>0.5 working day</span>
              </button>
              <button type="button" className={form.dayType === "early_leave" ? "active" : ""} aria-pressed={form.dayType === "early_leave"} onClick={() => setForm({ ...form, dayType: "early_leave", endDate: form.startDate || form.endDate, earlyLeaveMinutes: form.earlyLeaveMinutes || 120 })}>
                <strong>Early leave</strong><span>Leave a few hours early</span>
              </button>
            </div>
          </fieldset>
          {isEarlyLeave && (
            <div className="early-leave-block">
              <label>
                How many minutes early are you leaving?
                <div className="early-leave-chips" style={{display:"flex",gap:"8px",flexWrap:"wrap",margin:"8px 0"}}>
                  {[30,60,90,120,180,240].map(m=>(
                    <button type="button" key={m} className={form.earlyLeaveMinutes===m?"chip active":"chip"} onClick={()=>setForm({...form,earlyLeaveMinutes:m})}>
                      {m<60?`${m}m`:`${Math.floor(m/60)}h${m%60?` ${m%60}m`:""}`}
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={1}
                  max={509}
                  value={form.earlyLeaveMinutes||""}
                  onChange={(e)=>setForm({...form,earlyLeaveMinutes:Math.max(1,Math.min(509,Number(e.target.value)||0))})}
                  placeholder="Or enter custom minutes (1-509)"
                />
                <small style={{color:"var(--color-muted)",fontSize:"12px",marginTop:"4px",display:"block"}}>
                  {form.earlyLeaveMinutes ? `Leaving ${Math.floor(Number(form.earlyLeaveMinutes)/60)}h ${String(Number(form.earlyLeaveMinutes)%60).padStart(2,'0')}m before end of shift. Target for day: ${Math.max(0,510-Number(form.earlyLeaveMinutes))}m (${Math.floor(Math.max(0,510-Number(form.earlyLeaveMinutes))/60)}h ${String(Math.max(0,510-Number(form.earlyLeaveMinutes))%60).padStart(2,'0')}m)` : ""}
                </small>
              </label>
            </div>
          )}
          <div className="form-row">
            <label>
              From
              <input
                type="date"
                required
                value={form.startDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setForm({ ...form, startDate: e.target.value, ...((form.dayType === "half_day" || form.dayType === "early_leave") && { endDate: e.target.value }) })}
              />
            </label>
            <label>
              To
              <input
                type="date"
                required
                disabled={form.dayType === "half_day" || form.dayType === "early_leave"}
                value={form.endDate}
                min={form.startDate || new Date().toISOString().slice(0, 10)}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </label>
          </div>

          {(workingDays > 0 || form.startDate) && (
            <div className="leave-preview-card">
              <div className="leave-preview-row">
                <span>Working days</span>
                <strong>{isEarlyLeave ? "1 day · early leave" : `${workingDays} day${workingDays === 1 ? "" : "s"}`}</strong>
              </div>
              {isEarlyLeave && Number(form.earlyLeaveMinutes) > 0 && (
                <div className="leave-preview-row">
                  <span>Early leave</span>
                  <strong>{Math.floor(Number(form.earlyLeaveMinutes)/60)}h {String(Number(form.earlyLeaveMinutes)%60).padStart(2,'0')}m ({Number(form.earlyLeaveMinutes)} min)</strong>
                </div>
              )}
              <div className="leave-preview-row">
                <span>Payment split</span>
                <strong>
                  {paymentPreview.mode === "hr_decides" ? "HR decides" : (
                    <>
                      {paymentPreview.paid > 0 && `${paymentPreview.paid} paid`}
                      {paymentPreview.unpaid > 0 && `${paymentPreview.paid ? " · " : ""}${paymentPreview.unpaid} unpaid`}
                      {!paymentPreview.paid && !paymentPreview.unpaid && "—"}
                    </>
                  )}
                </strong>
              </div>
              <div className="leave-preview-row">
                <span>Advance notice</span>
                <strong className={isLongLeave && !longLeaveNoticeOk ? "error" : ""}>
                  {calendarNoticeDays} day{calendarNoticeDays === 1 ? "" : "s"}
                </strong>
              </div>
              <div className="leave-preview-row approval-chain-row">
                <span>Approval chain</span>
                <div className="approval-chain">
                  {approvalChain.map((role, idx) => (
                    <span key={role} className={`chain-step ${idx === 0 ? "current" : ""}`}>
                      {role}
                    </span>
                  ))}
                </div>
              </div>
              {isLongLeave && !longLeaveNoticeOk && (
                <p className="leave-rule-error">
                  4+ leaves must be applied 10 days before. Your leave starts in {calendarNoticeDays} day(s).
                </p>
              )}
            </div>
          )}

          <label>
            Reason
            <textarea
              required
              minLength={5}
              rows="5"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Tell your manager why you need time away, plus coverage plan if possible."
            />
          </label>
          {error && <StateMessage error>{error}</StateMessage>}
          <div className="drawer-actions">
            <button type="button" className="secondary-button" onClick={close} disabled={busy}>Cancel</button>
            <button
              type="submit"
              className="primary-button"
              disabled={busy}
            >
              {busy ? "Submitting…" : "Submit request"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

function LeaveRequestCard({ item, currentUser, onReview, onCancelLeave, onAmendLeave }) {
  const canReview = ["super_admin", "admin", "hr_admin", "manager"].includes(currentUser?.role);
  const pending = item.status === "pending";
  const nextRole = item.workflow?.nextRole;
  const reportingManagerId = item.reportingManager?._id || item.reportingManager;
  const employeeId = item.employee?._id || item.employee;
  const isAssignedManager = Boolean(currentUser?.employeeId && String(reportingManagerId) === String(currentUser.employeeId) && String(employeeId) !== String(currentUser.employeeId));
  const isSuperAdminOverride = pending && currentUser?.role === "super_admin" && nextRole !== "super_admin";
  const isMyTurn = (
    pending && (
      (nextRole === "manager" && isAssignedManager) ||
      (currentUser?.role === "hr_admin" && nextRole === "hr_admin") ||
      currentUser?.role === "super_admin" ||
      (currentUser?.role === "admin" && nextRole === "super_admin")
    )
  );
  const isEarlyLeave = item.dayType === "early_leave";
  const isElevatedCancelRoles = ["super_admin", "admin", "hr_admin"].includes(currentUser?.role);
  function jsCancellationDeadlineOk(startDateIso, roleIsElevated) {
    if (roleIsElevated) return true;
    const now = new Date();
    const startOfToday = new Date(); startOfToday.setHours(0,0,0,0);
    const grace10am = new Date(startOfToday.getTime() + 10*60*60*1000);
    const s = new Date(startDateIso);
    if (s.getTime() > grace10am.getTime()) return true;
    if (s.getTime() <= startOfToday.getTime()) return false;
    return now.getTime() <= grace10am.getTime();
  }
  const curEmp = currentUser?.employeeId;
  const owner = String(employeeId || '');
  const managerOf = String(reportingManagerId || '') === String(curEmp || '') && owner !== String(curEmp || '');
  const isOwner = owner === String(curEmp || '');
  const canSeeAction = isElevatedCancelRoles || managerOf || isOwner;
  const okDeadline = jsCancellationDeadlineOk(item.startDate, isElevatedCancelRoles);
  const notFinalState = !['cancelled','rejected'].includes(item.status || '');
  const sysOk = !item.systemGenerated || isElevatedCancelRoles;
  const canCancel = notFinalState && canSeeAction && okDeadline && sysOk && Boolean(onCancelLeave);
  const wd = Number(item.workingDays || item.days || 0);
  const canAmend = canCancel && Boolean(onAmendLeave) && wd > 1 && item.dayType !== 'early_leave' && item.dayType !== 'half_day';
  const isHrReviewingEarly = isEarlyLeave && pending && (
    (nextRole === "hr_admin" && currentUser?.role === "hr_admin" && isMyTurn) || isSuperAdminOverride
  );
  const [note, setNote] = useState("");
  const [hrComp, setHrComp] = useState(item.hrCompensationDecision || "");
  const [reviewBusy, setReviewBusy] = useState(null);
  const [decisionFlash, setDecisionFlash] = useState("");
  async function review(decision) {
    if (decision === "reject" && note.trim().length < 3) {
      alert("A rejection reason is required.");
      return;
    }
    if (decision === "approve" && isHrReviewingEarly && !hrComp) {
      alert("Please select a compensation decision for this early leave request.");
      return;
    }
    setReviewBusy(decision);
    try {
      const extra = {};
      if (isHrReviewingEarly && hrComp) extra.hrCompensationDecision = hrComp;
      await onReview(item._id, decision, note, extra);
      setNote("");
      setHrComp("");
      setDecisionFlash(decision);
      setTimeout(() => setDecisionFlash(""), 1400);
    } catch {
      // The parent displays the API error; keep this event handler settled.
    } finally {
      setReviewBusy(null);
    }
  }
  const leaveTypeLabel = item.leaveType === "paid_leave" ? "Paid leave" : item.leaveType === "unpaid_leave" ? "Unpaid leave" : capitalize(item.leaveType);
  const payments = item.payments || {};
  const workflowSteps = item.workflow?.steps || [];
  const requiredSteps = item.workflow?.requiredSteps || [];
  const employeeName = item.employee ? `${item.employee.firstName} ${item.employee.lastName}` : "";
  const dayTypeLabel = isEarlyLeave
    ? `Early leave${item.earlyLeaveMinutes ? ` · ${Math.floor(Number(item.earlyLeaveMinutes)/60)}h ${String(Number(item.earlyLeaveMinutes)%60).padStart(2,'0')}m` : ""}`
    : item.dayType === "half_day" ? "Half day" : "Full day";
  const compLabelMap = { paid_deduction: "Paid deduction", unpaid: "Unpaid", waived_no_deduction: "Waived · No deduction" };
  return (
    <article className={`leave-request-card ${isMyTurn ? "review-ready" : ""} ${decisionFlash ? `decision-${decisionFlash}` : ""}`}>
      {decisionFlash && <div className="decision-flash" role="status"><span>{decisionFlash === "approve" ? <Check size={20} /> : <X size={20} />}</span>{decisionFlash === "approve" ? (isSuperAdminOverride ? "Leave fully approved" : "Stage approved") : "Request rejected"}</div>}
      <header className="leave-card-header">
        <div className="leave-card-left">
          <span className={`request-icon ${item.leaveType === "unpaid_leave" && !isEarlyLeave ? "unpaid" : ""} ${isEarlyLeave ? "early" : ""}`}>
            {isEarlyLeave ? <Clock3 size={17} /> : <Plane size={17} />}
          </span>
          <div>
            <strong>{leaveTypeLabel}</strong>
            {employeeName && <small>by {employeeName}</small>}
            <span>
              {formatDate(item.startDate)} – {formatDate(item.endDate)} · {item.workingDays || item.days} working day{(item.workingDays || item.days) === 1 ? "" : "s"} · {dayTypeLabel}
            </span>
          </div>
        </div>
        <div className="leave-card-right" style={{alignItems:"flex-end", flexDirection:"column"}}>
          <div style={{display:"flex", gap:8, alignItems:"center", flexWrap:"wrap", justifyContent:"flex-end"}}>
            <StatusBadge status={item.status} />
            {isEarlyLeave && (
              <span className={`soft-badge ${item.hrCompensationDecision ? "green" : "amber"}`}>
                {item.hrCompensationDecision ? compLabelMap[item.hrCompensationDecision] : "Awaiting HR decision"}
              </span>
            )}
            {item.policySnapshot?.longLeave?.isLongLeave && (
              <span className="soft-badge purple">Long leave · 3-level</span>
            )}
          </div>
          {(canCancel || canAmend) && (
            <div style={{ display:"flex", gap:8, marginTop:10, flexWrap:"wrap", justifyContent:"flex-end"}}>
              {canAmend && (
                <button type="button" className="secondary-button small" onClick={()=>onAmendLeave && onAmendLeave(item)} style={{fontSize:"12px",padding:"6px 10px"}}><Pencil size={12}/> Edit dates · Partial cancel</button>
              )}
              {canCancel && (
                <button type="button" className="danger-button small" onClick={()=>onCancelLeave && onCancelLeave(item)} style={{fontSize:"12px",padding:"6px 10px"}}><XCircle size={12}/> Cancel leave</button>
              )}
            </div>
          )}
        </div>
      </header>

      <div className="leave-card-body">
        <p className="leave-reason">{item.reason}</p>

        {(payments.paidDays || payments.unpaidDays || isEarlyLeave) && (
          <div className="leave-payment-strip">
            {isEarlyLeave && (
              <span style={{marginRight:"12px"}}><strong style={{color:"var(--color-emerald-700)"}}>Early leave: </strong>
                {item.earlyLeaveMinutes ? `${Math.floor(Number(item.earlyLeaveMinutes)/60)}h ${String(Number(item.earlyLeaveMinutes)%60).padStart(2,'0')}m (${Number(item.earlyLeaveMinutes)} min) · Day target ${510-Number(item.earlyLeaveMinutes)}m` : "—"}
              </span>
            )}
            {payments.paidDays > 0 && <span><i className="paid-dot" /> {payments.paidDays} paid</span>}
            {payments.unpaidDays > 0 && <span><i className="unpaid-dot" /> {payments.unpaidDays} unpaid</span>}
            <span className="balance-note">Balance: {payments.balanceAfter ?? "—"} left</span>
          </div>
        )}

        {requiredSteps.length > 0 && (
          <div className="workflow-timeline">
            {requiredSteps.map((role, idx) => {
              const step = workflowSteps.find(s => s.role === role) || { status: "pending" };
              const label = { manager: "Manager", hr_admin: "HR", super_admin: "Admin / Super Admin" }[role] || capitalize(role);
              return (
                <div key={role} className={`wf-step wf-${step.status}`}>
                  <i className={`wf-dot ${step.status}`} />
                  <span className="wf-label">{label}</span>
                  {idx < requiredSteps.length - 1 && <span className="wf-connector" />}
                </div>
              );
            })}
          </div>
        )}

        {pending && nextRole && (
          <p className="next-approver-line">
            Next: <strong>{nextRole === "manager" ? "Manager" : nextRole === "hr_admin" ? "HR Admin" : "Admin / Super Admin"}</strong>
            {isEarlyLeave && nextRole === "hr_admin" && " · HR will set compensation"}
          </p>
        )}

      </div>

      {canReview && pending && (
        <footer className={`leave-card-actions ${isMyTurn ? "active-review" : "waiting-review"}`}>
          <div className="review-action-heading">
            <div><strong>{isSuperAdminOverride ? "Final approval available" : isMyTurn ? "Your decision is required" : "Waiting for previous approval"}</strong><span>{isSuperAdminOverride ? "Approve to complete this request immediately. Manager and HR stages will be bypassed and notified." : isMyTurn ? "Approve to move this request to the next stage, or reject it completely." : `This becomes actionable after ${nextRole === "manager" ? "Manager" : nextRole === "hr_admin" ? "HR" : "Admin / Super Admin"} review.`}</span></div>
            <span className={isMyTurn ? "ready-pill" : "waiting-pill"}>{isSuperAdminOverride ? "Final override" : isMyTurn ? "Ready for review" : "Locked"}</span>
          </div>
          {isHrReviewingEarly && (
            <div className="hr-compensation-block" style={{marginBottom:"10px",padding:"12px",background:"var(--color-emerald-50)",border:"1px solid var(--color-emerald-200)",borderRadius:"10px"}}>
              <p style={{margin:"0 0 8px",fontWeight:600,fontSize:"13px"}}>HR decision: Set compensation for this early leave</p>
              <div style={{display:"flex",gap:"10px",flexWrap:"wrap"}}>
                {[{val:"paid_deduction",label:"Paid deduction",desc:"Deduct pro-rated from leave balance"},{val:"unpaid",label:"Unpaid",desc:"Mark as unpaid, no leave deduction"},{val:"waived_no_deduction",label:"Waive · No deduction",desc:"No leave impact, employee excused"}].map(opt=>(
                  <label key={opt.val} style={{display:"flex",alignItems:"flex-start",gap:"8px",padding:"10px",background:hrComp===opt.val?"var(--color-white)":"transparent",border:hrComp===opt.val?"2px solid var(--color-emerald-500)":"1px solid var(--color-border)",borderRadius:"8px",cursor:"pointer",flex:"1",minWidth:"180px"}}>
                    <input type="radio" name={`hrcomp-${item._id}`} value={opt.val} checked={hrComp===opt.val} onChange={e=>setHrComp(e.target.value)} style={{marginTop:"2px"}} />
                    <span>
                      <strong style={{fontSize:"13px",display:"block"}}>{opt.label}</strong>
                      <small style={{color:"var(--color-muted)",fontSize:"12px"}}>{opt.desc}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <textarea
            rows="2"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={!isMyTurn || Boolean(reviewBusy)}
            placeholder="Add a comment (required when rejecting)"
          />
          <div className="action-buttons-row">
            <button className="reject-button" disabled={!isMyTurn || Boolean(reviewBusy)} onClick={() => review("reject")}>
              <X size={14} /> {reviewBusy === "reject" ? "Rejecting…" : "Reject request"}
            </button>
            <button className="approve-button" disabled={!isMyTurn || Boolean(reviewBusy)} onClick={() => review("approve")}>
              <Check size={14} /> {reviewBusy === "approve" ? "Approving…" : isSuperAdminOverride ? "Approve leave fully" : "Approve & continue"}
            </button>
          </div>
        </footer>
      )}
    </article>
  );
}

function jsComputeWorkingDays(startDateIso, endDateIso, dayType, earlyLeaveMinutes) {
  if (!startDateIso || !endDateIso) return 0;
  const s = new Date(startDateIso); const e = new Date(endDateIso);
  if (e < s) return 0;
  let count = 0; const cur = new Date(s);
  while (cur <= e) {
    const day = cur.getDay();
    const saturdayOccurrence = Math.ceil(cur.getDate() / 7);
    if (day !== 0 && (day !== 6 || [2, 4, 5].includes(saturdayOccurrence))) count += 1;
    cur.setDate(cur.getDate() + 1);
  }
  if (dayType === "half_day" && count > 0) return 0.5;
  if (dayType === "early_leave" && count > 0) return Number((Number(earlyLeaveMinutes || 0) / 510).toFixed(4));
  return count;
}
function jsListDateRangeLabels(startDateIso, endDateIso) {
  if (!startDateIso || !endDateIso) return [];
  const s = new Date(startDateIso); const e = new Date(endDateIso);
  if (e < s) return [];
  const labels = []; const cur = new Date(s);
  while (cur <= e) {
    labels.push(formatDate(cur.toISOString().slice(0,10)));
    cur.setDate(cur.getDate() + 1);
  }
  return labels;
}
function CancelLeaveModal({ request, onClose, onCancelled }) {
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!request) return null;
  const leaveTypeLabel = request.leaveType === "paid_leave" ? "Paid leave" : request.leaveType === "unpaid_leave" ? "Unpaid leave" : capitalize(request.leaveType);
  const dayTypeLabel = request.dayType === "early_leave" ? `Early leave${request.earlyLeaveMinutes ? ` · ${Math.floor(Number(request.earlyLeaveMinutes)/60)}h ${String(Number(request.earlyLeaveMinutes)%60).padStart(2,'0')}m` : ""}` : request.dayType === "half_day" ? "Half day" : "Full day";
  const payments = request.payments || {};
  const willRefund = (request.status === "approved" || request.status === "pending") && Number(payments.paidDays || 0) > 0;
  async function submit(e) {
    e.preventDefault();
    if (!confirm) { alert("Please confirm you understand this action cannot be undone."); return; }
    if (reason.trim().length < 8) { alert("Cancellation reason must be at least 8 characters."); return; }
    setBusy(true); setError("");
    try {
      await leaveApi.cancel(request._id, reason.trim(), true);
      onCancelled && onCancelled(request._id);
    } catch (err) {
      setError(err.message || "Failed to cancel leave.");
    } finally { setBusy(false); }
  }
  return (
    <div className="drawer-layer leave-modal-layer">
      <button className="drawer-backdrop" onClick={onClose} />
      <aside className="form-drawer leave-modal-card" style={{maxWidth:"560px"}}>
        <div className="drawer-heading">
          <div>
            <p className="eyebrow">Cancel request</p>
            <h2>Cancel Leave Request</h2>
          </div>
          <button onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={submit}>
          <div className="leave-preview-card" style={{margin:0}}>
            <div className="leave-preview-row"><span>Employee</span><strong>{request.employee ? `${request.employee.firstName} ${request.employee.lastName}` : "—"}</strong></div>
            <div className="leave-preview-row"><span>Leave type</span><strong>{leaveTypeLabel} · {dayTypeLabel}</strong></div>
            <div className="leave-preview-row"><span>Duration</span><strong>{formatDate(request.startDate)} – {formatDate(request.endDate)} · {request.workingDays || request.days} working day{(request.workingDays || request.days) === 1 ? "" : "s"}</strong></div>
            {payments.paidDays > 0 && <div className="leave-preview-row"><span>Paid leave deducted</span><strong style={{color:"var(--color-emerald-700)"}}>{payments.paidDays} day{payments.paidDays === 1 ? "" : "s"}</strong></div>}
            {payments.unpaidDays > 0 && <div className="leave-preview-row"><span>Unpaid days</span><strong>{payments.unpaidDays} day{payments.unpaidDays === 1 ? "" : "s"}</strong></div>}
            {willRefund && (
              <div className="leave-preview-row"><span>Balance refund</span><strong style={{color:"#15803d"}}>+{payments.paidDays} paid day{payments.paidDays === 1 ? "" : "s"} returned after cancellation</strong></div>
            )}
            <div className="leave-preview-row"><span>Original reason</span><strong style={{fontWeight:500}}>{request.reason || "—"}</strong></div>
          </div>
          <label>
            Cancellation reason <span style={{color:"var(--color-muted)"}}>(8 – 500 characters)</span>
            <textarea rows="4" required minLength={8} maxLength={500} value={reason} onChange={(e)=>setReason(e.target.value)} placeholder="E.g. Work priorities have changed, I will be in the office on these days." />
          </label>
          <label style={{display:"flex", alignItems:"flex-start", gap:"10px", cursor:"pointer"}}>
            <input type="checkbox" checked={confirm} onChange={(e)=>setConfirm(e.target.checked)} style={{marginTop:"3px"}} />
            <span style={{fontSize:"13px"}}>I understand this action cannot be undone. Any approved paid leave balance will be refunded automatically, and pending workflow approvals will be closed.</span>
          </label>
          {error && <StateMessage error>{error}</StateMessage>}
          <div className="drawer-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Back</button>
            <button type="submit" className="danger-button" disabled={busy}>
              <XCircle size={14} /> {busy ? "Cancelling leave…" : "Confirm cancel leave"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
function AmendLeaveModal({ request, onClose, onAmended, balance }) {
  if (!request) return null;
  const origStart = String(request.startDate || "").slice(0,10);
  const origEnd = String(request.endDate || "").slice(0,10);
  const origLeaveType = request.leaveType || "paid_leave";
  const origDayType = request.dayType || "full_day";
  const origEarlyMin = Number(request.earlyLeaveMinutes || 0);
  const origPaidDays = Number(request.payments?.paidDays || 0);
  const origStatus = request.status || "pending";
  const canApplyPaidAmend = Boolean(balance?.plan?.canApplyPaidLeave) || origLeaveType === "paid_leave";
  const [form, setForm] = useState({
    startDate: origStart,
    endDate: origEnd,
    leaveType: origLeaveType,
    dayType: origDayType !== "early_leave" && origDayType !== "half_day" ? "full_day" : origDayType,
    earlyLeaveMinutes: origEarlyMin || 120,
  });
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const newWD = jsComputeWorkingDays(form.startDate, form.endDate, form.dayType, form.earlyLeaveMinutes);
  const origWD = Number(request.workingDays || request.days || 0);
  const deltaWD = Number((newWD - origWD).toFixed(4));
  const isShorteningSameType = deltaWD < 0 && form.leaveType === origLeaveType && form.dayType === origDayType;
  const isExtendingOrChanged = deltaWD > 0 || form.leaveType !== origLeaveType || form.dayType !== origDayType;
  const refundDays = isShorteningSameType && origStatus === "approved" ? Math.min(origPaidDays, Math.abs(deltaWD)) : 0;
  const removedDates = deltaWD < 0 ? (() => {
    const origSet = new Set(jsListDateRangeLabels(origStart, origEnd));
    const newSet = new Set(jsListDateRangeLabels(form.startDate, form.endDate));
    return jsListDateRangeLabels(origStart, origEnd).filter(d => !newSet.has(d));
  })() : [];
  const keptDates = jsListDateRangeLabels(form.startDate, form.endDate);
  return (
    <div className="drawer-layer leave-modal-layer">
      <button className="drawer-backdrop" onClick={onClose} />
      <aside className="form-drawer leave-modal-card" style={{maxWidth:"880px"}}>
        <div className="drawer-heading">
          <div>
            <p className="eyebrow">Amend request · Partial cancel by date edit</p>
            <h2>Edit dates or change leave type</h2>
          </div>
          <button onClick={onClose} aria-label="Close"><X size={20} /></button>
        </div>
        <form onSubmit={async (e) => {
          e.preventDefault();
          if (reason.trim().length < 8) { alert("Amendment reason must be at least 8 characters."); return; }
          const s0 = new Date(form.startDate); const e0 = new Date(form.endDate);
          if (e0 < s0) { alert("End date cannot be before start date."); return; }
          if ((form.dayType === "half_day" || form.dayType === "early_leave") && form.startDate !== form.endDate) {
            alert("Half day / early leave must be a single date."); return;
          }
          if (form.dayType === "early_leave" && (!Number(form.earlyLeaveMinutes) || Number(form.earlyLeaveMinutes) < 1 || Number(form.earlyLeaveMinutes) > 509)) {
            alert("Please enter valid early leave minutes (1 – 509)."); return;
          }
          setBusy(true); setError("");
          try {
            const payload = {
              newStartDate: form.startDate,
              newEndDate: form.endDate,
              newLeaveType: form.leaveType,
              newDayType: form.dayType,
              newEarlyLeaveMinutes: form.dayType === "early_leave" ? Number(form.earlyLeaveMinutes) : null,
              newReason: reason.trim(),
              reason: reason.trim(),
            };
            const updated = await leaveApi.amend(request._id, payload);
            onAmended && onAmended(updated);
          } catch (err) { setError(err.message || "Failed to amend leave."); }
          finally { setBusy(false); }
        }}>
          <div style={{display:"grid", gridTemplateColumns:"1fr 1fr", gap:"18px"}}>
            <div style={{padding:"14px", borderRadius:"12px", background:"var(--color-slate-50)", border:"1px solid var(--color-border)"}}>
              <p style={{margin:"0 0 10px",fontWeight:600,fontSize:"13px",color:"var(--color-slate-600)"}}>Original · Read-only</p>
              <div className="leave-preview-row"><span>Leave type</span><strong>{origLeaveType === "paid_leave" ? "Paid leave" : "Unpaid leave"}</strong></div>
              <div className="leave-preview-row"><span>Duration</span><strong>{origDayType === "early_leave" ? `Early leave${origEarlyMin ? ` · ${Math.floor(origEarlyMin/60)}h ${String(origEarlyMin%60).padStart(2,'0')}m` : ""}` : origDayType === "half_day" ? "Half day" : "Full day"}</strong></div>
              <div className="leave-preview-row"><span>From</span><strong>{formatDate(origStart)}</strong></div>
              <div className="leave-preview-row"><span>To</span><strong>{formatDate(origEnd)}</strong></div>
              <div className="leave-preview-row"><span>Working days</span><strong>{origWD} day{origWD === 1 ? "" : "s"}</strong></div>
              <div className="leave-preview-row"><span>Paid deducted</span><strong>{origPaidDays} day{origPaidDays === 1 ? "" : "s"}</strong></div>
              <div className="leave-preview-row"><span>Status</span><StatusBadge status={origStatus} /></div>
            </div>
            <div style={{padding:"14px", borderRadius:"12px", background:"linear-gradient(180deg,var(--color-emerald-50) 0%,var(--color-white) 100%)", border:"1px solid var(--color-emerald-200)"}}>
              <p style={{margin:"0 0 10px",fontWeight:600,fontSize:"13px",color:"var(--color-emerald-700)"}}>New · Editable</p>
              <label style={{display:"block", marginBottom:"10px"}}>
                Leave type
                <select value={form.leaveType} onChange={(e)=>setForm({...form, leaveType:e.target.value})}>
                  <option value="paid_leave" disabled={!canApplyPaidAmend && form.leaveType !== "paid_leave"}>Paid leave ({balance?.paidAvailable ?? 0} available)</option>
                  <option value="unpaid_leave">Unpaid leave</option>
                </select>
              </label>
              <fieldset className="leave-day-type" style={{marginBottom:"10px"}}>
                <legend>Duration</legend>
                <div>
                  <button type="button" className={form.dayType === "full_day" ? "active" : ""} onClick={()=>setForm({...form, dayType:"full_day"})}><strong>Full day</strong><span>1 working day</span></button>
                  <button type="button" className={form.dayType === "half_day" ? "active" : ""} onClick={()=>setForm({...form, dayType:"half_day", endDate:form.startDate})}><strong>Half day</strong><span>0.5 day</span></button>
                </div>
              </fieldset>
              <div className="form-row" style={{marginBottom:"10px"}}>
                <label>From
                  <input type="date" required value={form.startDate} onChange={(e)=>setForm({...form, startDate:e.target.value, ...((form.dayType === "half_day") && {endDate:e.target.value})})} />
                </label>
                <label>To
                  <input type="date" required value={form.endDate} min={form.startDate || undefined} disabled={form.dayType === "half_day"} onChange={(e)=>setForm({...form, endDate:e.target.value})} />
                </label>
              </div>
              <div className="leave-preview-row"><span>New working days</span><strong style={{color:"var(--color-emerald-700)"}}>{newWD} day{newWD === 1 ? "" : "s"}</strong></div>
            </div>
          </div>
          <div style={{padding:"14px", borderRadius:"12px", border:`1px solid ${isExtendingOrChanged ? "var(--color-rose-200)" : "var(--color-emerald-200)"}`, background:isExtendingOrChanged ? "var(--color-rose-50)" : "var(--color-emerald-50)"}}>
            <p style={{margin:"0 0 8px", fontWeight:600, fontSize:"13px", color:isExtendingOrChanged ? "var(--color-rose-700)" : "var(--color-emerald-700)"}}>
              {isShorteningSameType ? "🟢 Shortening same leave type → Instantly self-approves. No re-review needed." :
               isExtendingOrChanged ? "🔴 Extending or changing leave type → Will re-enter full Manager → HR → Super Admin approval chain." :
               "No change detected yet."}
            </p>
            <div style={{display:"flex",gap:"14px",flexWrap:"wrap",fontSize:"13px"}}>
              <span>Before: <strong>{origWD}d</strong></span>
              <span>→ After: <strong>{newWD}d</strong></span>
              <span>→ Delta: <strong style={{color:deltaWD < 0 ? "#047857" : deltaWD > 0 ? "#b91c1c" : "#475569"}}>{deltaWD < 0 ? deltaWD : (deltaWD > 0 ? `+${deltaWD}` : deltaWD)} day{Math.abs(deltaWD) === 1 ? "" : "s"}</strong></span>
              {refundDays > 0 && <span style={{color:"#047857"}}>→ Refund: <strong>+{refundDays} paid day{refundDays === 1 ? "" : "s"}</strong></span>}
            </div>
            {removedDates.length > 0 && <p style={{margin:"8px 0 0", fontSize:"12px", color:"var(--color-slate-600)"}}>Days removed: <strong>{removedDates.join(", ")}</strong></p>}
            {keptDates.length > 0 && keptDates.length <= 10 && <p style={{margin:"4px 0 0", fontSize:"12px", color:"var(--color-slate-600)"}}>Days kept: <strong>{keptDates.join(", ")}</strong></p>}
          </div>
          <label>
            Amendment reason <span style={{color:"var(--color-muted)"}}>(8 – 500 characters). Why are you editing this leave?</span>
            <textarea rows="3" required minLength={8} maxLength={500} value={reason} onChange={(e)=>setReason(e.target.value)} placeholder="E.g. Shortening by 2 days because my trip got rescheduled. I will be in the office on 23-24 Sep." />
          </label>
          {error && <StateMessage error>{error}</StateMessage>}
          <div className="drawer-actions">
            <button type="button" className="secondary-button" onClick={onClose} disabled={busy}>Back</button>
            <button type="submit" className="primary-button" disabled={busy}>
              <Pencil size={14} /> {busy ? "Submitting changes…" : "Save amended leave"}
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}

export function LeavePage({ user, currentEmployeeId }) {
  const today = new Date();
  const elevatedCanReview = ["super_admin", "admin", "hr_admin", "manager"].includes(user?.role);
  const dashboardMgrFlag = Boolean(user?.isReportingManager);
  const elevatedDefaultScope = user?.role === "manager" ? "team" : elevatedCanReview ? "all" : "mine";
  const initialScope = dashboardMgrFlag && !elevatedCanReview ? "team" : elevatedDefaultScope;
  const [requests, setRequests] = useState([]),
    [balance, setBalance] = useState(null),
    [drawer, setDrawer] = useState(false),
    [cancelOpen, setCancelOpen] = useState(false),
    [cancelRequest, setCancelRequest] = useState(null),
    [amendOpen, setAmendOpen] = useState(false),
    [amendRequest, setAmendRequest] = useState(null),
    [scope, setScope] = useState(() => initialScope),
    [reportingManager, setReportingManager] = useState(() => (elevatedCanReview || dashboardMgrFlag ? true : null)),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [leaveReportMonth, setLeaveReportMonth] = useState(today.getMonth() + 1),
    [leaveReportYear, setLeaveReportYear] = useState(today.getFullYear());
  const isMgr =
    elevatedCanReview || reportingManager === true || dashboardMgrFlag;
  const scopes = useMemo(() => {
    const items = [{ value: "mine", label: "My leave" }];
    if (isMgr) items.push({ value: "team", label: "Team" });
    if (["hr_admin", "admin", "super_admin"].includes(user?.role)) {
      items.push({ value: "approvals", label: "Approvals" });
      items.push({ value: "all", label: "All" });
    }
    return items;
  }, [isMgr, user?.role]);

  useEffect(() => {
    let active = true;
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        let resolvedRequests = [];
        let balanceResult = null;
        const balancePromise = leaveApi.balance().catch(() => null);
        if (scope === "mine" && reportingManager === null && !dashboardMgrFlag) {
          // Robust auto-detect (no stale dashboard flag dependency):
          // Step 1 — fetch 'mine' to read meta.isReportingManager.
          const mine = await leaveApi.list("mine");
          const mineItems = Array.isArray(mine?.items) ? mine.items : Array.isArray(mine) ? mine : [];
          const metaMgr = Boolean(mine?.meta?.isReportingManager);
          if (metaMgr) {
            // Step 2 — confirmed manager via leave meta, fetch 'team' too & dedupe combine.
            const team = await leaveApi.list("team");
            const teamItems = Array.isArray(team?.items) ? team.items : Array.isArray(team) ? team : [];
            const seen = new Set();
            const combined = [];
            for (const item of teamItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
            for (const item of mineItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
            resolvedRequests = combined;
            if (active && !cancelled) {
              setReportingManager(true);
              setScope("team");
            }
          } else {
            resolvedRequests = mineItems;
            if (active && !cancelled) setReportingManager(false);
          }
        } else {
          resolvedRequests = await leaveApi.list(scope)
            .then(r => Array.isArray(r?.items) ? r.items : Array.isArray(r) ? r : [])
            .catch(e => { setError(e.message); return []; });
        }
        balanceResult = await balancePromise;
        if (!active || cancelled) return;
        setRequests(resolvedRequests);
        if (balanceResult) setBalance(balanceResult);
      } catch (e) {
        if (active && !cancelled) setError(e.message);
      } finally {
        if (active && !cancelled) setLoading(false);
      }
    })();
    return () => { active = false; cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);
  async function review(id, decision, reviewNote, extra = {}) {
    try {
      const updated = await leaveApi.review(id, decision, reviewNote, extra);
      setRequests(value => value.map(item => item._id === id ? { ...item, ...updated } : item));
    } catch (e) {
      setError(e.message);
      throw e;
    }
  }
  async function refreshLeaves() {
    try {
      setLoading(true);
      setError("");
      const scopeNow = scope;
      const rmNow = reportingManager;
      let resolvedRequests = [];
      const balancePromise = leaveApi.balance().catch(() => null);
      if (scopeNow === "mine" && rmNow === null && !dashboardMgrFlag) {
        const mine = await leaveApi.list("mine");
        const mineItems = Array.isArray(mine?.items) ? mine.items : Array.isArray(mine) ? mine : [];
        const metaMgr = Boolean(mine?.meta?.isReportingManager);
        if (metaMgr) {
          const team = await leaveApi.list("team");
          const teamItems = Array.isArray(team?.items) ? team.items : Array.isArray(team) ? team : [];
          const seen = new Set(); const combined = [];
          for (const item of teamItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
          for (const item of mineItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
          resolvedRequests = combined;
        } else { resolvedRequests = mineItems; }
      } else {
        resolvedRequests = await leaveApi.list(scopeNow)
          .then(r => Array.isArray(r?.items) ? r.items : Array.isArray(r) ? r : [])
          .catch(e => { setError(e.message); return []; });
      }
      const balanceResult = await balancePromise;
      setRequests(resolvedRequests);
      if (balanceResult) setBalance(balanceResult);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  }
  function handleOpenCancel(item) { setCancelRequest(item); setCancelOpen(true); }
  function handleOpenAmend(item) { setAmendRequest(item); setAmendOpen(true); }
  async function handleCancelled(id) {
    setCancelOpen(false); setCancelRequest(null);
    setRequests(value => value.map(item => item._id === id ? { ...item, status: "cancelled" } : item));
    await refreshLeaves();
    try {
      const n = document.createElement("div");
      n.textContent = "✅ Leave cancelled successfully. Balance refunded where applicable.";
      n.style.cssText = "position:fixed;top:20px;right:20px;z-index:99999;background:#065f46;color:white;padding:12px 18px;border-radius:10px;box-shadow:0 10px 25px rgba(0,0,0,.12);font-size:14px;font-weight:600;";
      document.body.appendChild(n); setTimeout(() => n.remove(), 3500);
    } catch {}
  }
  async function handleAmended(updated) {
    setAmendOpen(false); setAmendRequest(null);
    if (updated && updated._id) setRequests(value => value.map(item => item._id === updated._id ? { ...item, ...updated } : item));
    await refreshLeaves();
    try {
      const n = document.createElement("div");
      n.textContent = "✅ Leave amended successfully.";
      n.style.cssText = "position:fixed;top:20px;right:20px;z-index:99999;background:#065f46;color:white;padding:12px 18px;border-radius:10px;box-shadow:0 10px 25px rgba(0,0,0,.12);font-size:14px;font-weight:600;";
      document.body.appendChild(n); setTimeout(() => n.remove(), 3500);
    } catch {}
  }
  const monthlyLeaveReport = useMemo(() => {
    let fullDayCount = 0;
    let halfDayCount = 0;
    let earlyLeaveCount = 0;
    let earlyLeaveTotalMinutes = 0;
    requests.forEach((req) => {
      if (req.status !== "approved") return;
      const startDate = req.startDate ? new Date(req.startDate) : null;
      const endDate = req.endDate ? new Date(req.endDate) : null;
      if (!startDate || !endDate) return;
      const inMonth = (
        (startDate.getFullYear() === leaveReportYear && startDate.getMonth() + 1 === leaveReportMonth) ||
        (endDate.getFullYear() === leaveReportYear && endDate.getMonth() + 1 === leaveReportMonth) ||
        (startDate <= new Date(leaveReportYear, leaveReportMonth - 1, 1) && endDate >= new Date(leaveReportYear, leaveReportMonth, 0))
      );
      if (!inMonth) return;
      const dayType = req.dayType || "full_day";
      if (dayType === "early_leave") {
        earlyLeaveCount += 1;
        earlyLeaveTotalMinutes += Number(req.earlyLeaveMinutes) || 0;
      } else if (dayType === "half_day") {
        halfDayCount += 1;
      } else {
        const days = Number(req.workingDays) || Number(req.days) || 1;
        if (days >= 1) fullDayCount += Math.round(days);
      }
    });
    const totalLeaveDaysConsumed = fullDayCount + halfDayCount * 0.5;
    return { fullDayCount, halfDayCount, earlyLeaveCount, earlyLeaveTotalMinutes, totalLeaveDaysConsumed };
  }, [requests, leaveReportMonth, leaveReportYear]);
  const paidPct = balance && balance.paidEntitled > 0 ? Math.min(100, Math.round((balance.paidUsed / balance.paidEntitled) * 100)) : 0;
  const probationConfirmed = Boolean(balance?.probation?.confirmationStatus === "confirmed");
  return (
    <>
      <PageHeader
        eyebrow="Time off"
        title="Leave"
        description="Plan time away and track your leave applications."
        action={
          <button className="primary-button" onClick={() => setDrawer(true)}>
            <Plus size={16} /> Apply leave
          </button>
        }
      />

      {scopes.length > 1 && (
        <div className="leave-scope-tabs">
          {scopes.map(tab => (
            <button key={tab.value} className={scope === tab.value ? "active" : ""} onClick={() => { setLoading(true); setError(""); setScope(tab.value); }}>
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {!probationConfirmed && balance && (
        <div className="probation-notice-card">
          <Clock3 size={18} />
          <div>
            <strong>Probation in progress</strong>
            <span>{balance.plan?.blockedReason || "Your paid leave balance unlocks once HR confirms your probation."}</span>
          </div>
        </div>
      )}

      <div className="leave-balances">
        <div>
          <span className="balance-icon teal"><Plane size={18} /></span>
          <span>Paid leave {balance?.plan?.fyLabel ? `· ${balance.plan.fyLabel}` : ""}</span>
          <strong>
            {balance?.paidAvailable ?? 0} <small>days</small>
          </strong>
          <div className="balance-meter">
            <i style={{ width: `${paidPct}%` }} />
          </div>
          <small>Used {balance?.paidUsed ?? 0} · Entitled {balance?.paidEntitled ?? 0}</small>
        </div>
        <div>
          <span className="balance-icon purple"><FileText size={18} /></span>
          <span>Unpaid leave taken</span>
          <strong>
            {balance?.unpaidApprovedCount ?? 0} <small>request(s)</small>
          </strong>
          <small style={{ visibility: "hidden" }}>—</small>
        </div>
        <div>
          <span className="balance-icon amber"><UsersRound size={18} /></span>
          <span>Reporting to</span>
          <strong style={{ fontSize: 14 }}>
            {balance?.manager ? `${balance.manager.firstName} ${balance.manager.lastName}` : "Not assigned"}
          </strong>
          {balance?.manager && <small>{balance.manager.employeeCode}</small>}
        </div>
      </div>

      <section className="content-card monthly-leave-report-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Monthly leave report</p>
            <h2>
              Monthly leave report —{" "}
              {new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(
                new Date(leaveReportYear, leaveReportMonth - 1),
              )}
            </h2>
          </div>
          <div className="month-control leave-report-month-control">
            <button
              type="button"
              onClick={() => {
                if (leaveReportMonth === 1) {
                  setLeaveReportMonth(12);
                  setLeaveReportYear((y) => y - 1);
                } else {
                  setLeaveReportMonth((m) => m - 1);
                }
              }}
            >
              ‹
            </button>
            <span>
              {new Intl.DateTimeFormat("en", { month: "short" }).format(
                new Date(leaveReportYear, leaveReportMonth - 1),
              )}{" "}
              {leaveReportYear}
            </span>
            <button
              type="button"
              onClick={() => {
                if (leaveReportMonth === 12) {
                  setLeaveReportMonth(1);
                  setLeaveReportYear((y) => y + 1);
                } else {
                  setLeaveReportMonth((m) => m + 1);
                }
              }}
            >
              ›
            </button>
          </div>
        </div>
        <div className="monthly-leave-kpi-strip">
          <article>
            <span>Full-day leaves</span>
            <strong>{monthlyLeaveReport.fullDayCount} <small>day{monthlyLeaveReport.fullDayCount === 1 ? "" : "s"}</small></strong>
          </article>
          <article>
            <span>Half-day leaves</span>
            <strong>{monthlyLeaveReport.halfDayCount} <small>instance{monthlyLeaveReport.halfDayCount === 1 ? "" : "s"}</small></strong>
          </article>
          <article>
            <span>Early leave</span>
            <strong>{monthlyLeaveReport.earlyLeaveCount} <small>instance{monthlyLeaveReport.earlyLeaveCount === 1 ? "" : "s"}</small></strong>
            {monthlyLeaveReport.earlyLeaveTotalMinutes > 0 && <small style={{color:"var(--color-muted)",fontSize:"11px",display:"block"}}>
              {Math.floor(monthlyLeaveReport.earlyLeaveTotalMinutes/60)}h {String(monthlyLeaveReport.earlyLeaveTotalMinutes%60).padStart(2,'0')}m total
            </small>}
          </article>
          <article>
            <span>Total leave days consumed</span>
            <strong>{monthlyLeaveReport.totalLeaveDaysConsumed} <small>day{monthlyLeaveReport.totalLeaveDaysConsumed === 1 ? "" : "s"}</small></strong>
          </article>
        </div>
      </section>

      <section className="content-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">History</p>
            <h2>{scope === "mine" ? "My leave requests" : scope === "team" ? "Team leave requests" : scope === "approvals" ? "Leave for your review" : "All leave requests"}</h2>
          </div>
        </div>
        {error && <StateMessage error>{error}</StateMessage>}
        {loading ? (
          <StateMessage>Loading requests…</StateMessage>
        ) : requests.length === 0 ? (
          <StateMessage>
            No leave requests yet. Your applications will appear here.
          </StateMessage>
        ) : (
          <div className="request-list leave-cards-list">
            {requests.map((item) => (
              <LeaveRequestCard
                key={item._id}
                item={item}
                currentUser={{ ...user, employeeId: currentEmployeeId }}
                onReview={review}
                onCancelLeave={handleOpenCancel}
                onAmendLeave={handleOpenAmend}
              />
            ))}
          </div>
        )}
      </section>

      {cancelOpen && (
        <CancelLeaveModal
          request={cancelRequest}
          onClose={() => { setCancelOpen(false); setCancelRequest(null); }}
          onCancelled={handleCancelled}
        />
      )}
      {amendOpen && (
        <AmendLeaveModal
          request={amendRequest}
          balance={balance}
          onClose={() => { setAmendOpen(false); setAmendRequest(null); }}
          onAmended={handleAmended}
        />
      )}
      {drawer && (
        <LeaveDrawer
          balance={balance}
          close={() => setDrawer(false)}
          saved={(request) => {
            setRequests(value => [request, ...value]);
            leaveApi.balance().then(setBalance).catch(() => {});
          }}
        />
      )}
    </>
  );
}

export function RequestsPage({ user, currentEmployeeId, onPendingCountChange }) {
  const elevatedCanReview = ["super_admin", "admin", "hr_admin", "manager"].includes(user.role);
  const dashboardMgrFlag = Boolean(user?.isReportingManager);
  const initialManagerState = elevatedCanReview || dashboardMgrFlag ? true : null;
  const [reportingManager, setReportingManager] = useState(initialManagerState);
  const canReview = elevatedCanReview || reportingManager === true;
  const elevatedDefaultScope = user.role === "manager" ? "team" : "all";
  const initialScope = elevatedCanReview
    ? elevatedDefaultScope
    : dashboardMgrFlag
    ? "team"
    : "mine";
  const [scope, setScope] = useState(initialScope);
  const [requests, setRequests] = useState([]),
    [cancelOpen, setCancelOpen] = useState(false),
    [cancelRequest, setCancelRequest] = useState(null),
    [loading, setLoading] = useState(true),
    [exporting, setExporting] = useState(false),
    [error, setError] = useState(""),
    [activeTab, setActiveTab] = useState("requests"),
    [reviewSummary, setReviewSummary] = useState(null),
    [reviewUserId, setReviewUserId] = useState("all"),
    [reviewMonth, setReviewMonth] = useState("all"),
    [selectedReviewCategory, setSelectedReviewCategory] = useState(""),
    [reviewLoading, setReviewLoading] = useState(false),
    [reviewError, setReviewError] = useState("");
  useEffect(() => {
    let active = true;
    let cancelled = false;
    let targetScope = scope;
    (async () => {
      try {
        setLoading(true);
        let resolvedItems = [];
        let resolvedMeta = {};
        // Manager auto-detect: if scope still 'mine' & we don't know yet →
        // use the meta flag from 'mine' response to auto-switch scope='team'.
        // This guarantees correct results even with a stale dashboard/user
        // object (e.g. old session after deploy adds flag field).
        if (targetScope === "mine" && reportingManager === null) {
          const mine = await leaveApi.list("mine");
          const mineItems = Array.isArray(mine?.items) ? mine.items : Array.isArray(mine) ? mine : [];
          const metaMgr = Boolean(mine?.meta?.isReportingManager);
          resolvedMeta = mine?.meta || {};
          if (metaMgr) {
            // Confirmed manager via leave meta (directReportsCount>0).
            // Now fetch the TEAM inbox to get Prachi's etc.
            const team = await leaveApi.list("team");
            const teamItems = Array.isArray(team?.items) ? team.items : Array.isArray(team) ? team : [];
            const seen = new Set();
            const combined = [];
            for (const item of teamItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
            for (const item of mineItems) { if (item && item._id && !seen.has(item._id)) { seen.add(item._id); combined.push(item); } }
            resolvedItems = combined;
            if (active && !cancelled) {
              setReportingManager(true);
              setScope("team");
            }
          } else {
            // Not a reporting manager → keep mine results only.
            resolvedItems = mineItems;
            if (active && !cancelled) setReportingManager(false);
          }
        } else {
          const list = await leaveApi.list(targetScope);
          resolvedItems = Array.isArray(list?.items) ? list.items : Array.isArray(list) ? list : [];
          resolvedMeta = list?.meta || {};
        }
        if (!active || cancelled) return;
        setRequests(resolvedItems);
        onPendingCountChange?.(resolvedItems.filter((item) => item.status === "pending").length);
      } catch (e) {
        if (active && !cancelled) setError(e.message);
      } finally {
        if (active && !cancelled) setLoading(false);
      }
    })();
    return () => { active = false; cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);
  useEffect(() => {
    if (activeTab !== "review") return undefined;
    let active = true;
    setReviewLoading(true);
    setReviewError("");
    const [filterYear, filterMonth] = reviewMonth === "all"
      ? [undefined, undefined]
      : reviewMonth.split("-").map(Number);
    leaveApi.reviewSummary(scope, { month: filterMonth, year: filterYear })
      .then((summary) => {
        if (!active) return;
        const employees = Array.isArray(summary?.employees) ? summary.employees : [];
        setReviewSummary({ ...summary, employees });
        setReviewUserId((current) =>
          current === "all" || employees.some((employee) => employee.employeeId === current)
            ? current
            : "all",
        );
      })
      .catch((e) => {
        if (active) setReviewError(e.message);
      })
      .finally(() => {
        if (active) setReviewLoading(false);
      });
    return () => { active = false; };
  }, [activeTab, scope, reviewMonth]);
  async function review(id, decision, note = "", extra = {}) {
    try {
      const updated = await leaveApi.review(id, decision, note, extra);
      setRequests((value) =>
        value.map((item) => (item._id === id ? { ...item, ...updated } : item)),
      );
      if (updated.status !== "pending") {
        onPendingCountChange?.(requests.filter((item) => item.status === "pending" && item._id !== id).length);
      }
    } catch (e) {
      setError(e.message);
      throw e;
    }
  }
  function handleOpenCancel(item) {
    setCancelRequest(item);
    setCancelOpen(true);
  }
  async function handleCancelled(id) {
    setCancelOpen(false);
    setCancelRequest(null);
    setRequests((value) =>
      value.map((item) => (item._id === id ? { ...item, status: "cancelled" } : item)),
    );
    try {
      const targetScope = scope;
      const list = await leaveApi.list(targetScope);
      const refreshed = Array.isArray(list?.items) ? list.items : Array.isArray(list) ? list : [];
      setRequests(refreshed);
      onPendingCountChange?.(refreshed.filter((item) => item.status === "pending").length);
    } catch (e) {
      setError(e.message);
    }
  }
  async function exportRequests() {
    setExporting(true);
    setError("");
    try {
      const { blob, fileName } = await leaveApi.exportExcel(scope);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  }
  const reviewMonthOptions = useMemo(() => {
    const options = [];
    const today = new Date();
    for (let index = 0; index < 18; index += 1) {
      const date = new Date(today.getFullYear(), today.getMonth() - index, 1);
      options.push({
        value: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`,
        label: new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(date),
      });
    }
    return options;
  }, []);
  const reviewMonthLabel = reviewMonth === "all"
    ? ""
    : reviewMonthOptions.find((option) => option.value === reviewMonth)?.label || "";
  const reviewEmployees = reviewSummary?.employees || [];
  const selectedReviewEmployee = reviewUserId === "all"
    ? null
    : reviewEmployees.find((employee) => employee.employeeId === reviewUserId) || null;
  const displayedLeaveCategories = selectedReviewEmployee?.categories || reviewSummary?.totals || {};
  const reviewCards = [
    { key: "paid_leave", title: "Paid leave", unit: "days", icon: CalendarDays },
    { key: "unpaid_leave", title: "Unpaid leave", unit: "days", icon: ReceiptText },
    { key: "early_leave", title: "Early leave", unit: "duration", icon: Clock3 },
  ];
  const selectedReviewCard = reviewCards.find((card) => card.key === selectedReviewCategory);
  const reviewDetails = selectedReviewCard
    ? (selectedReviewEmployee ? [selectedReviewEmployee] : reviewEmployees)
        .flatMap((employee) =>
          (employee.requestsByCategory?.[selectedReviewCategory] || []).map((item) => ({
            ...item,
            employeeName: item.employeeName || employee.name,
            employeeCode: item.employeeCode || employee.employeeCode,
          })),
        )
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Workflow"
        title="Requests"
        description={
          canReview
            ? "Review employee requests and keep work moving."
            : "Track the progress of requests you have submitted."
        }
        action={
          <button type="button" className="secondary-button" disabled={exporting || loading} onClick={exportRequests}>
            <Download size={15} /> {exporting ? "Preparing…" : "Download Excel"}
          </button>
        }
      />
      <section className="content-card request-inbox">
        {error && <StateMessage error>{error}</StateMessage>}
        <div className="request-tabs leave-review-tabs" role="tablist" aria-label="Request views">
          <button type="button" role="tab" aria-selected={activeTab === "requests"} className={activeTab === "requests" ? "active" : ""} onClick={() => setActiveTab("requests")}>Requests</button>
          <button type="button" role="tab" aria-selected={activeTab === "review"} className={activeTab === "review" ? "active" : ""} onClick={() => setActiveTab("review")}>Review</button>
        </div>
        {activeTab === "requests" ? (
          loading ? (
            <StateMessage>Loading inbox…</StateMessage>
          ) : requests.length === 0 ? (
            <StateMessage>
              You’re all caught up. There are no requests to show.
            </StateMessage>
          ) : (
            <div className="request-list leave-cards-list">
              {requests.map((item) => (
                <LeaveRequestCard
                  key={item._id}
                  item={item}
                  currentUser={{ ...user, employeeId: currentEmployeeId }}
                  onReview={review}
                  onCancelLeave={handleOpenCancel}
                />
              ))}
            </div>
          )
        ) : (
          <div className="leave-review-panel">
            {reviewError && <StateMessage error>{reviewError}</StateMessage>}
            {reviewLoading ? (
              <StateMessage>Loading leave review…</StateMessage>
            ) : (
              <>
                <div className="leave-review-toolbar">
                  <div className="leave-review-filters">
                    <label>
                      Filter by user
                      <select value={reviewUserId} onChange={(event) => setReviewUserId(event.target.value)}>
                      <option value="all">All users in this view</option>
                        {reviewEmployees.map((employee) => (
                          <option key={employee.employeeId} value={employee.employeeId}>
                            {employee.name}{employee.employeeCode ? ` · ${employee.employeeCode}` : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Filter by month
                      <select
                        value={reviewMonth}
                        onChange={(event) => { setReviewMonth(event.target.value); setSelectedReviewCategory(""); }}
                      >
                        <option value="all">All months</option>
                        {reviewMonthOptions.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <p>
                    {selectedReviewEmployee
                      ? `Leave totals for ${selectedReviewEmployee.name}.`
                      : "Totals for employees visible in the current Requests scope."}
                    {" "}{reviewMonthLabel ? `Showing ${reviewMonthLabel}.` : "Showing all months."}
                    {" "}Approved amounts are taken; pending amounts are awaiting approval.
                  </p>
                </div>
                <div className="leave-review-cards">
                  {reviewCards.map(({ key, title, unit, icon: Icon }) => {
                    const category = displayedLeaveCategories[key] || {
                      approved: { requests: 0, days: 0, minutes: 0 },
                      pending: { requests: 0, days: 0, minutes: 0 },
                      rejectedRequests: 0,
                    };
                    const amount = (entry) => unit === "duration"
                      ? formatLeaveDuration(entry?.minutes)
                      : formatLeaveDays(entry?.days);
                    return (
                      <button
                        type="button"
                        className={`leave-review-card ${key}${selectedReviewCategory === key ? " selected" : ""}`}
                        key={key}
                        onClick={() => setSelectedReviewCategory((current) => current === key ? "" : key)}
                        aria-expanded={selectedReviewCategory === key}
                        aria-controls="leave-review-details"
                      >
                        <header>
                          <span className="leave-review-icon"><Icon size={18} /></span>
                          <div><h3>{title}</h3><small>{selectedReviewEmployee ? selectedReviewEmployee.employeeCode : "All visible employees"}</small></div>
                        </header>
                        <div className="leave-review-statuses">
                          <div className="approved">
                            <span>Approved</span>
                            <strong>{amount(category.approved)}</strong>
                            <small>{category.approved?.requests || 0} requests</small>
                          </div>
                          <div className="pending">
                            <span>Pending</span>
                            <strong>{amount(category.pending)}</strong>
                            <small>{category.pending?.requests || 0} requests</small>
                          </div>
                        </div>
                        {category.rejectedRequests > 0 && (
                          <p className="leave-review-rejected">{category.rejectedRequests} rejected request{category.rejectedRequests === 1 ? "" : "s"}</p>
                        )}
                        <span className="leave-review-card-hint">{selectedReviewCategory === key ? "Hide application details" : "View application details"}</span>
                      </button>
                    );
                  })}
                </div>
                {selectedReviewCard && (
                  <section className="leave-review-details" id="leave-review-details">
                    <div className="leave-review-details-heading">
                      <div>
                        <h3>{selectedReviewCard.title} applications</h3>
                        <p>{selectedReviewEmployee ? `For ${selectedReviewEmployee.name}` : "For all visible employees"} · {reviewDetails.length} record{reviewDetails.length === 1 ? "" : "s"}</p>
                      </div>
                      <button type="button" className="secondary-button small" onClick={() => setSelectedReviewCategory("")}>Close details</button>
                    </div>
                    {reviewDetails.length === 0 ? (
                      <StateMessage>No applications found in this category.</StateMessage>
                    ) : (
                      <div className="leave-review-detail-list">
                        {reviewDetails.map((item) => (
                          <article className="leave-review-detail" key={`${item.id}-${item.employeeCode}`}>
                            <header>
                              <div>
                                <h4>{item.employeeName}{item.employeeCode ? ` · ${item.employeeCode}` : ""} — {capitalize(item.leaveType)}</h4>
                                <p>Applied {formatDateTime(item.appliedAt)}</p>
                              </div>
                              <StatusBadge status={item.status} />
                            </header>
                            <dl className="leave-review-detail-grid">
                              <div><dt>Leave dates</dt><dd>{formatDate(item.startDate)} – {formatDate(item.endDate)}</dd></div>
                              <div><dt>Leave type</dt><dd>{capitalize(item.dayType)} · {item.workingDays} working day{item.workingDays === 1 ? "" : "s"} ({item.days} day{item.days === 1 ? "" : "s"} requested)</dd></div>
                              {selectedReviewCategory !== "early_leave" && (
                                <div><dt>Paid / unpaid split</dt><dd>{item.payments.paidDays} paid · {item.payments.unpaidDays} unpaid</dd></div>
                              )}
                              {selectedReviewCategory === "early_leave" && (
                                <div><dt>Early-leave duration</dt><dd>{formatLeaveDuration(item.earlyLeaveMinutes)}</dd></div>
                              )}
                              <div><dt>Applied on</dt><dd>{formatDateTime(item.appliedAt)}</dd></div>
                              <div><dt>Reason</dt><dd>{item.reason || "—"}</dd></div>
                              {item.reviewNote && <div><dt>Review note</dt><dd>{item.reviewNote}</dd></div>}
                              {item.conversionReason && <div><dt>Leave conversion</dt><dd>{item.conversionReason}</dd></div>}
                              {item.hrCompensationDecision && <div><dt>Early-leave decision</dt><dd>{capitalize(item.hrCompensationDecision)}</dd></div>}
                              {item.cancelledAt && <div><dt>Cancelled</dt><dd>{formatDateTime(item.cancelledAt)}{item.cancellationReason ? ` · ${item.cancellationReason}` : ""}</dd></div>}
                              {item.payments.mode && selectedReviewCategory !== "early_leave" && (
                                <div><dt>Paid-leave balance</dt><dd>{item.payments.mode} · {item.payments.balanceBefore} before · {item.payments.balanceAfter} after</dd></div>
                              )}
                            </dl>
                            {item.approvalSteps.length > 0 && (
                              <div className="leave-review-approval-history">
                                <strong>Approval history</strong>
                                <ol>
                                  {item.approvalSteps.map((step, index) => (
                                    <li key={`${step.role}-${index}`}>
                                      <span>{capitalize(step.role)}: {capitalize(step.status)}</span>
                                      {step.actedAt && <small>{formatDateTime(step.actedAt)}</small>}
                                      {step.comment && <p>{step.comment}</p>}
                                    </li>
                                  ))}
                                </ol>
                              </div>
                            )}
                            {item.systemGenerated && <p className="leave-review-system-note">System-generated leave record</p>}
                          </article>
                        ))}
                      </div>
                    )}
                  </section>
                )}
                {!reviewSummary && !reviewError && (
                  <StateMessage>No leave review data is available for this scope.</StateMessage>
                )}
              </>
            )}
          </div>
        )}
      </section>
      {cancelOpen && (
        <CancelLeaveModal
          request={cancelRequest}
          onClose={() => { setCancelOpen(false); setCancelRequest(null); }}
          onCancelled={handleCancelled}
        />
      )}
    </>
  );
}

export function PeoplePage({ user }) {
  const navigate = useNavigate();
  const [employees, setEmployees] = useState([]),
    [query, setQuery] = useState(""),
    [loading, setLoading] = useState(true),
    [exporting, setExporting] = useState(false),
    [error, setError] = useState(""),
    [announcingId, setAnnouncingId] = useState(null);
  function load(search = "") {
    setLoading(true);
    employeeApi
      .list(search)
      .then(setEmployees)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }
  useEffect(() => {
    employeeApi
      .list()
      .then(setEmployees)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  function search(event) {
    event.preventDefault();
    load(query);
  }
  async function exportEmployees() {
    setExporting(true);
    setError("");
    try {
      const { blob, fileName } = await employeeApi.exportExcel();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setExporting(false);
    }
  }
  async function quickAnnounceEmployee(emp, force = true) {
    if (!emp?._id) return;
    setAnnouncingId(emp._id);
    try {
      await employeeApi.announceTeam(emp._id, force);
      setTimeout(() => window.alert(`📣 Team announcement sent for ${emp.firstName || ''} ${emp.lastName || ''}`), 50);
    } catch (err) {
      setError(err.message);
    } finally {
      setTimeout(() => setAnnouncingId(null), 2000);
    }
  }
  const canManagePeople = ['super_admin','admin','hr_admin'].includes(user?.role);
  return (
    <>
      <PageHeader
        eyebrow="Team"
        title="People"
        description={`${employees.length} employees in your organization.`}
        action={canManagePeople ?
          <div className="attendance-page-actions">
            <button className="secondary-button" disabled={exporting} onClick={exportEmployees}>
              <Download size={16} /> {exporting ? "Exporting…" : "Export Excel"}
            </button>
            <button className="primary-button" onClick={() => navigate("/people/new")}>
              <Plus size={16} /> Add employee
            </button>
          </div>
        : null}
      />
      <section className="content-card">
        <div className="people-toolbar">
          <form onSubmit={search}>
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, email or employee ID"
            />
          </form>
          <button className="secondary-button">
            <Filter size={15} /> Filters
          </button>
        </div>
        {error ? (
          <StateMessage error>{error}</StateMessage>
        ) : loading ? (
          <StateMessage>Loading employees…</StateMessage>
        ) : (
          <div className="employee-grid">
            {employees.map((employee) => (
              <article className="employee-card" key={employee._id}>
                <span className="employee-avatar">
                  {employee.firstName[0]}
                  {employee.lastName[0]}
                </span>
                <div>
                  <h3>
                    {employee.firstName} {employee.lastName}
                  </h3>
                  <p>{employee.employeeCode}</p>
                </div>
                <StatusBadge status={employee.employeeStatus} />
                <dl>
                  <div>
                    <dt>Department</dt>
                    <dd>{employee.department}</dd>
                  </div>
                  <div>
                    <dt>Designation</dt>
                    <dd>{employee.designation}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{employee.workLocation}</dd>
                  </div>
                </dl>
                {canManagePeople && <div className="employee-card-actions"><button onClick={() => navigate(`/people/${employee._id}/edit`)}>Edit details <ArrowRight size={14} /></button><button onClick={() => navigate(`/people/${employee._id}/biometrics`)}>Re-enroll face <ArrowRight size={14} /></button><button disabled={announcingId === employee._id} onClick={(e) => { e.preventDefault(); e.stopPropagation(); quickAnnounceEmployee(employee, true); }} style={{ border: '1px solid #bbf7d0', color: '#065f46', background: 'linear-gradient(180deg,#f0fdf4,#ecfeff)', fontWeight: 750 }}><Megaphone size={14} /> {announcingId === employee._id ? 'Sending…' : 'Announce'}</button></div>}
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export function EmployeeEditPage({ employeeId, user }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [managers, setManagers] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmModal, setConfirmModal] = useState(false);
  const [confirmForm, setConfirmForm] = useState({ reviewNote: "", confirmationDate: new Date().toISOString().slice(0, 10), updateEmploymentType: true });
  const [confirming, setConfirming] = useState(false);
  const [announcing, setAnnouncing] = useState(false);
  const [announceMsg, setAnnounceMsg] = useState("");
  useEffect(() => {
    Promise.all([employeeApi.get(employeeId), employeeApi.list()])
      .then(([employee, list]) => {
        const joining = employee.joiningDate ? new Date(employee.joiningDate).toISOString().slice(0, 10) : "";
        const probationBase = employee.probation || { durationMonths: 3, expectedEndDate: null, confirmationStatus: "in_probation", confirmedAt: null, confirmationNote: "" };
        const autoExpected = probationBase.expectedEndDate
          ? new Date(probationBase.expectedEndDate).toISOString().slice(0, 10)
          : expectedProbationEnd(joining, probationBase.durationMonths || 3);
        setForm({
          ...employee,
          dateOfBirth: employee.dateOfBirth ? new Date(employee.dateOfBirth).toISOString().slice(0, 10) : "",
          joiningDate: joining,
          gender: employee.gender || "not_specified",
          shift: employee.shift || { name: "General Shift", startTime: "10:00", endTime: "18:30", graceMinutes: 15 },
          probation: { ...probationBase, expectedEndDate: autoExpected || probationBase.expectedEndDate },
          leavePlan: employee.leavePlan || { annualPaidLeaves: 18, cycleStartMonth: 4, accrualMode: "grant_on_confirmation" },
          role: employee.role || "employee",
          manager: employee.manager ? (typeof employee.manager === "object" ? employee.manager._id : employee.manager) : "",
        });
        setManagers(list.filter(item => String(item._id) !== String(employeeId)));
      })
      .catch(requestError => setError(requestError.message));
  }, [employeeId]);
  const update = (field, value) => setForm(current => {
    const next = { ...current, [field]: value };
    if (field === "joiningDate" && next.probation) {
      const auto = expectedProbationEnd(value, next.probation.durationMonths);
      if (auto) next.probation = { ...next.probation, expectedEndDate: auto };
    }
    return next;
  });
  const updateNested = (root, field, value) => setForm(current => {
    const nextRoot = { ...current[root], [field]: value };
    const next = { ...current, [root]: nextRoot };
    if (root === "probation" && field === "durationMonths" && next.joiningDate) {
      const auto = expectedProbationEnd(next.joiningDate, value);
      if (auto) next.probation = { ...next.probation, expectedEndDate: auto };
    }
    return next;
  });
  const confirmProbationStatus = employeeApi && employeeApi.confirmProbation;
  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const payload = {
        employeeCode: form.employeeCode.trim().toUpperCase(),
        firstName: form.firstName,
        lastName: form.lastName,
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender,
        officialEmail: form.officialEmail,
        personalEmail: form.personalEmail || "",
        mobile: form.mobile || "",
        department: form.department || "General",
        designation: form.designation || "Employee",
        branch: form.branch || "Head Office",
        workLocation: form.workLocation || "Main Office",
        joiningDate: form.joiningDate,
        employmentType: form.employmentType,
        employeeStatus: form.employeeStatus,
        role: form.role,
        manager: form.manager || null,
        probation: form.probation,
        leavePlan: form.leavePlan,
        shift: { ...form.shift, graceMinutes: Number(form.shift.graceMinutes) },
      };
      await employeeApi.update(employeeId, payload);
      navigate("/people");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }
  async function confirmProbation() {
    setConfirming(true);
    setError("");
    try {
      const updated = await employeeApi.confirmProbation(employeeId, confirmForm);
      setForm(current => ({ ...current, probation: updated.probation, employmentType: updated.employmentType }));
      setConfirmModal(false);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setConfirming(false);
    }
  }
  async function announceTeam(force = true) {
    setAnnouncing(true);
    setError("");
    setAnnounceMsg("");
    try {
      const res = await employeeApi.announceTeam(employeeId, force);
      if (res && res.success && res.data) {
        setAnnounceMsg(`📣 Announcement sent · ${res.data.emailedCount || 0} emails · ${res.data.notifiedCount || 0} dashboard notifications`);
      } else if (res && res.skipped) {
        setAnnounceMsg(`⏳ ${res.reason || 'Recently sent. Use "Force" to re-send.'}`);
      } else {
        setAnnounceMsg("✅ Announcement complete.");
      }
      setTimeout(() => setAnnounceMsg(""), 9000);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setAnnouncing(false);
    }
  }
  if (error && !form) return <><button className="back-link" onClick={() => navigate("/people")}><ArrowLeft size={15} /> Back to employees</button><StateMessage error>{error}</StateMessage></>;
  if (!form) return <StateMessage>Loading employee details…</StateMessage>;
  const probationStatus = form.probation?.confirmationStatus || "in_probation";
  const confirmed = probationStatus === "confirmed";
  const canConfirm = ["super_admin", "hr_admin"].includes(user?.role) && !confirmed && confirmProbationStatus;
  const selectedManager = typeof form.manager === "object" ? form.manager?._id : form.manager;
  const canAssignAdminRoles = ["super_admin", "admin"].includes(user?.role);
  const protectedRole = ["super_admin", "admin"].includes(form.role);
  const canAnnounceTeam = ["super_admin", "admin", "hr_admin"].includes(user?.role);
  return (
    <>
      <button className="back-link" onClick={() => navigate("/people")}>
        <ArrowLeft size={15} /> Back to employees
      </button>
      <PageHeader
        eyebrow="People · Employee record"
        title={`Edit ${form.firstName} ${form.lastName}`}
        description={`${form.employeeCode} · Update personal, employment and shift details.`}
      />
      {canAnnounceTeam && (
        <div className="info-banner" style={{ margin: '14px 0 18px', padding: '12px 16px', borderRadius: '14px', border: '1px solid #dce9e6', background: 'linear-gradient(180deg,#f0f9f4,#eff6fb)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', letterSpacing: '-.1px' }}>📣 Team announcement</div>
            <div style={{ fontSize: '12px', color: '#475569', lineHeight: '1.6' }}>Send a BCC email + in-app notification blast to ALL active staff introducing this employee. Works for already-registered employees too.</div>
            {announceMsg && <div style={{ fontSize: '12px', color: '#065f46', fontWeight: '750', marginTop: '2px' }}>{announceMsg}</div>}
            {form.teamAnnouncementCount ? <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>Previously sent {form.teamAnnouncementCount} time{form.teamAnnouncementCount === 1 ? '' : 's'}{form.teamAnnouncementLastSentAt ? ` · last ${new Date(form.teamAnnouncementLastSentAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Kolkata' })}` : ''}</div> : null}
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" className="primary-button" onClick={() => announceTeam(true)} disabled={announcing} style={{ background: 'linear-gradient(135deg,#065f46,#10b981,#22c55e)', border: 'none' }}>
              <Megaphone size={15} /> {announcing ? 'Sending…' : 'Announce to all staff'}
            </button>
          </div>
        </div>
      )}
      <form className="onboarding-form employee-edit-form" onSubmit={save}>
        <aside className="onboarding-steps">
          <div className="active"><span>01</span><div><strong>Personal details</strong><small>Identity and contact information</small></div></div>
          <div><span>02</span><div><strong>Job & Manager</strong><small>Reporting, role, probation</small></div></div>
          <div><span>03</span><div><strong>Shift & Leave plan</strong><small>Schedule and benefits</small></div></div>
        </aside>
        <div className="onboarding-content">
          <section className="form-section">
            <div className="form-section-title">
              <span><UserRound size={18} /></span>
              <div><h2>Personal details</h2><p>Fields used in the employee profile and workforce dashboard.</p></div>
            </div>
            <div className="field-grid">
              <label>Employee number *<input required value={form.employeeCode} onChange={e => update("employeeCode", e.target.value.toUpperCase())} /></label>
              <label>Gender *
                <select required value={form.gender} onChange={e => update("gender", e.target.value)}>
                  <option value="not_specified">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </label>
              <label>First name *<input required value={form.firstName} onChange={e => update("firstName", e.target.value)} /></label>
              <label>Last name *<input required value={form.lastName} onChange={e => update("lastName", e.target.value)} /></label>
              <label>Date of birth<input type="date" max={new Date().toISOString().slice(0, 10)} value={form.dateOfBirth} onChange={e => update("dateOfBirth", e.target.value)} /></label>
              <label>Mobile<input value={form.mobile || ""} onChange={e => update("mobile", e.target.value)} /></label>
              <label>Official email *<input required type="email" value={form.officialEmail} onChange={e => update("officialEmail", e.target.value)} /></label>
              <label>Personal email<input type="email" value={form.personalEmail || ""} onChange={e => update("personalEmail", e.target.value)} /></label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span><BriefcaseBusiness size={18} /></span>
              <div><h2>Job & Manager</h2><p>Reporting structure and employment configuration.</p></div>
            </div>
            <div className="field-grid">
              <label>Department<input value={form.department || ""} onChange={e => update("department", e.target.value)} /></label>
              <label>Designation<input value={form.designation || ""} onChange={e => update("designation", e.target.value)} /></label>
              <label>Branch<input value={form.branch || ""} onChange={e => update("branch", e.target.value)} /></label>
              <label>Work location<input value={form.workLocation || ""} onChange={e => update("workLocation", e.target.value)} /></label>
              <label>Joining date *<input required type="date" value={form.joiningDate} onChange={e => update("joiningDate", e.target.value)} /></label>
              <label>Employment type
                <select value={form.employmentType} onChange={e => update("employmentType", e.target.value)}>
                  <option value="permanent">Permanent</option>
                  <option value="probation">Probation</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                  <option value="consultant">Consultant</option>
                </select>
              </label>
              <label>Employee status
                <select value={form.employeeStatus} onChange={e => update("employeeStatus", e.target.value)}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="notice_period">Notice period</option>
                  <option value="resigned">Resigned</option>
                  <option value="terminated">Terminated</option>
                </select>
              </label>
              <label>Application role *
                <select required value={form.role} disabled={protectedRole && !canAssignAdminRoles} onChange={e => update("role", e.target.value)}>
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="hr_admin">HR Admin</option>
                  <option value="finance_admin">Finance Admin</option>
                  <option value="it_admin">IT Admin</option>
                  {canAssignAdminRoles && <option value="admin">Admin</option>}
                  {canAssignAdminRoles && <option value="super_admin">Super Admin</option>}
                  {!canAssignAdminRoles && protectedRole && <option value={form.role}>{form.role === "super_admin" ? "Super Admin" : "Admin"}</option>}
                </select>
                {protectedRole && !canAssignAdminRoles && <small>Only an Admin or Super Admin can change this role.</small>}
                <small>Tip: when this employee is assigned as another employee's Reporting Manager, their application role is automatically promoted to Manager if still set to Employee.</small>
              </label>
              <label>Reporting manager
                <select value={selectedManager || ""} onChange={e => update("manager", e.target.value || null)}>
                  <option value="">No manager assigned</option>
                  {managers.map(m => (
                    <option key={m._id} value={m._id}>
                      {m.firstName} {m.lastName} · {m.designation || "Employee"}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div style={{ display: "grid", gap: 12, marginTop: 18 }}>
              <div className="field-grid" style={{ gridTemplateColumns: "repeat(2, minmax(0,1fr))", gap: 14 }}>
                <label>
                  Probation duration (months)
                  <input
                    type="number"
                    min="1"
                    max="24"
                    value={form.probation?.durationMonths ?? 3}
                    disabled={confirmed}
                    onChange={e => updateNested("probation", "durationMonths", Math.max(1, Math.min(24, Number(e.target.value) || 0)))}
                  />
                </label>
                <label>
                  Expected probation end (auto-calculated)
                  <input
                    type="date"
                    value={form.probation?.expectedEndDate || expectedProbationEnd(form.joiningDate, form.probation?.durationMonths || 3)}
                    disabled
                    aria-readonly="true"
                    title="Joining date + probation duration months"
                  />
                </label>
              </div>
              <div className={`probation-card ${confirmed ? "confirmed" : ""}`}>
                <div className="probation-card-header">
                  <div>
                    <p className="eyebrow">Probation tracking</p>
                    <h3>{form.probation?.durationMonths || 0} months · Ends {form.probation?.expectedEndDate ? formatDate(form.probation.expectedEndDate) : "—"}</h3>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <StatusBadge status={confirmed ? "approved" : "pending"} label={confirmed ? "Confirmed" : capitalize(probationStatus.replace("_", " "))} />
                    {canConfirm && (
                      <button
                        type="button"
                        className="primary-button"
                        onClick={() => {
                          const autoDate = expectedProbationEnd(form.joiningDate, form.probation?.durationMonths || 3);
                          const today = new Date().toISOString().slice(0, 10);
                          setConfirmForm({
                            reviewNote: confirmForm.reviewNote,
                            confirmationDate: autoDate || today,
                            updateEmploymentType: confirmForm.updateEmploymentType ?? true,
                          });
                          setConfirmModal(true);
                        }}
                      >
                        <Check size={14} /> Confirm probation
                      </button>
                    )}
                  </div>
                </div>
                <div className="probation-meta">
                  <div>
                    <span>Status</span>
                    <strong>{capitalize(probationStatus.replaceAll("_", " "))}</strong>
                  </div>
                  <div>
                    <span>Confirmed on</span>
                    <strong>{form.probation?.confirmedAt ? formatDate(form.probation.confirmedAt) : "—"}</strong>
                  </div>
                  <div>
                    <span>Confirmation note</span>
                    <strong>{form.probation?.confirmationNote || "No notes yet."}</strong>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span><Clock3 size={18} /></span>
              <div><h2>Shift & Leave plan</h2><p>Working schedule and annual paid leave configuration.</p></div>
            </div>
            <div className="field-grid">
              <label>Shift name<input required value={form.shift.name} onChange={e => updateNested("shift", "name", e.target.value)} /></label>
              <label>Grace period (minutes)<input required type="number" min="0" max="180" value={form.shift.graceMinutes} onChange={e => updateNested("shift", "graceMinutes", e.target.value)} /></label>
              <label>Start time<input required type="time" value={form.shift.startTime} onChange={e => updateNested("shift", "startTime", e.target.value)} /></label>
              <label>End time<input required type="time" value={form.shift.endTime} onChange={e => updateNested("shift", "endTime", e.target.value)} /></label>
              <label>Annual paid leaves<input type="number" min="0" max="60" value={form.leavePlan.annualPaidLeaves} onChange={e => updateNested("leavePlan", "annualPaidLeaves", Number(e.target.value))} /></label>
              <label>FY start month
                <select value={form.leavePlan.cycleStartMonth} onChange={e => updateNested("leavePlan", "cycleStartMonth", Number(e.target.value))}>
                  {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((label, idx) => (
                    <option key={idx + 1} value={idx + 1}>{label}</option>
                  ))}
                </select>
              </label>
              <label>Accrual mode
                <select value={form.leavePlan.accrualMode} onChange={e => updateNested("leavePlan", "accrualMode", e.target.value)}>
                  <option value="grant_on_confirmation">Grant on probation confirmation (pro-rated)</option>
                  <option value="monthly_1_5">Monthly accrual 1.5 days</option>
                </select>
              </label>
            </div>
          </section>

          {error && <StateMessage error>{error}</StateMessage>}
          <div className="onboarding-actions">
            <button type="button" className="secondary-button" onClick={() => navigate("/people")}>Cancel</button>
            <button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Save employee details"}</button>
          </div>
        </div>
      </form>

      {confirmModal && (
        <div className="drawer-layer">
          <button className="drawer-backdrop" onClick={() => !confirming && setConfirmModal(false)} />
          <aside className="form-drawer">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">HR action</p>
                <h2>Confirm probation</h2>
              </div>
              <button onClick={() => !confirming && setConfirmModal(false)} disabled={confirming}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingTop: 20 }}>
              <div style={{ padding: 14, background: "#f2f8f6", border: "1px solid #dce9e5", borderRadius: 10 }}>
                <p style={{ fontSize: 9.5, margin: 0, color: "#52706a" }}>Employee</p>
                <strong style={{ fontSize: 11 }}>{form.firstName} {form.lastName} · {form.employeeCode}</strong>
              </div>
              <label>
                Confirmation date
                <input type="date" value={confirmForm.confirmationDate} onChange={e => setConfirmForm({ ...confirmForm, confirmationDate: e.target.value })} />
              </label>
              <label>
                Note for the employee
                <textarea rows="4" value={confirmForm.reviewNote} onChange={e => setConfirmForm({ ...confirmForm, reviewNote: e.target.value })} placeholder="Share confirmation highlights or welcome note (optional)" />
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 8, flexDirection: "row", cursor: "pointer" }}>
                <input type="checkbox" checked={confirmForm.updateEmploymentType} onChange={e => setConfirmForm({ ...confirmForm, updateEmploymentType: e.target.checked })} />
                <span style={{ fontSize: 10.5 }}>Mark employment type as Permanent after confirmation</span>
              </label>
              {error && <StateMessage error>{error}</StateMessage>}
              <div className="drawer-actions">
                <button type="button" className="secondary-button" onClick={() => setConfirmModal(false)} disabled={confirming}>Cancel</button>
                <button type="button" className="primary-button" onClick={confirmProbation} disabled={confirming}>
                  {confirming ? "Confirming…" : "Confirm probation"}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}

export function OrganizationChartPage() {
  const [employees,setEmployees]=useState([]),[search,setSearch]=useState(''),[department,setDepartment]=useState(''),[collapsed,setCollapsed]=useState(()=>new Set()),[loading,setLoading]=useState(true),[error,setError]=useState('');
  useEffect(()=>{let active=true;employeeApi.organizationChart().then(items=>{if(active)setEmployees(items)}).catch(requestError=>{if(active)setError(requestError.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[])
  const chart=useMemo(()=>{
    const employeeById=new Map(employees.map(item=>[String(item._id),item]));
    const normalizedSearch=search.trim().toLowerCase();
    const directMatches=employees.filter(item=>(!department||item.department===department)&&(!normalizedSearch||`${item.firstName||''} ${item.lastName||''} ${item.employeeCode||''} ${item.designation||''} ${item.department||''}`.toLowerCase().includes(normalizedSearch)));
    const visibleIds=new Set();
    directMatches.forEach(item=>{let current=item,guard=0;while(current&&guard++<=employees.length){const id=String(current._id);if(visibleIds.has(id))break;visibleIds.add(id);current=current.manager?employeeById.get(String(current.manager)):null}});
    const visible=employees.filter(item=>visibleIds.has(String(item._id)));
    const children=new Map();
    visible.forEach(item=>{const managerId=item.manager&&visibleIds.has(String(item.manager))?String(item.manager):'root';children.set(managerId,[...(children.get(managerId)||[]),item])});
    children.forEach(items=>items.sort((left,right)=>`${left.firstName||''} ${left.lastName||''}`.localeCompare(`${right.firstName||''} ${right.lastName||''}`)));
    let roots=children.get('root')||[];if(!roots.length&&visible.length)roots=visible;
    return {children,roots,visible,directMatchIds:new Set(directMatches.map(item=>String(item._id)))};
  },[employees,search,department]);
  const departments=useMemo(()=>[...new Set(employees.map(item=>item.department).filter(Boolean))].sort(),[employees]);
  const toggleBranch=id=>setCollapsed(current=>{const next=new Set(current);next.has(id)?next.delete(id):next.add(id);return next});
  const clearFilters=()=>{setSearch('');setDepartment('')};
  const treeNode=(employee,level=0,trail=new Set())=>{
    const id=String(employee._id),nextTrail=new Set(trail).add(id),reports=(chart.children.get(id)||[]).filter(item=>!nextTrail.has(String(item._id))),isCollapsed=collapsed.has(id),isMatch=chart.directMatchIds.has(id);
    return <li key={id}><div className={`org-node${isMatch&&(search||department)?' is-match':''}`}><article className="org-person-card"><div className="org-card-top"><span className="org-level-label">Level {level+1}</span><i className={`org-status status-${employee.employeeStatus||'inactive'}`}>{capitalize(employee.employeeStatus)}</i></div><div className="org-person-main">{employee.profilePhoto?<img src={employee.profilePhoto} alt=""/>:<span className="org-avatar">{`${employee.firstName?.[0]||''}${employee.lastName?.[0]||''}`}</span>}<div><strong>{`${employee.firstName||''} ${employee.lastName||''}`.trim()||'Employee information unavailable'}</strong><small>{employee.designation||'Designation not assigned'}</small></div></div><div className="org-person-meta"><span>{employee.department||'Department not assigned'}</span><span>{employee.employeeCode||'No employee ID'}</span><span>{employee.workLocation||'Location not assigned'}</span></div><div className="org-report-count"><Network size={13}/><span>{reports.length} direct {reports.length===1?'report':'reports'}</span></div></article>{reports.length>0&&<button type="button" className="org-branch-toggle" onClick={()=>toggleBranch(id)} aria-label={`${isCollapsed?'Expand':'Collapse'} reports for ${employee.firstName||'employee'}`} aria-expanded={!isCollapsed}>{isCollapsed?<ChevronRight size={14}/>:<ChevronDown size={14}/>}</button>}</div>{reports.length>0&&!isCollapsed&&<ul>{reports.map(item=>treeNode(item,level+1,nextTrail))}</ul>}</li>;
  };
  return <><PageHeader eyebrow="Team · Reporting structure" title="Organization Chart" description="Explore leadership, managers and reporting relationships across Ananttattva Private Limited."/><section className="card org-chart-card"><div className="org-chart-toolbar"><label><Search size={16}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search name, employee ID or role"/></label><select value={department} onChange={event=>setDepartment(event.target.value)}><option value="">All departments</option>{departments.map(item=><option key={item}>{item}</option>)}</select>{(search||department)&&<button type="button" className="org-clear-filter" onClick={clearFilters}>Clear filters</button>}</div>{!loading&&!error&&<div className="org-chart-summary"><div><strong>{chart.visible.length}</strong><span>People shown</span></div><div><strong>{chart.roots.length}</strong><span>Top-level leaders</span></div><div><strong>{new Set(chart.visible.map(item=>item.department).filter(Boolean)).size}</strong><span>Departments</span></div><p><i/> Reporting line <small>Use the arrow below a manager to collapse or expand their team.</small></p></div>}{error?<StateMessage error>{error}</StateMessage>:loading?<StateMessage>Building organization tree…</StateMessage>:chart.visible.length?<div className="org-tree-viewport"><div className="org-forest">{chart.roots.map(root=><ul className="org-tree" key={root._id}>{treeNode(root)}</ul>)}</div></div>:<div className="empty-state"><Network size={28}/><strong>No organization relationships found</strong><span>{search||department?'No employees match the current filters.':'Assign reporting managers from employee profiles to build the chart.'}</span>{(search||department)&&<button className="secondary-button" onClick={clearFilters}>Clear filters</button>}</div>}</section></>;
}

export function EmployeeOnboardingPage({ user }) {
  const navigate = useNavigate();
  const todayIso = new Date().toISOString().slice(0, 10);
  const [skipBiometric, setSkipBiometric] = useState(false);
  const [form, setForm] = useState(() => ({
    employeeCode: `EMP${String(Date.now()).slice(-5)}`,
    firstName: "",
    lastName: "",
    dateOfBirth: "",
    gender: "not_specified",
    officialEmail: "",
    personalEmail: "",
    mobile: "",
    department: "",
    designation: "",
    branch: "Head Office",
    workLocation: "Main Office",
    joiningDate: todayIso,
    employmentType: "probation",
    employeeStatus: "active",
    manager: "",
    temporaryPassword: "Welcome@123",
    role: "employee",
    profilePhoto: "",
    biometricTemplate: [],
    biometricSamples: [],
    probation: { durationMonths: 3, confirmationStatus: "in_probation" },
    leavePlan: { annualPaidLeaves: 18, cycleStartMonth: 4, accrualMode: "grant_on_confirmation" },
    shift: { name: "General Shift", startTime: "10:00", endTime: "18:30", graceMinutes: 15 },
  }));
  const [managers, setManagers] = useState([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  useEffect(() => {
    employeeApi.list().then(setManagers).catch(() => setManagers([]));
  }, []);
  const update = (field, value) =>
    setForm((current) => {
      const next = { ...current, [field]: value };
      if (field === "joiningDate" && next.probation) {
        const auto = expectedProbationEnd(value, next.probation.durationMonths || 3);
        if (auto) next.probation = { ...next.probation, expectedEndDate: auto };
      }
      return next;
    });
  const updateNested = (root, field, value) =>
    setForm(current => {
      const nextRoot = { ...current[root], [field]: value };
      const next = { ...current, [root]: nextRoot };
      if (root === "probation" && field === "durationMonths" && next.joiningDate) {
        const auto = expectedProbationEnd(next.joiningDate, value);
        if (auto) next.probation = { ...next.probation, expectedEndDate: auto };
      }
      return next;
    });
  async function submit(event) {
    event.preventDefault();
    if (!SERVER_FACE_ENABLED && !skipBiometric && (!form.profilePhoto || form.biometricTemplate.length < 128 || form.biometricSamples.length !== 3)) {
      setError(
        "Biometric face enrollment is required before creating the employee.",
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const {biometricTemplate,biometricSamples,profilePhoto,...nonBiometricForm}=form;
      const payload = {
        ...(SERVER_FACE_ENABLED || skipBiometric ? nonBiometricForm : {...nonBiometricForm,profilePhoto,biometricTemplate,biometricSamples}),
        manager: form.manager || null,
        employmentType: form.employmentType,
        employeeStatus: form.employeeStatus,
      };
      if (form.employmentType === "probation" && !form.probation.expectedEndDate && form.joiningDate) {
        const auto = expectedProbationEnd(form.joiningDate, form.probation.durationMonths || 3);
        if (auto) payload.probation = { ...form.probation, expectedEndDate: auto };
      }
      const created=await employeeApi.create(payload);
      navigate(SERVER_FACE_ENABLED?`/people/${created._id}/biometrics`:"/people");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!form.profilePhoto && !SERVER_FACE_ENABLED && !skipBiometric)
    return (
      <>
        <button className="back-link" onClick={() => navigate("/people")}>
          <ArrowLeft size={15} /> Back to employees
        </button>
        <PageHeader
          eyebrow="People · Onboarding"
          title="Enroll employee face"
          description="Capture a live reference face before entering employment and account details."
        />
        <section className="content-card biometric-step-card">
          <BiometricEnrollment
            value={form}
            onChange={(data) => setForm((current) => ({ ...current, ...data }))}
          />
          <div className="enrollment-skip">
            <span>Camera unavailable? You can create the employee now and enroll their face later.</span>
            <button type="button" className="secondary-button" onClick={() => setSkipBiometric(true)}>
              Continue without camera <ArrowRight size={15} />
            </button>
          </div>
          <div className="biometric-privacy-note">
            <ShieldCheck size={17} />
            <p>
              <strong>Biometric privacy</strong>
              <span>
                The face-recognition embedding is used only for attendance identity
                verification. Restrict access and apply your organization’s
                retention policy.
              </span>
            </p>
          </div>
        </section>
      </>
    );
  return (
    <>
      <button className="back-link" onClick={() => navigate("/people")}>
        <ArrowLeft size={15} /> Back to employees
      </button>
      <PageHeader
        eyebrow="People · Onboarding"
        title="Add employee"
        description="Create the employee profile, set reporting, and secure login account together."
      />
      <form className="onboarding-form" onSubmit={submit}>
        <aside className="onboarding-steps">
          <div className="active">
            <span>01</span>
            <div>
              <strong>Personal</strong>
              <small>Identity and contacts</small>
            </div>
          </div>
          <div>
            <span>02</span>
            <div>
              <strong>Work setup</strong>
              <small>Manager, role, branch</small>
            </div>
          </div>
          <div>
            <span>03</span>
            <div>
              <strong>Benefits</strong>
              <small>Probation & leave plan</small>
            </div>
          </div>
          <div>
            <span>04</span>
            <div>
              <strong>Account</strong>
              <small>Role, password, shift</small>
            </div>
          </div>
        </aside>
        <div className="onboarding-content">
          <section className="form-section">
            <div className="form-section-title">
              <span>
                <UserRound size={18} />
              </span>
              <div>
                <h2>Personal details</h2>
                <p>Employee’s core identity and contact information.</p>
              </div>
            </div>
            <div className="field-grid">
              <label>
                Employee number *
                <input
                  required
                  value={form.employeeCode}
                  onChange={(e) =>
                    update("employeeCode", e.target.value.toUpperCase())
                  }
                />
              </label>
              <span />
              <label>
                First name *
                <input
                  required
                  value={form.firstName}
                  onChange={(e) => update("firstName", e.target.value)}
                />
              </label>
              <label>
                Last name *
                <input
                  required
                  value={form.lastName}
                  onChange={(e) => update("lastName", e.target.value)}
                />
              </label>
              <label>
                Date of birth *
                <input
                  type="date"
                  required
                  max={new Date().toISOString().slice(0, 10)}
                  value={form.dateOfBirth}
                  onChange={(e) => update("dateOfBirth", e.target.value)}
                />
              </label>
              <label>
                Gender *
                <select required value={form.gender} onChange={(e) => update("gender", e.target.value)}>
                  <option value="not_specified">Not specified</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="non_binary">Non-binary</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </label>
              <label>
                Mobile
                <input value={form.mobile || ""} placeholder="e.g. +91 98765 43210" onChange={(e) => update("mobile", e.target.value)} />
              </label>
              <label>
                Personal email
                <input type="email" value={form.personalEmail || ""} placeholder="name@example.com" onChange={(e) => update("personalEmail", e.target.value)} />
              </label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span>
                <BriefcaseBusiness size={18} />
              </span>
              <div>
                <h2>Work setup</h2>
                <p>Reporting manager, employment type and branch.</p>
              </div>
            </div>
            <div className="field-grid">
              <label>
                Department
                <input
                  value={form.department}
                  placeholder="e.g. Product & Technology"
                  onChange={(e) => update("department", e.target.value)}
                />
              </label>
              <label>
                Designation
                <input
                  value={form.designation}
                  placeholder="e.g. Software Engineer"
                  onChange={(e) => update("designation", e.target.value)}
                />
              </label>
              <label>
                Branch
                <input value={form.branch || ""} placeholder="e.g. Head Office" onChange={(e) => update("branch", e.target.value)} />
              </label>
              <label>
                Work location
                <input value={form.workLocation || ""} placeholder="e.g. Main Office / WFO" onChange={(e) => update("workLocation", e.target.value)} />
              </label>
              <label>
                Joining date *
                <input type="date" required value={form.joiningDate} onChange={(e) => update("joiningDate", e.target.value)} />
              </label>
              <label>
                Reporting manager
                <select value={form.manager || ""} onChange={(e) => update("manager", e.target.value || null)}>
                  <option value="">No manager assigned</option>
                  {managers.map(m => (
                    <option key={m._id} value={m._id}>{m.firstName} {m.lastName} · {m.designation || "Employee"}</option>
                  ))}
                </select>
              </label>
              <label>
                Employment type
                <select value={form.employmentType} onChange={(e) => update("employmentType", e.target.value)}>
                  <option value="probation">Probation</option>
                  <option value="permanent">Permanent</option>
                  <option value="contract">Contract</option>
                  <option value="intern">Intern</option>
                  <option value="consultant">Consultant</option>
                </select>
              </label>
              <label>
                Employee status
                <select value={form.employeeStatus} onChange={(e) => update("employeeStatus", e.target.value)}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="notice_period">Notice period</option>
                  <option value="resigned">Resigned</option>
                  <option value="terminated">Terminated</option>
                </select>
              </label>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span>
                <CalendarDays size={18} />
              </span>
              <div>
                <h2>Probation & Leave plan</h2>
                <p>Probation period and annual paid leave configuration.</p>
              </div>
            </div>
            <div className="field-grid">
              <label>
                Probation duration (months)
                <input type="number" min="1" max="24" value={form.probation.durationMonths} onChange={(e) => updateNested("probation", "durationMonths", Math.max(1, Math.min(24, Number(e.target.value) || 0)))} />
              </label>
              <label>
                Expected probation end (auto)
                <input
                  type="date"
                  value={form.probation.expectedEndDate || expectedProbationEnd(form.joiningDate, form.probation.durationMonths || 3)}
                  disabled
                  aria-readonly="true"
                  title="Joining date + probation duration months"
                />
              </label>
              <label>
                Probation start status
                <select value={form.probation.confirmationStatus} onChange={(e) => updateNested("probation", "confirmationStatus", e.target.value)}>
                  <option value="in_probation">In probation</option>
                  <option value="pending_confirmation">Pending confirmation</option>
                  <option value="confirmed">Confirmed (pre-join)</option>
                </select>
              </label>
              <label>
                Annual paid leaves
                <input type="number" min="0" max="60" value={form.leavePlan.annualPaidLeaves} onChange={(e) => updateNested("leavePlan", "annualPaidLeaves", Number(e.target.value))} />
              </label>
              <label>
                FY start month
                <select value={form.leavePlan.cycleStartMonth} onChange={(e) => updateNested("leavePlan", "cycleStartMonth", Number(e.target.value))}>
                  {["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((label, idx) => (
                    <option key={idx + 1} value={idx + 1}>{label}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="policy-note">
              <Clock3 size={16} />
              <div>
                <strong>Leave policy note</strong>
                <span>Paid leaves are prorated at 1.5 days/month from probation confirmation until FY end (March). 4+ working-day leaves require 10-day advance notice plus Manager → HR → Super Admin approvals.</span>
              </div>
            </div>
          </section>

          <section className="form-section">
            <div className="form-section-title">
              <span>
                <ShieldCheck size={18} />
              </span>
              <div>
                <h2>Account & Shift</h2>
                <p>Application role, credentials and attendance schedule.</p>
              </div>
            </div>
            <div className="field-grid">
              <label>
                Official email *
                <div className="field-with-icon">
                  <Mail size={15} />
                  <input
                    type="email"
                    required
                    value={form.officialEmail}
                    onChange={(e) => update("officialEmail", e.target.value)}
                  />
                </div>
              </label>
              <label>
                Application role *
                <select
                  value={form.role}
                  onChange={(e) => update("role", e.target.value)}
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="hr_admin">HR Admin</option>
                  {["super_admin", "admin"].includes(user.role) && (
                    <option value="admin">Admin</option>
                  )}
                  <option value="finance_admin">Finance Admin</option>
                  <option value="it_admin">IT Admin</option>
                  {["super_admin", "admin"].includes(user.role) && (
                    <option value="super_admin">Super Admin</option>
                  )}
                </select>
              </label>
              <label>
                Temporary password *
                <input
                  required
                  minLength={8}
                  value={form.temporaryPassword}
                  onChange={(e) => update("temporaryPassword", e.target.value)}
                />
                <small>Employee must change this after first login.</small>
              </label>
              <label>
                Shift name
                <input value={form.shift.name} onChange={(e) => updateNested("shift", "name", e.target.value)} />
              </label>
              <label>
                Shift start
                <input type="time" value={form.shift.startTime} onChange={(e) => updateNested("shift", "startTime", e.target.value)} />
              </label>
              <label>
                Shift end
                <input type="time" value={form.shift.endTime} onChange={(e) => updateNested("shift", "endTime", e.target.value)} />
              </label>
              <label>
                Grace minutes
                <input type="number" min="0" max="180" value={form.shift.graceMinutes} onChange={(e) => updateNested("shift", "graceMinutes", Number(e.target.value))} />
              </label>
            </div>
          </section>

          {error && <StateMessage error>{error}</StateMessage>}
          <div className="onboarding-actions">
            <button
              type="button"
              className="secondary-button"
              onClick={() => navigate("/people")}
            >
              Cancel
            </button>
            <button className="primary-button" disabled={busy}>
              {busy ? "Creating employee…" : "Complete onboarding"}{" "}
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </form>
    </>
  );
}

export function EmployeeBiometricPage({ employeeId }) {
  const navigate = useNavigate();
  const [employee, setEmployee] = useState(null);
  const [enrollment, setEnrollment] = useState({ profilePhoto: "", biometricTemplate: [], biometricSamples: [] });
  const [existingPhotos, setExistingPhotos] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    employeeApi.get(employeeId).then(setEmployee).catch((requestError) => setError(requestError.message));
    if (SERVER_FACE_ENABLED) biometricApi.employeeStatus(employeeId).then(setStatus).catch((requestError) => setError(requestError.message));
    else employeeApi.getBiometrics(employeeId).then((data) => setExistingPhotos(data.photos || [])).catch((requestError) => setError(requestError.message));
  }, [employeeId]);

  async function runAdminAction(action) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (action === "reset") {
        if (!window.confirm("Reset this employee's SFace access? Legacy biometric data will be preserved.")) return;
        const result = await biometricApi.reset(employeeId);
        setNotice(result?.message || "Biometric access reset. Live re-enrollment is now required.");
      } else {
        const result = await biometricApi.migrate(employeeId);
        setNotice(result?.message || "Migration completed.");
      }
      setStatus(await biometricApi.employeeStatus(employeeId));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!enrollment.profilePhoto || enrollment.biometricSamples.length !== 3 || (!SERVER_FACE_ENABLED&&enrollment.biometricTemplate.length<128)) return;
    setBusy(true);
    setError("");
    try {
      if(SERVER_FACE_ENABLED){
        // Enrollment challenges are single-use (consumed in Redis). Always mint a
        // fresh challenge right before submitting so retakes/retries never hit an
        // expired or already-used challenge.
        const challenge = await biometricApi.challenge('enroll','office',employeeId);
        await biometricApi.enroll({employeeId,challengeId:challenge.challengeId,completedSteps:enrollment.biometricSamples.map(({pose})=>pose),samples:enrollment.biometricSamples.map(({pose,photo})=>({pose,photo}))});
      }
      else await employeeApi.updateBiometrics(employeeId, enrollment);
      navigate("/people");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button className="back-link" onClick={() => navigate("/people")}><ArrowLeft size={15}/> Back to employees</button>
    <PageHeader eyebrow="People · Security" title="Re-enroll employee face" description={employee ? `Capture a new secure identity template for ${employee.firstName} ${employee.lastName} (${employee.employeeCode}).` : "Loading employee…"}/>
    <section className="content-card biometric-step-card">
      {SERVER_FACE_ENABLED && status && <div className="existing-biometric-photos"><div><strong>SFace biometric status</strong><span>{status.enrolled ? "Encrypted server-side identity is active." : "Server-side identity is not active."}</span></div><div className="biometric-status-grid"><span><b>Migration</b>{status.migrationStatus.replaceAll("_", " ")}</span><span><b>Engine</b>{status.engine || "Not enrolled"}</span><span><b>Model</b>{status.modelVersion || "Not enrolled"}</span><span><b>Embedding</b>{status.embeddingDimension ? `${status.embeddingDimension} dimensions` : "Unavailable"}</span><span><b>Enrolled</b>{status.enrolledAt ? new Date(status.enrolledAt).toLocaleString() : "Not enrolled"}</span><span><b>Last verification</b>{status.lastVerificationAt ? new Date(status.lastVerificationAt).toLocaleString() : "Never"}</span><span><b>Last result</b>{status.lastVerificationResult?.replaceAll("_", " ") || "Unavailable"}</span><span><b>Similarity</b>{status.lastSimilarityScore ?? "Unavailable"}</span><span><b>Liveness</b>{status.lastLivenessScore ?? "Unavailable"}</span><span><b>Failure reason</b>{status.lastFailureReason?.replaceAll("_", " ") || "None"}</span><span><b>30-day exceptions</b>{status.recentVerificationFailureCount} failed · {status.manualAttendanceCount} manual</span></div><div className="onboarding-actions">{status.migrationStatus === "migration_required" && <button type="button" className="secondary-button" disabled={busy} onClick={() => runAdminAction("migrate")}>Migrate trusted photos</button>}{status.enrolled && <button type="button" className="secondary-button" disabled={busy} onClick={() => runAdminAction("reset")}>Reset face access</button>}</div></div>}
      {existingPhotos.length>0&&<div className="existing-biometric-photos"><div><strong>Current enrollment photos</strong><span>Visible only to authorized HR and Admin users.</span></div><div className="enrollment-photo-grid">{existingPhotos.map((sample,index)=><figure key={sample.pose}><img src={sample.photo} alt={`Current biometric angle ${index+1}`}/><figcaption>{sample.pose==='front'?'Straight':`Side angle ${index}`}</figcaption></figure>)}</div></div>}
      <BiometricEnrollment value={enrollment} onChange={setEnrollment} employeeId={employeeId}/>
      <div className="biometric-privacy-note"><ShieldCheck size={17}/><p><strong>Identity replacement</strong><span>The previous biometric template will be replaced. Complete this step only while the named employee is physically present.</span></p></div>
      {error && <p className="attendance-error">{error}</p>}
      {notice && <p className="success-message">{notice}</p>}
      {enrollment.biometricSamples.length === 3 && <button type="button" className="primary-button" disabled={busy} onClick={save}>{busy ? "Saving secure identity…" : "Save new three-angle identity"}</button>}
    </section>
  </>;
}

export function LegacyReportsPage() {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [biometricReport, setBiometricReport] = useState(null);
  useEffect(() => {
    adminApi
      .dashboard()
      .then(setData)
      .catch((e) => setError(e.message));
    if (SERVER_FACE_ENABLED) biometricApi.healthReport(30).then(setBiometricReport).catch(() => {});
  }, []);
  const cards = data
    ? [
        ["Total employees", data.totalEmployees, UsersRound],
        ["Present today", data.presentToday, Check],
        ["Late today", data.lateToday, Clock3],
        ["Not reported", data.notReported, UserRound],
        ["Male employees", data.demographics?.male || 0, UserRound],
        ["Female employees", data.demographics?.female || 0, UserRound],
        ["Gender not specified", data.demographics?.notSpecified || 0, UserRound],
      ]
    : [];
  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Reports"
        description="A concise view of organization attendance and workforce activity."
        action={
          <button className="secondary-button">
            <FileText size={15} /> Export report
          </button>
        }
      />
      {error ? (
        <StateMessage error>{error}</StateMessage>
      ) : !data ? (
        <StateMessage>Loading report…</StateMessage>
      ) : (
        <>
          <div className="report-metrics">
            {cards.map(([label, value, Icon]) => (
              <div key={label}>
                <span>
                  <Icon size={18} />
                </span>
                <p>{label}</p>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <section className="content-card report-chart">
            <div className="section-heading">
              <div>
                <p className="eyebrow">Today</p>
                <h2>Attendance distribution</h2>
              </div>
            </div>
            <div className="bar-list">
              {[
                ["Present", data.presentToday, "green"],
                ["Late", data.lateToday, "amber"],
                ["WFH", data.wfhToday, "blue"],
                ["Not reported", data.notReported, "gray"],
              ].map(([label, value, tone]) => (
                <div key={label}>
                  <span>{label}</span>
                  <div>
                    <i
                      className={tone}
                      style={{
                        width: `${Math.max(2, (value / Math.max(1, data.totalEmployees)) * 100)}%`,
                      }}
                    />
                  </div>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
          </section>
          {biometricReport && <section className="content-card report-chart"><div className="section-heading"><div><p className="eyebrow">Last 30 days</p><h2>Biometric health</h2></div></div><div className="report-metrics">{[["Success rate", `${biometricReport.metrics.biometricSuccessRate}%`],["Face match failures", `${biometricReport.metrics.faceMatchFailureRate}%`],["Liveness failures", `${biometricReport.metrics.livenessFailureRate}%`],["Camera failures", `${biometricReport.metrics.cameraFailureRate}%`],["Manual fallback", `${biometricReport.metrics.manualFallbackRate}%`],["Re-enrollment required", biometricReport.metrics.employeesRequiringReEnrollment],["Old templates", biometricReport.metrics.employeesUsingOldTemplate],["Migrated to SFace", biometricReport.metrics.employeesMigratedToSFace]].map(([label,value])=><div key={label}><span><ScanFace size={18}/></span><p>{label}</p><strong>{value}</strong></div>)}</div></section>}
          {biometricReport?.employees?.length > 0 && <section className="content-card"><div className="section-heading"><div><p className="eyebrow">Employee security</p><h2>Biometric enrollment status</h2></div></div><div className="table-shell"><table className="data-table"><thead><tr><th>Employee</th><th>Status</th><th>Engine / model</th><th>Migration</th><th>Last verification</th><th>Similarity</th><th>Liveness</th><th>Failure</th></tr></thead><tbody>{biometricReport.employees.map(employee=><tr key={employee.employeeId}><td><strong>{employee.employeeName}</strong><small>{employee.employeeCode}</small></td><td>{employee.enrollmentStatus?.replaceAll('_',' ')}</td><td>{employee.engine || 'Legacy / none'}<small>{employee.modelVersion || ''}</small></td><td>{employee.migrationStatus?.replaceAll('_',' ')}</td><td>{employee.lastVerificationAt ? new Date(employee.lastVerificationAt).toLocaleString() : 'Never'}<small>{employee.lastVerificationResult?.replaceAll('_',' ') || ''}</small></td><td>{employee.similarityScore ?? '—'}</td><td>{employee.livenessScore ?? '—'}</td><td>{employee.failureReason?.replaceAll('_',' ') || '—'}</td></tr>)}</tbody></table></div></section>}
        </>
      )}
    </>
  );
}

export function ReportsPage({ user }) {
  const today = new Date().toISOString().slice(0, 10);
  const canReviewCorrections = user && ["super_admin", "admin", "hr_admin"].includes(user.role);
  const [from, setFrom] = useState(() => `${today.slice(0, 7)}-01`);
  const [to, setTo] = useState(today);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [auditBusy, setAuditBusy] = useState(false);
  const [migrateBusy, setMigrateBusy] = useState(false);
  const runBiometricMigration = async () => {
    if (migrateBusy) return;
    if (!window.confirm("Migrate all employees whose biometric templates use an older engine/model version? This rebuilds SFace templates from retained trusted enrollment photos and preserves legacy data.")) return;
    setMigrateBusy(true);
    try {
      const results = await biometricApi.migrateBatch({ employeeIds: [], dryRun: false });
      const migrated = results.filter((item) => item.status === "migrated").length;
      const already = results.filter((item) => item.status === "already_migrated").length;
      const reEnroll = results.filter((item) => item.status === "re_enrollment_required").length;
      alert(`Biometric migration complete.\n\n• Processed: ${results.length}\n• Migrated to SFace: ${migrated}\n• Already compatible: ${already}\n• Require live re-enrollment: ${reEnroll}`);
    } catch (err) {
      alert(`Biometric migration failed: ${err?.message || String(err)}`);
    } finally {
      setMigrateBusy(false);
    }
  };
  const runReportsAudit = async (fromPage = "Reports MIS") => {
    if (auditBusy) return;
    setAuditBusy(true);
    try {
      const result = await attendanceApi.triggerAuditNow();
      const summary = (result && result.data) || {};
      const failed = summary.errors ? Object.entries(summary.errors) : [];
      const lines = [
        `• Detected missing punches: ${summary.detectedMissing ?? 0}`,
        `• Justification alerts sent now: ${summary.alertsSent ?? 0}`,
        `• Checkout reminders: ${summary.reminders ?? 0}`,
        `• Finalized (justification expired): ${summary.finalized ?? 0}`,
        `• Weekly shortfall mails: ${summary.weeklyShortfallSent ?? 0}`,
      ];
      const tail = failed.length
        ? `\n\n⚠ ${failed.length} step(s) failed:\n${failed.map(([key, value]) => `• ${key}: ${value}`).join("\n")}\nCheck the server logs for the full stack trace.`
        : `\n\nSwitch to Attendance → Missing punches tab to review records and apply Fill punch / Waive overrides.`;
      alert(`${fromPage} audit pipeline ran (idempotent).\n\n${lines.join("\n")}${tail}`);
    } catch (err) {
      alert(`Audit failed: ${err?.message || String(err)}`);
    } finally {
      setAuditBusy(false);
    }
  };
  useEffect(() => {
    setData(null); setError("");
    if (from > to) return setError("From date must be on or before To date.");
    reportsApi.attendanceMis(from, to).then((payload) => {
      setData(payload);
      if (payload && payload._warnMessage) setError(payload._warnMessage);
    }).catch((requestError) => {
      console.warn('[Reports] fetch warning (fallback skeleton):', requestError.message);
      setError(requestError.message);
      setData({
        from, to, label: `${from} to ${to}`,
        targetMinutes: { fullDay: 510, halfDay: 255 },
        fullDayHoursMinutes: '8h 30m', halfDayHoursMinutes: '4h 15m',
        summary: {employees:0,lateArrivals:0,completedDays:0,fullDays:0,halfDays:0,incompleteHalfDays:0,earlyLeaveDays:0,earlyLeaveTotalMinutes:0,expectedWorkingMinutes:0,completedWorkingMinutes:0,actualWorkedMinutes:0,leaveAppliedFullDays:0,leaveAppliedHalfDays:0,lessThanTarget:0,equalToTarget:0,moreThanTarget:0},
        rows: [], policy: null
      });
    });
  }, [from, to]);
  const hours = (minutes) => `${Math.floor((minutes || 0) / 60)}h ${String((minutes || 0) % 60).padStart(2, "0")}m`;
  const hoursDec = (minutes) => `${(Math.round(((minutes || 0) / 60) * 100) / 100).toFixed(2)} hrs`;
  async function exportPdf() {
    setExporting(true); const prevError = error; setError("");
    try {
      const { blob, fileName } = await reportsApi.attendanceMisPdf(from, to);
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = fileName?.endsWith('.pdf') ? fileName : `attendance-mis-${from}-to-${to}.pdf`; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (requestError) { setError(requestError.message); } finally { setExporting(false); if (!error) setError(prevError); }
  }
  return <div className="mis-dashboard">
    <header className="mis-header">
      <div className="mis-brand"><img src="/assets/ananttattva-logo.png?v=20260915" alt="Anant Tattva"/><div><span>Analytics · Attendance</span><h1>HRMS Dashboard</h1><p>Date-range employee working-hours MIS</p></div></div>
      <div className="mis-controls"><label>From date<input type="date" value={from} max={to} onChange={(event)=>setFrom(event.target.value)}/></label><label>To date<input type="date" value={to} min={from} max={today} onChange={(event)=>setTo(event.target.value)}/></label>{canReviewCorrections && <button type="button" className="secondary-button small" disabled={auditBusy} onClick={() => runReportsAudit("Reports MIS")}><AlertTriangle size={13}/>{auditBusy?"Running…":"Run audit now"}</button>}{canReviewCorrections && SERVER_FACE_ENABLED && <button type="button" className="secondary-button small" disabled={migrateBusy} onClick={runBiometricMigration}><RotateCcw size={13}/>{migrateBusy?"Migrating…":"Migrate legacy face templates"}</button>}<button type="button" className="primary-button" disabled={exporting||!data} onClick={exportPdf}><Download size={15}/>{exporting?'Preparing PDF…':'Download PDF'}</button></div>
    </header>
    {!data ? <StateMessage>Loading attendance MIS…</StateMessage> : <>
      {error && <StateMessage error>{error}</StateMessage>}
      <section className="mis-summary">
        {[['Employees',data.summary.employees,'neutral'],['Late arrivals',data.summary.lateArrivals,'late'],['Completed days',data.summary.completedDays,'complete'],['Full days',data.summary.fullDays,'complete'],['Half days (applied leave)',data.summary.halfDays,'equal'],['Incomplete half (late 3-day rule)',data.summary.incompleteHalfDays,'less'],['Early leave days',data.summary.earlyLeaveDays||0,'equal'],['Early leave total',hours(data.summary.earlyLeaveTotalMinutes||0),'equal'],['Applied full-leave days',data.summary.leaveAppliedFullDays||0,'neutral'],['Applied half-leave days',data.summary.leaveAppliedHalfDays||0,'equal'],['Expected (Target) Hours',hours(data.summary.expectedWorkingMinutes),'hours'],['Working Hours',hoursDec(data.summary.actualWorkedMinutes||0),'more'],['Leave before 8:30',data.summary.lessThanTarget,'less'],['Leave on 8:30',data.summary.equalToTarget,'equal'],['Leave after 8:30',data.summary.moreThanTarget,'more']].map(([label,value,tone])=><article key={label} className={tone}><span>{label}</span><strong>{value}</strong></article>)}
      </section>
      <section className="content-card mis-table-card"><div className="mis-table-heading"><div><span>{data.label}</span><h2>Employee attendance performance</h2></div><p>{(() => {
        const policy = (data.summary?.meta?.policy) || (data.meta?.policy) || (data.policy) || null;
        const fullMins = Number(policy?.fullDayWorkingMinutes) || 510;
        const halfMins = Number(policy?.halfDayWorkingMinutes) || 255;
        const fullH = Math.floor(fullMins / 60), fullM = fullMins % 60;
        const halfH = Math.floor(halfMins / 60), halfM_f = halfMins % 60;
        return <>Targets: <strong>Full day {fullH}h {String(fullM).padStart(2, "0")}m</strong> · <strong>Half day (applied leave only) {halfH}h {String(halfM_f).padStart(2, "0")}m</strong> · <em style={{color:'#0f766e'}}>Expected Hours = calendar working days (Sun/1st&amp;3rd Sat/public holidays excluded) minus approved leaves.  Working Hours = raw CheckIn → CheckOut decimal hours (same as attendance export "Working Hours" column, overtime included).</em></>;
      })()}</p></div><div className="data-table-wrap"><table className="data-table mis-table"><thead><tr><th rowSpan="2">Employee</th><th rowSpan="2">Employee ID</th><th rowSpan="2">Department</th><th className="mis-group-heading" colSpan="2">Late Arrival</th><th className="mis-group-heading" colSpan="3">Completed Days</th><th rowSpan="2">Expected (Target) Hours</th><th rowSpan="2">Working Hours</th><th rowSpan="2">Leave before 8:30</th><th rowSpan="2">Leave on 8:30</th><th rowSpan="2">Leave after 8:30</th></tr><tr className="mis-subhead"><th>10:15</th><th>10:30</th><th>Full day</th><th>Half day (applied leave)</th><th>Incomplete half (late 3-day rule)</th></tr></thead><tbody>{data.rows.length === 0 ? <tr><td colSpan="13" className="mis-empty-row">No attendance records for this date range.</td></tr> : data.rows.map(row=><tr key={row.employeeId}><td><strong>{row.name}</strong><small>{row.designation}</small></td><td>{row.employeeCode}</td><td>{row.department}</td><td><b className="mis-count late">{row.lateAt1015}</b></td><td><b className="mis-count late">{row.lateAt1030}</b></td><td>{row.fullDays}</td><td>{row.halfDays}</td><td><b className="mis-count less">{row.incompleteHalfDays}</b></td><td><strong>{hours(row.expectedWorkingMinutes)}</strong></td><td><strong style={{color:'#b45309'}}>{hoursDec(row.actualWorkedMinutes||0)}</strong></td><td><b className="mis-count less">{row.lessThanTarget}</b></td><td><b className="mis-count equal">{row.equalToTarget}</b></td><td><b className="mis-count more">{row.moreThanTarget}</b></td></tr>)}</tbody></table></div></section>
    </>}
  </div>;
}

export function HolidaysPage({ user }) {
  const canManage = ["super_admin", "admin", "hr_admin"].includes(user.role);
  const [holidays, setHolidays] = useState([]),
    [calendarMonth, setCalendarMonth] = useState(
      () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    ),
    [drawer, setDrawer] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    date: "",
    type: "public",
    description: "",
  });
  useEffect(() => {
    holidayApi
      .list(calendarMonth.getFullYear())
      .then(setHolidays)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [calendarMonth]);
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const mondayOffset = (firstDay.getDay() + 6) % 7;
    const gridStart = new Date(year, month, 1 - mondayOffset);
    return Array.from(
      { length: 42 },
      (_, index) =>
        new Date(
          gridStart.getFullYear(),
          gridStart.getMonth(),
          gridStart.getDate() + index,
        ),
    );
  }, [calendarMonth]);
  const holidaysByDate = useMemo(() => {
    const entries = new Map();
    holidays.forEach((holiday) => {
      const date = new Date(holiday.date);
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
      const existing = entries.get(key) || [];
      entries.set(key, [...existing, holiday]);
    });
    return entries;
  }, [holidays]);
  async function submit(event) {
    event.preventDefault();
    setError("");
    try {
      const created = await holidayApi.create(form);
      setHolidays((items) =>
        [...items, created].sort((a, b) => new Date(a.date) - new Date(b.date)),
      );
      setDrawer(false);
      setForm({ name: "", date: "", type: "public", description: "" });
    } catch (e) {
      setError(e.message);
    }
  }
  async function remove(id) {
    if (!window.confirm("Remove this holiday from the organization calendar?"))
      return;
    try {
      await holidayApi.remove(id);
      setHolidays((items) => items.filter((item) => item._id !== id));
    } catch (e) {
      setError(e.message);
    }
  }
  return (
    <>
      <PageHeader
        eyebrow="Organization"
        title="Holiday calendar"
        description={`Company holidays for ${new Date().getFullYear()}.`}
        action={
          canManage && (
            <button className="primary-button" onClick={() => setDrawer(true)}>
              <Plus size={16} /> Add holiday
            </button>
          )
        }
      />
      {error && <StateMessage error>{error}</StateMessage>}
      <section className="content-card holiday-calendar-card">
        <div className="holiday-calendar-toolbar">
          <div>
            <p className="eyebrow">Monthly view</p>
            <h2>
              {calendarMonth.toLocaleString("en-IN", {
                month: "long",
                year: "numeric",
              })}
            </h2>
          </div>
          <div>
            <button
              aria-label="Previous month"
              onClick={() =>
                setCalendarMonth(
                  (current) =>
                    new Date(current.getFullYear(), current.getMonth() - 1, 1),
                )
              }
            >
              <ArrowLeft size={16} />
            </button>
            <button
              className="calendar-today-button"
              onClick={() => {
                const today = new Date();
                setCalendarMonth(
                  new Date(today.getFullYear(), today.getMonth(), 1),
                );
              }}
            >
              Today
            </button>
            <button
              aria-label="Next month"
              onClick={() =>
                setCalendarMonth(
                  (current) =>
                    new Date(current.getFullYear(), current.getMonth() + 1, 1),
                )
              }
            >
              <ArrowRight size={16} />
            </button>
          </div>
        </div>
        <div className="holiday-calendar-weekdays">
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
            <span key={day}>{day}</span>
          ))}
        </div>
        <div className="holiday-calendar-grid">
          {calendarDays.map((date) => {
            const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
            const dayHolidays = holidaysByDate.get(key) || [];
            const isOutside = date.getMonth() !== calendarMonth.getMonth();
            const today = new Date();
            const isToday =
              date.getFullYear() === today.getFullYear() &&
              date.getMonth() === today.getMonth() &&
              date.getDate() === today.getDate();
            return (
              <div
                className={`holiday-calendar-day${isOutside ? " outside" : ""}${isToday ? " today" : ""}${dayHolidays.length ? " has-holiday" : ""}`}
                key={date.toISOString()}
              >
                <span>{date.getDate()}</span>
                {dayHolidays.slice(0, 2).map((holiday) => (
                  <div
                    className={`calendar-holiday-label ${holiday.type}`}
                    key={holiday._id}
                    title={holiday.name}
                  >
                    {holiday.name}
                  </div>
                ))}
                {dayHolidays.length > 2 && (
                  <small>+{dayHolidays.length - 2} more</small>
                )}
              </div>
            );
          })}
        </div>
      </section>
      <section className="content-card holiday-page-card">
        {loading ? (
          <StateMessage>Loading holidays…</StateMessage>
        ) : holidays.length === 0 ? (
          <StateMessage>
            No holidays added yet.
            {canManage && " Use Add holiday to create the calendar."}
          </StateMessage>
        ) : (
          <div className="holiday-list-page">
            {holidays.map((holiday) => {
              const date = new Date(holiday.date);
              return (
                <article key={holiday._id}>
                  <div className="holiday-date-large">
                    <strong>{date.getDate()}</strong>
                    <span>{date.toLocaleString("en", { month: "short" })}</span>
                  </div>
                  <div className="holiday-info">
                    <div>
                      <StatusBadge status={holiday.type} />
                      <span>
                        {date.toLocaleString("en", { weekday: "long" })}
                      </span>
                    </div>
                    <h3>{holiday.name}</h3>
                    <p>{holiday.description || "Organization holiday"}</p>
                  </div>
                  {canManage && (
                    <button
                      className="holiday-delete"
                      onClick={() => remove(holiday._id)}
                      title="Remove holiday"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
      {drawer && (
        <div className="drawer-layer">
          <button
            className="drawer-backdrop"
            onClick={() => setDrawer(false)}
          />
          <aside className="form-drawer">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">Organization calendar</p>
                <h2>Add holiday</h2>
              </div>
              <button onClick={() => setDrawer(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={submit}>
              <label>
                Holiday name *
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Independence Day"
                />
              </label>
              <label>
                Date *
                <input
                  required
                  type="date"
                  value={form.date}
                  onChange={(e) => setForm({ ...form, date: e.target.value })}
                />
              </label>
              <label>
                Holiday type
                <select
                  value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value })}
                >
                  <option value="public">Public holiday</option>
                  <option value="company">Company holiday</option>
                  <option value="optional">Optional holiday</option>
                </select>
              </label>
              <label>
                Description
                <textarea
                  rows="4"
                  value={form.description}
                  onChange={(e) =>
                    setForm({ ...form, description: e.target.value })
                  }
                  placeholder="Optional note for employees"
                />
              </label>
              <div className="drawer-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setDrawer(false)}
                >
                  Cancel
                </button>
                <button className="primary-button">Add to calendar</button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}

function readProof(file) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error("Proof file is required"));
    if (file.size > 2_800_000)
      return reject(new Error("Proof must be smaller than 2.8 MB"));
    if (
      !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
        file.type,
      )
    )
      return reject(new Error("Upload a JPG, PNG, WebP or PDF proof"));
    const reader = new FileReader();
    reader.onload = () =>
      resolve({
        fileName: file.name,
        mimeType: file.type,
        data: reader.result,
      });
    reader.onerror = () => reject(new Error("Unable to read proof file"));
    reader.readAsDataURL(file);
  });
}

export function AllowancesPage({ user }) {
  const canViewAll = ["super_admin", "admin", "hr_admin"].includes(user.role);
  const [claims, setClaims] = useState([]),
    [drawer, setDrawer] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [downloadingClaim, setDownloadingClaim] = useState(""),
    [selectedClaim, setSelectedClaim] = useState(null),
    [claimPage, setClaimPage] = useState(1),
    [exporting, setExporting] = useState(false),
    [claimSearch, setClaimSearch] = useState(""),
    [claimStatus, setClaimStatus] = useState("all"),
    [claimMonth, setClaimMonth] = useState("all");
  const [monthlyUsage, setMonthlyUsage] = useState({
    limit: 2000,
    used: 0,
    remaining: 2000,
  });
  const [specialClaim, setSpecialClaim] = useState(null);
  const [specialForm, setSpecialForm] = useState({ explanation: "", proof: null });
  const [form, setForm] = useState({
    travelDate: "",
    travelLocation: "",
    travelAllowance: "",
    extraAllowance: "",
    extraAllowanceReason: "",
    proof: null,
  });
  useEffect(() => {
    allowanceApi
      .list(canViewAll ? "all" : "mine")
      .then(setClaims)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [canViewAll]);
  useEffect(() => {
    if (!form.travelDate) {
      return;
    }
    let active = true;
    allowanceApi
      .monthlyUsage(form.travelDate)
      .then((usage) => active && setMonthlyUsage(usage))
      .catch((e) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [form.travelDate]);
  function openProofInSystem(url, fileName) {
    const popup = window.open(url, "_blank", "noopener,noreferrer");
    if (popup) {
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      return;
    }
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "proof";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const encodedProof = await readProof(form.proof);
      const created = await allowanceApi.create({
        travelDate: form.travelDate,
        travelLocation: form.travelLocation,
        travelAllowance: Number(form.travelAllowance),
        extraAllowance: Number(form.extraAllowance || 0),
        extraAllowanceReason: form.extraAllowanceReason,
        proof: encodedProof,
      });
      setClaims((items) => [created, ...items]);
      setDrawer(false);
      setForm({
        travelDate: "",
        travelLocation: "",
        travelAllowance: "",
        extraAllowance: "",
        extraAllowanceReason: "",
        proof: null,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function viewProof(id) {
    setError("");
    try {
      const { blob, fileName } = await allowanceApi.proof(id);
      openProofInSystem(URL.createObjectURL(blob), fileName || "allowance-proof");
    } catch (e) {
      setError(e.message);
    }
  }
  async function downloadAllowances() {
    setExporting(true); setError("");
    try {
      const { blob, fileName } = await allowanceApi.exportExcel();
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = fileName; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (e) { setError(e.message); } finally { setExporting(false); }
  }
  async function downloadClaimPdf(claim) {
    setDownloadingClaim(claim._id); setError("");
    try {
      const { blob, fileName } = await allowanceApi.pdf(claim._id);
      const url = URL.createObjectURL(blob), link = document.createElement("a");
      link.href = url; link.download = fileName; document.body.appendChild(link); link.click(); link.remove(); URL.revokeObjectURL(url);
    } catch (e) { setError(e.message); } finally { setDownloadingClaim(""); }
  }
  function replaceClaim(updated) {
    setClaims((items) => items.map((item) => item._id === updated._id ? { ...item, ...updated, employee: item.employee } : item));
  }
  async function submitSpecialApproval(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const updated = await allowanceApi.requestSpecialApproval(specialClaim._id, {
        explanation: specialForm.explanation,
        proof: await readProof(specialForm.proof),
      });
      replaceClaim(updated);
      setSpecialClaim(null);
      setSpecialForm({ explanation: "", proof: null });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function reviewSpecialApproval(claim, decision) {
    const reviewNote = decision === "reject" ? window.prompt("Please enter the rejection reason") : "";
    if (decision === "reject" && !reviewNote) return;
    setBusy(true);
    setError("");
    try {
      replaceClaim(await allowanceApi.reviewSpecialApproval(claim._id, decision, reviewNote));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function reviewClaim(claim, decision) {
    const reviewNote = decision === "reject" ? window.prompt("Please enter the rejection reason") : "";
    if (decision === "reject" && !reviewNote) return;
    setBusy(true);
    setError("");
    try {
      replaceClaim(await allowanceApi.review(claim._id, decision, reviewNote));
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  async function viewSpecialProof(id) {
    setError("");
    try {
      const { blob, fileName } = await allowanceApi.specialApprovalProof(id);
      openProofInSystem(URL.createObjectURL(blob), fileName || "allowance-special-proof");
    } catch (e) {
      setError(e.message);
    }
  }
  const allowanceTotal = claims.reduce(
    (sum, item) => sum + item.totalAmount,
    0,
  );
  const acceptableTotal = claims.reduce(
    (sum, item) => sum + (item.acceptableAmount ?? item.totalAmount),
    0,
  );
  const nonAcceptableTotal = claims.reduce(
    (sum, item) => sum + (item.nonAcceptableAmount ?? 0),
    0,
  );
  const draftTotal = Number(form.travelAllowance || 0) + Number(form.extraAllowance || 0);
  const travelAllowanceNum = Number(form.travelAllowance || 0);
  const extraAllowanceNum = Number(form.extraAllowance || 0);
  const acceptableTravel = Math.min(travelAllowanceNum, monthlyUsage.remaining);
  const draftAcceptable = acceptableTravel + extraAllowanceNum;
  const draftNonAcceptable = Math.max(0, travelAllowanceNum - acceptableTravel);
  const claimMonths = useMemo(() => [...new Set(claims.map((claim) => String(claim.travelDate || "").slice(0, 7)).filter(Boolean))].sort().reverse(), [claims]);
  const filteredClaims = useMemo(() => {
    const query = claimSearch.trim().toLowerCase();
    return claims.filter((claim) => {
      const searchableText = [
        `${claim.employee?.firstName || ""} ${claim.employee?.lastName || ""}`.trim(),
        claim.employee?.employeeCode,
        claim.employee?.department,
        claim.travelLocation,
        claim.extraAllowanceReason,
        claim.status,
        claim.specialApproval?.status,
      ].filter(Boolean).join(" ").toLowerCase();
      return (!query || searchableText.includes(query))
        && (claimStatus === "all" || claim.status === claimStatus)
        && (claimMonth === "all" || String(claim.travelDate || "").slice(0, 7) === claimMonth);
    });
  }, [claims, claimSearch, claimStatus, claimMonth]);
  const pagedClaims = filteredClaims.slice((claimPage - 1) * 10, claimPage * 10);
  const hasClaimFilters = Boolean(claimSearch.trim() || claimStatus !== "all" || claimMonth !== "all");
  function clearClaimFilters() {
    setClaimSearch("");
    setClaimStatus("all");
    setClaimMonth("all");
    setClaimPage(1);
  }
  return (
    <>
      <PageHeader
        eyebrow="My Space · Expenses"
        title="Allowances"
        description="Submit travel and extra allowance claims with supporting proof."
        action={
          <button className="primary-button" onClick={() => setDrawer(true)}>
            <Plus size={16} /> Add allowance
          </button>
        }
      />
      <div className="allowance-summary">
        <div>
          <span>
            <ReceiptText size={18} />
          </span>
          <p>{canViewAll ? "Employee records" : "My records"}</p>
          <strong>{claims.length}</strong>
        </div>
        <div>
          <span>
            <Clock3 size={18} />
          </span>
          <p>Total claimed</p>
          <strong>₹{allowanceTotal.toLocaleString("en-IN")}</strong>
        </div>
        <div>
          <span>
            <IndianRupee size={18} />
          </span>
          <p>Acceptable amount</p>
          <strong className="acceptable-value">₹{acceptableTotal.toLocaleString("en-IN")}</strong>
        </div>
        <div>
          <span>
            <IndianRupee size={18} />
          </span>
          <p>Not acceptable</p>
          <strong className="non-acceptable-value">₹{nonAcceptableTotal.toLocaleString("en-IN")}</strong>
        </div>
      </div>
      {error && <StateMessage error>{error}</StateMessage>}
      <section className="content-card allowance-workspace-card">
        <div className="section-heading">
          <div>
            <p className="eyebrow">Claims</p>
            <h2>
              {canViewAll ? "All employee allowances" : "My allowance history"}
            </h2>
          </div>
          {canViewAll && <button className="secondary-button allowance-export-button" disabled={exporting} onClick={downloadAllowances}><Download size={15}/>{exporting ? "Preparing…" : "Download Excel"}</button>}
        </div>
        {!loading && claims.length > 0 && <div className="allowance-filter-bar">
          <label className="allowance-search-field">
            <Search size={16}/>
            <input type="search" value={claimSearch} onChange={(event) => { setClaimSearch(event.target.value); setClaimPage(1); }} placeholder={canViewAll ? "Search employee, ID, location or details" : "Search location, details or status"} aria-label="Search allowance claims"/>
            {claimSearch && <button type="button" onClick={() => { setClaimSearch(""); setClaimPage(1); }} aria-label="Clear search"><X size={14}/></button>}
          </label>
          <label className="allowance-select-field"><Filter size={14}/><span>Status</span>
            <select value={claimStatus} onChange={(event) => { setClaimStatus(event.target.value); setClaimPage(1); }} aria-label="Filter by claim status">
              <option value="all">All statuses</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
            </select>
          </label>
          <label className="allowance-select-field"><CalendarDays size={14}/><span>Month</span>
            <select value={claimMonth} onChange={(event) => { setClaimMonth(event.target.value); setClaimPage(1); }} aria-label="Filter by travel month">
              <option value="all">All months</option>
              {claimMonths.map((month) => <option key={month} value={month}>{new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${month}-01T00:00:00Z`))}</option>)}
            </select>
          </label>
          <span className="allowance-filter-result">{filteredClaims.length} of {claims.length} claims</span>
          {hasClaimFilters && <button type="button" className="allowance-clear-filters" onClick={clearClaimFilters}>Clear filters</button>}
        </div>}
        {loading ? (
          <StateMessage>Loading allowance claims…</StateMessage>
        ) : claims.length === 0 ? (
          <StateMessage>No allowance claims submitted yet.</StateMessage>
        ) : filteredClaims.length === 0 ? (
          <div className="allowance-filter-empty"><Search size={24}/><strong>No matching allowances</strong><span>Try a different search term or clear the selected filters.</span><button type="button" className="secondary-button" onClick={clearClaimFilters}>Clear filters</button></div>
        ) : (
          <div className="data-table-wrap allowance-table-wrap">
            <table className="data-table allowance-table">
              <thead>
                <tr>
                  {canViewAll && <th>Employee</th>}
                  <th>Travel date/ Extra Allowance date</th>
                  <th>Travel location</th>
                  <th>Travel</th>
                  <th>Extra</th>
                  <th>Extra allowance details</th>
                  <th>Total</th>
                  <th>Acceptable</th>
                  <th>Not acceptable</th>
                  <th>Claim status</th>
                  <th>Special approval</th>
                  <th>Documents</th>
                </tr>
              </thead>
              <tbody>
                {pagedClaims.map((claim) => (
                  <tr key={claim._id}>
                    {canViewAll && (
                      <td><button type="button" className="allowance-employee-button" onClick={() => setSelectedClaim(claim)}>
                        <strong>
                          {claim.employee?.firstName || claim.employee?.lastName
                            ? `${claim.employee.firstName || ""} ${claim.employee.lastName || ""}`.trim()
                            : `${user.firstName} ${user.lastName}`}
                        </strong>
                        {claim.employee?.employeeCode && (
                          <small>{claim.employee.employeeCode}</small>
                        )}</button>
                      </td>
                    )}
                    <td>{formatDate(claim.travelDate)}</td>
                    <td>
                      <span className="allowance-location">
                        <MapPin size={13} /> {claim.travelLocation}
                      </span>
                    </td>
                    <td>₹{claim.travelAllowance.toLocaleString("en-IN")}</td>
                    <td>₹{claim.extraAllowance.toLocaleString("en-IN")}</td>
                    <td className="allowance-reason-cell">
                      {claim.extraAllowanceReason || "—"}
                    </td>
                    <td>
                      <strong>
                        ₹{claim.totalAmount.toLocaleString("en-IN")}
                      </strong>
                    </td>
                    <td><strong className="acceptable-value">₹{(claim.acceptableAmount ?? claim.totalAmount).toLocaleString("en-IN")}</strong></td>
                    <td><strong className={(claim.nonAcceptableAmount ?? 0) > 0 ? "non-acceptable-value" : "muted-value"}>₹{(claim.nonAcceptableAmount ?? 0).toLocaleString("en-IN")}</strong></td>
                    <td>
                      <div className="allowance-review-actions">
                        <StatusBadge status={claim.status} />
                        {canViewAll && claim.status === "pending" && <div>
                          <button className="approve" disabled={busy} onClick={() => reviewClaim(claim, "approve")}>Approve</button>
                          <button className="reject" disabled={busy} onClick={() => reviewClaim(claim, "reject")}>Reject</button>
                        </div>}
                      </div>
                    </td>
                    <td>
                      {claim.status !== "rejected" && (claim.nonAcceptableAmount ?? 0) > 0 && (!claim.specialApproval?.status || ["not_requested", "rejected"].includes(claim.specialApproval.status)) && (
                        <button className="special-approval-button" onClick={() => setSpecialClaim(claim)}>
                          <ShieldCheck size={13} /> Special approval
                        </button>
                      )}
                      {claim.specialApproval?.status === "pending" && (
                        <div className="special-approval-actions">
                          <StatusBadge status="pending" />
                          <small className="special-approval-reason">{claim.specialApproval.explanation}</small>
                          <button onClick={() => viewSpecialProof(claim._id)}>View request</button>
                          {canViewAll && <>
                            <button className="approve" disabled={busy} onClick={() => reviewSpecialApproval(claim, "approve")}>Approve</button>
                            <button className="reject" disabled={busy} onClick={() => reviewSpecialApproval(claim, "reject")}>Reject</button>
                          </>}
                        </div>
                      )}
                      {claim.specialApproval?.status === "approved" && <StatusBadge status="approved" />}
                    </td>
                    <td>
                      <div className="allowance-doc-actions">
                        <button
                          className="table-proof-button"
                          onClick={() => viewProof(claim._id)}
                        >
                          <FileText size={13} /> View proof
                        </button>
                        <button className="table-download-button" disabled={downloadingClaim === claim._id} onClick={() => downloadClaimPdf(claim)}>
                          <Download size={13} /> {downloadingClaim === claim._id ? "Preparing…" : "Download PDF"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Pagination page={claimPage} totalItems={filteredClaims.length} pageSize={10} onChange={setClaimPage} />
          </div>
        )}
      </section>
      {drawer && (
        <div className="drawer-layer allowance-modal-layer">
          <button
            className="drawer-backdrop"
            onClick={() => setDrawer(false)}
          />
          <section className="form-drawer allowance-drawer allowance-modal" role="dialog" aria-modal="true" aria-labelledby="add-allowance-title">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">New claim</p>
                <h2 id="add-allowance-title">Add allowance</h2>
              </div>
              <button onClick={() => setDrawer(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={submit}>
              <label>
                1. Travel date/ Extra Allowance date *
                <input
                  required
                  type="date"
                  value={form.travelDate}
                  onChange={(e) =>
                    setForm({ ...form, travelDate: e.target.value })
                  }
                />
              </label>
              <label>
                2. Travel location *
                <input
                  required
                  value={form.travelLocation}
                  onChange={(e) =>
                    setForm({ ...form, travelLocation: e.target.value })
                  }
                  placeholder="e.g. Mumbai office to Pune client site"
                />
              </label>
              <label>
                3. Travel allowance (₹) *
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.travelAllowance}
                  onChange={(e) =>
                    setForm({ ...form, travelAllowance: e.target.value })
                  }
                />
              </label>
              <label>
                4. Extra allowance (₹)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.extraAllowance}
                  onChange={(e) =>
                    setForm({ ...form, extraAllowance: e.target.value })
                  }
                />
              </label>
              <label>
                5. Extra allowance reason
                <textarea
                  required={Number(form.extraAllowance || 0) > 0}
                  rows="3"
                  maxLength="500"
                  value={form.extraAllowanceReason}
                  onChange={(e) =>
                    setForm({ ...form, extraAllowanceReason: e.target.value })
                  }
                  placeholder="Write the purpose and details of the extra allowance"
                />
                <small>
                  Required when an extra allowance amount is entered.
                </small>
              </label>
              <label>
                6. Proof *
                <div className="proof-upload">
                  <Upload size={18} />
                  <input
                    required
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) =>
                      setForm({ ...form, proof: e.target.files[0] })
                    }
                  />
                  <span>
                    {form.proof
                      ? form.proof.name
                      : "Upload receipt, ticket or PDF"}
                  </span>
                </div>
              </label>
              <div className="allowance-limit-note">Monthly acceptable <strong>travel allowance</strong> limit: <strong>₹2,000</strong>. Extra allowance has no limit. Any travel allowance excess is recorded as not acceptable.</div>
              <div className="claim-total-preview allowance-split-preview">
                <div><span>Claim total</span><strong>₹{draftTotal.toLocaleString("en-IN")}</strong></div>
                <div><span>Acceptable</span><strong className="acceptable-value">₹{draftAcceptable.toLocaleString("en-IN")}</strong></div>
                <div><span>Not acceptable</span><strong className="non-acceptable-value">₹{draftNonAcceptable.toLocaleString("en-IN")}</strong></div>
              </div>
              <div className="drawer-actions">
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setDrawer(false)}
                >
                  Cancel
                </button>
                <button className="primary-button" disabled={busy}>
                  {busy ? "Submitting…" : "Submit allowance"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
      {selectedClaim && <div className="drawer-layer allowance-modal-layer"><button className="drawer-backdrop" onClick={() => setSelectedClaim(null)}/><section className="allowance-detail-modal" role="dialog" aria-modal="true" aria-labelledby="allowance-detail-title">
        <div className="drawer-heading"><div><p className="eyebrow">Employee allowance</p><h2 id="allowance-detail-title">{selectedClaim.employee ? `${selectedClaim.employee.firstName || ""} ${selectedClaim.employee.lastName || ""}`.trim() : "Allowance details"}</h2><small>{selectedClaim.employee?.employeeCode || "Employee claim"}</small></div><button onClick={() => setSelectedClaim(null)}><X size={20}/></button></div>
        <div className="allowance-detail-grid"><div><span>Travel date/ Extra Allowance date</span><strong>{formatDate(selectedClaim.travelDate)}</strong></div><div><span>Location</span><strong>{selectedClaim.travelLocation}</strong></div><div><span>Travel allowance</span><strong>₹{selectedClaim.travelAllowance.toLocaleString("en-IN")}</strong></div><div><span>Extra allowance</span><strong>₹{selectedClaim.extraAllowance.toLocaleString("en-IN")}</strong></div><div><span>Total</span><strong>₹{selectedClaim.totalAmount.toLocaleString("en-IN")}</strong></div><div><span>Claim status</span><StatusBadge status={selectedClaim.status}/></div><div><span>Acceptable</span><strong className="acceptable-value">₹{(selectedClaim.acceptableAmount ?? selectedClaim.totalAmount).toLocaleString("en-IN")}</strong></div><div><span>Not acceptable</span><strong className="non-acceptable-value">₹{(selectedClaim.nonAcceptableAmount ?? 0).toLocaleString("en-IN")}</strong></div></div>
        <div className="allowance-detail-reason"><span>Extra allowance details</span><p>{selectedClaim.extraAllowanceReason || "No extra allowance details provided."}</p></div>{selectedClaim.specialApproval?.status && selectedClaim.specialApproval.status !== "not_requested" && <div className="allowance-detail-reason"><span>Special approval</span><p>{selectedClaim.specialApproval.explanation || "No explanation provided."}</p><StatusBadge status={selectedClaim.specialApproval.status}/></div>}
        <div className="allowance-modal-actions"><button className="secondary-button" onClick={() => viewProof(selectedClaim._id)}><FileText size={14}/> View proof</button><button className="primary-button" onClick={() => setSelectedClaim(null)}>Done</button></div>
      </section></div>}
      {specialClaim && (
        <div className="drawer-layer">
          <button className="drawer-backdrop" onClick={() => setSpecialClaim(null)} />
          <aside className="form-drawer allowance-drawer">
            <div className="drawer-heading">
              <div>
                <p className="eyebrow">Special approval</p>
                <h2>Request excess allowance approval</h2>
              </div>
              <button onClick={() => setSpecialClaim(null)}><X size={20} /></button>
            </div>
            <form onSubmit={submitSpecialApproval}>
              <div className="special-approval-amount">
                <span>Amount requiring approval</span>
                <strong>₹{(specialClaim.nonAcceptableAmount || 0).toLocaleString("en-IN")}</strong>
              </div>
              <label>
                Please explain why special approval is required *
                <textarea required minLength="10" maxLength="1000" rows="5" value={specialForm.explanation} onChange={(e) => setSpecialForm({ ...specialForm, explanation: e.target.value })} placeholder="Provide a clear business reason for exceeding the monthly limit" />
              </label>
              <label>
                Supporting proof *
                <div className="proof-upload">
                  <Upload size={18} />
                  <input required type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={(e) => setSpecialForm({ ...specialForm, proof: e.target.files[0] })} />
                  <span>{specialForm.proof ? specialForm.proof.name : "Upload supporting image or PDF"}</span>
                </div>
              </label>
              <div className="drawer-actions">
                <button type="button" className="secondary-button" onClick={() => setSpecialClaim(null)}>Cancel</button>
                <button className="primary-button" disabled={busy}>{busy ? "Submitting…" : "Send for approval"}</button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
