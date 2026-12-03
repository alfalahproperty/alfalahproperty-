import { Timestamp } from 'firebase/firestore';
import { PaymentStatus, RentPaymentRecord } from '../types/pms';

export const AL_FALAH_LOGO_URL = '/assets/aistudio/Alfalah_Property_Management_Seal__1__55c0f16e.png';

export function formatPKR(amount: number | undefined | null): string {
  const num = Number(amount ?? 0);
  if (!Number.isFinite(num)) return 'PKR 0';
  return `PKR ${new Intl.NumberFormat('en-PK', {
    maximumFractionDigits: 0,
  }).format(num)}`;
}

export function formatDate(value?: string | Timestamp | null): string {
  if (!value) return '—';
  if (typeof value === 'string') {
    const parsed = new Date(value + (value.length === 10 ? 'T00:00:00' : ''));
    if (Number.isNaN(parsed.getTime())) return value;
    return parsed.toLocaleDateString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }
  return '—';
}

export function formatDateTime(value?: Timestamp | null): string {
  if (!value) return '—';
  return value.toDate().toLocaleString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatRentMonth(rentMonth: string): string {
  const [year, month] = rentMonth.split('-');
  if (!year || !month) return rentMonth;
  const date = new Date(Number(year), Number(month) - 1, 1);
  if (Number.isNaN(date.getTime())) return rentMonth;
  return date.toLocaleDateString('en-PK', { month: 'long', year: 'numeric' });
}

export function getTodayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getCurrentMonthISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function buildDueDate(rentMonth: string, dueDay: number): string {
  const safeDay = Math.min(Math.max(Math.round(dueDay), 1), 28);
  return `${rentMonth}-${String(safeDay).padStart(2, '0')}`;
}

export function computePaymentStatus(
  rentAmount: number,
  amountPaid: number,
  dueDate: string
): { status: PaymentStatus; remainingBalance: number } {
  const cleanRent = Math.max(0, Math.round(rentAmount));
  const cleanPaid = Math.min(Math.max(0, Math.round(amountPaid)), cleanRent);
  const remainingBalance = Math.max(0, cleanRent - cleanPaid);

  if (remainingBalance === 0 && cleanRent > 0) {
    return { status: 'Paid', remainingBalance: 0 };
  }
  if (cleanPaid > 0 && remainingBalance > 0) {
    // Check if overdue while partially paid? Prompt lists statuses: Paid, Partially Paid, Pending, Overdue.
    // Overdue if dueDate has passed and balance remains, unless explicitly showing Partially Paid.
    // Let's keep Partially Paid when amountPaid > 0 and remainingBalance > 0, and compute overdue flag separately.
    return { status: 'Partially Paid', remainingBalance };
  }
  const today = getTodayISO();
  if (dueDate && dueDate < today && remainingBalance > 0) {
    return { status: 'Overdue', remainingBalance };
  }
  return { status: 'Pending', remainingBalance };
}

export function isPaymentOverdue(payment: Pick<RentPaymentRecord, 'dueDate' | 'remainingBalance' | 'status'>): boolean {
  if (payment.remainingBalance <= 0) return false;
  if (payment.status === 'Overdue') return true;
  return Boolean(payment.dueDate && payment.dueDate < getTodayISO());
}

export function maskCnic(cnic?: string): string {
  if (!cnic) return 'Not provided';
  const trimmed = cnic.trim();
  if (trimmed.length <= 5) return '•••••';
  return `${trimmed.slice(0, 5)}-${'•'.repeat(Math.max(4, trimmed.length - 7))}-${trimmed.slice(-1)}`;
}

export function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const target = new Date(dateStr + 'T00:00:00');
  const today = new Date(getTodayISO() + 'T00:00:00');
  if (Number.isNaN(target.getTime())) return null;
  return Math.ceil((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function generateCode(prefix: string): string {
  const now = new Date();
  const stamp = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `${prefix}-${stamp}${rand}`;
}
