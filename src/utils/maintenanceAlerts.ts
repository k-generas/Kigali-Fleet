import {
  Company,
  EmailDeliveryRecord,
  MaintenanceRecord,
  User,
  UserRole,
  Vehicle,
} from '../types';
import { daysDiffFromRef, formatHumanDate, getTodayIso } from './dates';

export const MAINTENANCE_MILEAGE_THRESHOLD_KM = 500;
export const MAINTENANCE_DATE_THRESHOLD_DAYS = 7;

export type MaintenanceAlertTriggerType = 'mileage' | 'date' | 'both';
export type MaintenanceAlertSeverity = 'overdue' | 'urgent' | 'warning';

export interface MaintenanceDueAlert {
  id: string;
  vehicleId: string;
  plateNumber: string;
  modelName: string;
  branchId?: string;
  triggerType: MaintenanceAlertTriggerType;
  severity: MaintenanceAlertSeverity;
  currentOdometerKm: number;
  nextServiceKm?: number;
  kmRemaining?: number;
  scheduledMaintenanceId?: string;
  scheduledServiceDate?: string;
  scheduledServiceLabel?: string;
  daysRemaining?: number;
  headline: string;
  reasonSummary: string;
}

export interface MaintenanceAlertRecipient {
  name: string;
  email: string;
  role: string;
}

export interface PendingMaintenanceEmailDispatch {
  alert: MaintenanceDueAlert;
  recipients: MaintenanceAlertRecipient[];
  fingerprint: string;
}

const MAINTENANCE_OVERSIGHT_ROLES: UserRole[] = [
  'owner',
  'general_manager',
  'operations_manager',
  'fleet_manager',
  'mechanic',
  'manager',
  'branch_manager',
];

function computeAlertSeverity(
  kmRemaining: number | undefined,
  daysRemaining: number | undefined
): MaintenanceAlertSeverity {
  if (
    (typeof kmRemaining === 'number' && kmRemaining <= 0) ||
    (typeof daysRemaining === 'number' && daysRemaining < 0)
  ) {
    return 'overdue';
  }
  if (
    (typeof kmRemaining === 'number' && kmRemaining <= 200) ||
    (typeof daysRemaining === 'number' && daysRemaining <= 2)
  ) {
    return 'urgent';
  }
  return 'warning';
}

function severityRank(severity: MaintenanceAlertSeverity): number {
  if (severity === 'overdue') return 0;
  if (severity === 'urgent') return 1;
  return 2;
}

/**
 * Evaluates active fleet vehicles for upcoming or overdue maintenance triggers:
 * - Within 500 km (or overdue) of `next_service_km` (or active/latest maintenance `next_service_due_km`)
 * - Within 7 days (or overdue) of a `Scheduled` maintenance `start_date` or `controle_technique_expiry`
 */
export function evaluateMaintenanceDueAlerts(
  vehicles: Vehicle[],
  maintenance: MaintenanceRecord[] = [],
  options?: {
    refDateIso?: string;
    mileageThresholdKm?: number;
    dateThresholdDays?: number;
  }
): MaintenanceDueAlert[] {
  const refDateIso = options?.refDateIso || getTodayIso();
  const mileageThresholdKm = options?.mileageThresholdKm ?? MAINTENANCE_MILEAGE_THRESHOLD_KM;
  const dateThresholdDays = options?.dateThresholdDays ?? MAINTENANCE_DATE_THRESHOLD_DAYS;

  const alerts: MaintenanceDueAlert[] = [];

  for (const vehicle of vehicles) {
    if (vehicle.status === 'Archived' || vehicle.is_archived || vehicle.status === 'Maintenance') {
      continue;
    }

    const vehicleRecords = maintenance.filter((m) => m.vehicle_id === vehicle.id);

    // 1. Mileage evaluation (<= 500 km)
    let targetServiceKm =
      typeof vehicle.next_service_km === 'number' && vehicle.next_service_km > 0
        ? vehicle.next_service_km
        : undefined;

    if (!targetServiceKm && vehicleRecords.length > 0) {
      const scheduledWithKm = vehicleRecords.find(
        (m) => m.status === 'Scheduled' && m.next_service_due_km > 0
      );
      if (scheduledWithKm) {
        targetServiceKm = scheduledWithKm.next_service_due_km;
      } else {
        const latestCompleted = [...vehicleRecords]
          .filter((m) => m.status === 'Completed' && m.next_service_due_km > 0)
          .sort((a, b) => (b.actual_completion_date || b.created_at).localeCompare(a.actual_completion_date || a.created_at))[0];
        if (latestCompleted) {
          targetServiceKm = latestCompleted.next_service_due_km;
        }
      }
    }

    const currentOdo = Number(vehicle.current_odometer_km) || 0;
    let kmRemaining: number | undefined;
    let mileageTriggered = false;

    if (typeof targetServiceKm === 'number' && targetServiceKm > 0) {
      const diffKm = targetServiceKm - currentOdo;
      if (diffKm <= mileageThresholdKm) {
        kmRemaining = diffKm;
        mileageTriggered = true;
      }
    }

    // 2. Service date evaluation (<= 7 days)
    const dateCandidates: Array<{
      maintenanceId?: string;
      date: string;
      daysLeft: number;
      label: string;
    }> = [];

    for (const rec of vehicleRecords) {
      if (rec.status !== 'Scheduled' || !rec.start_date) continue;
      const diffDays = daysDiffFromRef(rec.start_date, refDateIso);
      if (diffDays !== null && diffDays <= dateThresholdDays) {
        dateCandidates.push({
          maintenanceId: rec.id,
          date: rec.start_date,
          daysLeft: diffDays,
          label: `Scheduled ${rec.service_type}`,
        });
      }
    }

    if (vehicle.controle_technique_expiry) {
      const ctDiff = daysDiffFromRef(vehicle.controle_technique_expiry, refDateIso);
      if (ctDiff !== null && ctDiff <= dateThresholdDays) {
        dateCandidates.push({
          date: vehicle.controle_technique_expiry,
          daysLeft: ctDiff,
          label: 'Contrôle Technique / Safety Service',
        });
      }
    }

    dateCandidates.sort((a, b) => a.daysLeft - b.daysLeft);
    const topDateCandidate = dateCandidates[0];
    const dateTriggered = Boolean(topDateCandidate);

    if (!mileageTriggered && !dateTriggered) {
      continue;
    }

    const triggerType: MaintenanceAlertTriggerType =
      mileageTriggered && dateTriggered ? 'both' : mileageTriggered ? 'mileage' : 'date';
    const severity = computeAlertSeverity(kmRemaining, topDateCandidate?.daysLeft);

    const parts: string[] = [];
    if (mileageTriggered && typeof kmRemaining === 'number' && typeof targetServiceKm === 'number') {
      if (kmRemaining <= 0) {
        parts.push(
          `Service overdue by ${Math.abs(kmRemaining).toLocaleString()} km (odometer ${currentOdo.toLocaleString()} km vs target ${targetServiceKm.toLocaleString()} km)`
        );
      } else {
        parts.push(
          `${kmRemaining.toLocaleString()} km left until ${targetServiceKm.toLocaleString()} km service (current odometer ${currentOdo.toLocaleString()} km)`
        );
      }
    }

    if (dateTriggered && topDateCandidate) {
      const formattedDate = formatHumanDate(topDateCandidate.date);
      if (topDateCandidate.daysLeft < 0) {
        const lateDays = Math.abs(topDateCandidate.daysLeft);
        parts.push(
          `${topDateCandidate.label} overdue by ${lateDays} ${lateDays === 1 ? 'day' : 'days'} (${formattedDate})`
        );
      } else if (topDateCandidate.daysLeft === 0) {
        parts.push(`${topDateCandidate.label} due today (${formattedDate})`);
      } else {
        parts.push(
          `${topDateCandidate.label} due in ${topDateCandidate.daysLeft} ${
            topDateCandidate.daysLeft === 1 ? 'day' : 'days'
          } (${formattedDate})`
        );
      }
    }

    const fpSegments = [vehicle.id];
    if (mileageTriggered && targetServiceKm) fpSegments.push(`km:${targetServiceKm}`);
    if (dateTriggered && topDateCandidate) fpSegments.push(`dt:${topDateCandidate.date}`);

    const headline =
      triggerType === 'both'
        ? `${vehicle.plate_number}: Service due by mileage & date`
        : triggerType === 'mileage'
        ? typeof kmRemaining === 'number' && kmRemaining <= 0
          ? `${vehicle.plate_number}: Service overdue (${Math.abs(kmRemaining).toLocaleString()} km)`
          : `${vehicle.plate_number}: ${kmRemaining?.toLocaleString()} km to scheduled service`
        : topDateCandidate!.daysLeft < 0
        ? `${vehicle.plate_number}: ${topDateCandidate!.label} overdue`
        : topDateCandidate!.daysLeft === 0
        ? `${vehicle.plate_number}: ${topDateCandidate!.label} today`
        : `${vehicle.plate_number}: ${topDateCandidate!.label} in ${topDateCandidate!.daysLeft}d`;

    alerts.push({
      id: `mnt-alert:${fpSegments.join('|')}`,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plate_number,
      modelName: vehicle.model_name,
      branchId: vehicle.branch_id,
      triggerType,
      severity,
      currentOdometerKm: currentOdo,
      nextServiceKm: targetServiceKm,
      kmRemaining,
      scheduledMaintenanceId: topDateCandidate?.maintenanceId,
      scheduledServiceDate: topDateCandidate?.date,
      scheduledServiceLabel: topDateCandidate?.label,
      daysRemaining: topDateCandidate?.daysLeft,
      headline,
      reasonSummary: parts.join(' • '),
    });
  }

  return alerts.sort((a, b) => {
    const rankDiff = severityRank(a.severity) - severityRank(b.severity);
    if (rankDiff !== 0) return rankDiff;
    const aKm = a.kmRemaining ?? Number.POSITIVE_INFINITY;
    const bKm = b.kmRemaining ?? Number.POSITIVE_INFINITY;
    const aDays = a.daysRemaining ?? Number.POSITIVE_INFINITY;
    const bDays = b.daysRemaining ?? Number.POSITIVE_INFINITY;
    if (aDays !== bDays) return aDays - bDays;
    return aKm - bKm;
  });
}

export function resolveMaintenanceAlertRecipients(
  users: User[],
  company: Pick<Company, 'id' | 'name' | 'email'>,
  branchId?: string
): MaintenanceAlertRecipient[] {
  const seenEmails = new Set<string>();
  const recipients: MaintenanceAlertRecipient[] = [];

  for (const user of users) {
    if (user.company_id !== company.id) continue;
    if (user.status && ['Deactivated', 'Suspended'].includes(user.status)) continue;
    if (!MAINTENANCE_OVERSIGHT_ROLES.includes(user.role)) continue;
    if (
      user.role === 'branch_manager' &&
      branchId &&
      user.branch_id &&
      user.branch_id !== branchId &&
      !(user.allowed_branch_ids || []).includes(branchId)
    ) {
      continue;
    }

    const email = (user.email || '').trim().toLowerCase();
    if (!email || !email.includes('@') || seenEmails.has(email)) continue;
    seenEmails.add(email);
    recipients.push({
      name: user.name || 'Fleet Manager',
      email: user.email.trim(),
      role: user.role,
    });
  }

  const companyEmail = (company.email || '').trim().toLowerCase();
  if (recipients.length === 0 && companyEmail && companyEmail.includes('@')) {
    recipients.push({
      name: `${company.name || 'Operations'} Fleet Team`,
      email: company.email.trim(),
      role: 'owner',
    });
  }

  return recipients;
}

export function wasMaintenanceAlertRecentlySent(
  alert: MaintenanceDueAlert,
  recipientEmail: string,
  emailLogs: EmailDeliveryRecord[],
  sentFingerprints: ReadonlySet<string>,
  nowMs = Date.now()
): boolean {
  const fingerprint = `${alert.id}::${recipientEmail.trim().toLowerCase()}`;
  if (sentFingerprints.has(fingerprint) || sentFingerprints.has(alert.id)) {
    return true;
  }

  const normalizedEmail = recipientEmail.trim().toLowerCase();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  return emailLogs.some((log) => {
    if (log.event_key !== 'fleet.maintenance_reminder') return false;
    if (log.recipient_email.trim().toLowerCase() !== normalizedEmail) return false;
    if (log.status === 'Failed' || log.status === 'Bounced') return false;

    const createdMs = new Date(log.created_at).getTime();
    if (Number.isFinite(createdMs) && nowMs - createdMs > sevenDaysMs) {
      return false;
    }

    const haystack = `${log.subject} ${log.body_preview}`;
    if (!haystack.includes(alert.plateNumber)) return false;

    const matchesKm =
      typeof alert.nextServiceKm === 'number' &&
      haystack.includes(alert.nextServiceKm.toLocaleString());
    const matchesDate =
      Boolean(alert.scheduledServiceDate) &&
      haystack.includes(formatHumanDate(alert.scheduledServiceDate));

    return matchesKm || matchesDate || haystack.includes(alert.reasonSummary.slice(0, 32));
  });
}

export function buildPendingMaintenanceAlertDispatches(params: {
  alerts: MaintenanceDueAlert[];
  users: User[];
  company: Pick<Company, 'id' | 'name' | 'email'>;
  emailLogs: EmailDeliveryRecord[];
  sentFingerprints: ReadonlySet<string>;
  nowMs?: number;
}): PendingMaintenanceEmailDispatch[] {
  const dispatches: PendingMaintenanceEmailDispatch[] = [];

  for (const alert of params.alerts) {
    const candidates = resolveMaintenanceAlertRecipients(
      params.users,
      params.company,
      alert.branchId
    );
    const pendingRecipients = candidates.filter(
      (r) =>
        !wasMaintenanceAlertRecentlySent(
          alert,
          r.email,
          params.emailLogs,
          params.sentFingerprints,
          params.nowMs
        )
    );
    if (pendingRecipients.length > 0) {
      dispatches.push({
        alert,
        recipients: pendingRecipients,
        fingerprint: alert.id,
      });
    }
  }

  return dispatches;
}
