export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, '');
  return /^\+?[0-9]{7,16}$/.test(cleaned);
}

export function sanitizeStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function validatePositiveNumber(val: number | string, label: string, allowZero = false): string | null {
  const num = Number(val);
  if (!Number.isFinite(num)) return `${label} must be a valid number.`;
  if (allowZero ? num < 0 : num <= 0) {
    return `${label} must be ${allowZero ? 'zero or greater' : 'greater than zero'}.`;
  }
  return null;
}

export function validateDateRange(startDate: string, endDate: string): string | null {
  if (!startDate || !endDate) return 'Both start and end dates are required.';
  if (endDate <= startDate) return 'End date must be strictly after start date.';
  return null;
}

export function validateUploadFile(file: File, allowedTypes: string[], maxSizeMB: number): string | null {
  if (!allowedTypes.includes(file.type)) {
    return `Unsupported file type (${file.type || 'unknown'}). Allowed: ${allowedTypes.join(', ')}`;
  }
  if (file.size > maxSizeMB * 1024 * 1024) {
    return `File "${file.name}" exceeds the ${maxSizeMB}MB maximum limit.`;
  }
  return null;
}

export function isSafeHttpUrl(url: string): boolean {
  if (!url) return false;
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://localhost';
    const parsed = new URL(url, base);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
