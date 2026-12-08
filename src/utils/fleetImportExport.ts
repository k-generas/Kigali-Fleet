import { Vehicle, VehicleCategory } from '../types';
import { getVehicleImageUrl } from './vehicleImages';

export interface CsvImportErrorRow {
  rowNumber: number;
  plate: string;
  reason: string;
}

export interface CsvImportParseResult {
  validRows: Omit<Vehicle, 'id'>[];
  errors: CsvImportErrorRow[];
  totalDataRows: number;
}

const VALID_CATEGORIES: VehicleCategory[] = [
  'RAV4',
  'LandCruiser',
  'Coaster',
  'Safari Van',
  'Luxury Sedan',
];

function normalizeCategory(raw: string): VehicleCategory | null {
  const cleaned = raw.trim().toLowerCase();
  if (!cleaned) return 'RAV4';
  if (cleaned === 'rav4' || cleaned === 'suv') return 'RAV4';
  if (cleaned === 'landcruiser' || cleaned === 'land cruiser' || cleaned === 'prado' || cleaned === '4x4') {
    return 'LandCruiser';
  }
  if (cleaned === 'coaster' || cleaned === 'bus') return 'Coaster';
  if (cleaned === 'safari van' || cleaned === 'safarivan' || cleaned === 'van') return 'Safari Van';
  if (cleaned === 'luxury sedan' || cleaned === 'sedan' || cleaned === 'executive') return 'Luxury Sedan';
  const exact = VALID_CATEGORIES.find((c) => c.toLowerCase() === cleaned);
  return exact || null;
}

export function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseVehicleCsvImport(
  csvText: string,
  options: {
    existingPlates: string[];
    companyId: string;
    remainingPlanSlots?: number;
  }
): CsvImportParseResult {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { validRows: [], errors: [], totalDataRows: 0 };
  }

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader =
    firstCells.some((c) => c.includes('plate')) &&
    firstCells.some((c) => c.includes('model') || c.includes('rate') || c.includes('category'));

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const seenPlates = new Set(options.existingPlates.map((p) => p.trim().toUpperCase()).filter(Boolean));
  const maxSlots =
    typeof options.remainingPlanSlots === 'number' ? Math.max(0, options.remainingPlanSlots) : Infinity;

  const validRows: Omit<Vehicle, 'id'>[] = [];
  const errors: CsvImportErrorRow[] = [];

  dataLines.forEach((line, idx) => {
    const rowNumber = hasHeader ? idx + 2 : idx + 1;
    const cells = splitCsvLine(line);
    const plateRaw = (cells[0] || '').trim().toUpperCase();
    const modelRaw = (cells[1] || '').trim();
    const categoryRaw = (cells[2] || '').trim();
    const rateRaw = Number((cells[3] || '').replace(/[^\d.]/g, ''));
    const seatsRaw = Number((cells[4] || '5').replace(/[^\d]/g, '')) || 5;
    const locationRaw = (cells[5] || '').trim() || 'Kigali HQ';
    const insuranceRaw = (cells[6] || '').trim() || '2027-02-28';
    const ctRaw = (cells[7] || '').trim() || '2027-01-31';

    if (!plateRaw || plateRaw.length < 4) {
      errors.push({ rowNumber, plate: plateRaw || '(empty)', reason: 'Missing or invalid plate number.' });
      return;
    }
    if (!modelRaw || modelRaw.length < 2) {
      errors.push({ rowNumber, plate: plateRaw, reason: 'Missing vehicle model name.' });
      return;
    }
    const category = normalizeCategory(categoryRaw);
    if (!category) {
      errors.push({
        rowNumber,
        plate: plateRaw,
        reason: `Unknown category "${categoryRaw}". Use RAV4, LandCruiser, Coaster, Safari Van, or Luxury Sedan.`,
      });
      return;
    }
    if (!Number.isFinite(rateRaw) || rateRaw <= 0) {
      errors.push({ rowNumber, plate: plateRaw, reason: 'Daily rate must be greater than 0 RWF.' });
      return;
    }
    if (seenPlates.has(plateRaw)) {
      errors.push({ rowNumber, plate: plateRaw, reason: 'Duplicate plate already exists in fleet or CSV.' });
      return;
    }
    if (validRows.length >= maxSlots) {
      errors.push({
        rowNumber,
        plate: plateRaw,
        reason: 'Skipped: Subscription vehicle limit reached.',
      });
      return;
    }

    seenPlates.add(plateRaw);
    validRows.push({
      company_id: options.companyId,
      plate_number: plateRaw,
      model_name: modelRaw,
      category,
      daily_rate_rwf: Math.round(rateRaw),
      status: 'Available',
      transmission: 'Automatic',
      fuel_type: category === 'RAV4' || category === 'Luxury Sedan' ? 'Petrol' : 'Diesel',
      seating_capacity: Math.max(2, Math.min(60, seatsRaw)),
      current_odometer_km: 0,
      location: locationRaw,
      image_url: getVehicleImageUrl({ category }),
      insurance_expiry: insuranceRaw,
      controle_technique_expiry: ctRaw,
    });
  });

  return {
    validRows,
    errors,
    totalDataRows: dataLines.length,
  };
}

function escapeCsvCell(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  const safe = /^[=+\-@]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"') || safe.includes('\n')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCompanyCsvExport(
  rows: Record<string, unknown>[],
  columns: { key: string; header: string }[]
): string {
  const headerLine = columns.map((c) => escapeCsvCell(c.header)).join(',');
  const bodyLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(',')
  );
  return [headerLine, ...bodyLines].join('\n');
}
