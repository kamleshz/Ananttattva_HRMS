import { LeaveRequest } from '../models/LeaveRequest.js'
import { proratedAnnualPaidLeaves } from './leavePolicyService.js'
import { ATTENDANCE_REPORT_THEME, reportCell, reportHeaderRow, reportSectionRow, statusCellStyle } from '../utils/excelReportStyle.js'

const headers = [
  'Employee ID',
  'Employee Name',
  'Department',
  'Financial Year',
  'Annual Plan (days)',
  'Entitled This FY (days)',
  'Eligible Months',
  'Probation Status',
  'Accrual Mode',
  'Approved Paid Used (days)',
  'Paid Balance (days)',
  'Applied On',
  'Leave Type',
  'Day Type',
  'Leave Start',
  'Leave End',
  'Requested Days',
  'Working Days',
  'Request Status',
  'Payment Mode',
  'Paid Days',
  'Unpaid Days',
  'Reason',
]

const columns = [16, 24, 20, 14, 17, 19, 15, 21, 22, 23, 18, 16, 18, 16, 16, 16, 16, 16, 18, 17, 14, 15, 36]
  .map(width => ({ width }))

const displayType = (value) => String(value || '').replaceAll('_', ' ')
const EXCLUDED_EMPLOYEE_STATUSES = ['notice_period', 'resigned', 'terminated']

export async function buildLeaveDetailsSheet(employees, { generatedAt = new Date() } = {}) {
  const validEmployees = (employees || []).filter(employee => employee?._id && !EXCLUDED_EMPLOYEE_STATUSES.includes(employee.employeeStatus))
  const employeeIds = validEmployees.map(employee => employee._id)
  const [requests, paidUsage] = await Promise.all([
    employeeIds.length
      ? LeaveRequest.find({ employee: { $in: employeeIds } }).sort({ createdAt: -1 }).lean()
      : [],
    employeeIds.length
      ? LeaveRequest.aggregate([
        { $match: { employee: { $in: employeeIds }, status: 'approved', 'payments.mode': 'paid' } },
        { $group: { _id: '$employee', days: { $sum: '$payments.paidDays' } } },
      ])
      : [],
  ])
  const requestsByEmployee = new Map()
  for (const request of requests) {
    const employeeId = String(request.employee)
    if (!requestsByEmployee.has(employeeId)) requestsByEmployee.set(employeeId, [])
    requestsByEmployee.get(employeeId).push(request)
  }
  const paidUsedByEmployee = new Map(paidUsage.map(item => [String(item._id), Number(item.days || 0)]))
  const emptyRow = Array(headers.length).fill(null)
  const theme = ATTENDANCE_REPORT_THEME
  const data = [
    [{ value: 'AT Connect – Leave Entitlement & Application Details', columnSpan: headers.length, fontWeight: 'bold', fontSize: 18, textColor: '#FFFFFF', backgroundColor: theme.title, height: 34, alignVertical: 'center' }, ...emptyRow.slice(1)],
    [{ value: `Generated ${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(generatedAt)} · Excludes notice-period, resigned, and terminated employees · Paid usage follows approved paid leave payments`, columnSpan: headers.length, fontStyle: 'italic', fontSize: 10, textColor: theme.subtitleText, backgroundColor: theme.subtitle, height: 24, alignVertical: 'center' }, ...emptyRow.slice(1)],
    reportSectionRow([
      { label: 'EMPLOYEE', span: 3 },
      { label: 'ENTITLEMENT & BALANCE', span: 8 },
      { label: 'APPLICATION DETAILS', span: 12 },
    ], theme),
    reportHeaderRow(headers, [3, 8, 12], theme),
  ]

  for (const [employeeIndex, employee] of validEmployees.entries()) {
    const employeeId = String(employee._id)
    const plan = proratedAnnualPaidLeaves({ employee, asOf: generatedAt })
    const paidUsed = paidUsedByEmployee.get(employeeId) || 0
    const paidBalance = Math.max(0, Number(plan.entitledPaidLeaves || 0) - paidUsed)
    const employeeRequests = requestsByEmployee.get(employeeId) || [null]
    for (const request of employeeRequests) {
      const cell = (value, extra = {}) => reportCell(value, employeeIndex, theme, extra)
      const paymentMode = request?.payments?.mode || ''
      data.push([
        cell(employee.employeeCode || '', { fontWeight: 'bold', textColor: theme.accent }),
        cell(`${employee.firstName || ''} ${employee.lastName || ''}`.trim(), { fontWeight: 'bold' }),
        cell(employee.department || ''),
        cell(plan.fyLabel || ''),
        cell(Number(plan.annualPaidLeaves || 0), { type: Number, align: 'right' }),
        cell(Number(plan.entitledPaidLeaves || 0), { type: Number, align: 'right', fontWeight: 'bold' }),
        cell(Number(plan.eligibleMonths || 0), { type: Number, align: 'right' }),
        cell(displayType(employee.probation?.confirmationStatus || 'unknown'), statusCellStyle(employee.probation?.confirmationStatus)),
        cell(displayType(employee.leavePlan?.accrualMode || 'grant_on_confirmation')),
        cell(paidUsed, { type: Number, align: 'right' }),
        cell(paidBalance, { type: Number, align: 'right', fontWeight: 'bold', backgroundColor: paidBalance > 0 ? '#E8F5E9' : '#FFF0CC' }),
        request ? cell(new Date(request.createdAt), { type: Date, format: 'dd-mmm-yyyy', align: 'center' }) : cell(''),
        cell(request ? displayType(request.leaveType) : 'No applications'),
        cell(request ? displayType(request.dayType) : ''),
        request ? cell(new Date(request.startDate), { type: Date, format: 'dd-mmm-yyyy', align: 'center' }) : cell(''),
        request ? cell(new Date(request.endDate), { type: Date, format: 'dd-mmm-yyyy', align: 'center' }) : cell(''),
        request ? cell(Number(request.days || 0), { type: Number, align: 'right' }) : cell(''),
        request ? cell(Number(request.workingDays || 0), { type: Number, align: 'right' }) : cell(''),
        cell(request ? displayType(request.status) : '', request ? statusCellStyle(request.status) : {}),
        cell(displayType(paymentMode)),
        cell(Number(request?.payments?.paidDays || 0), { type: Number, align: 'right' }),
        cell(Number(request?.payments?.unpaidDays || 0), { type: Number, align: 'right' }),
        cell(request?.reason || ''),
      ])
    }
  }

  return { data, columns, sheet: 'Leave Details', stickyRowsCount: 4, stickyColumnsCount: 2, showGridLines: false, zoomScale: 0.75 }
}
