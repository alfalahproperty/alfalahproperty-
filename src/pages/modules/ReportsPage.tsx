import React, { useMemo, useState } from 'react';
import { Printer, Download, BarChart3, Search } from 'lucide-react';
import { Timestamp } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { StatusText } from '../../components/ui/StatusText';
import {
  AL_FALAH_LOGO_URL,
  daysUntil,
  formatDate,
  formatPKR,
  formatRentMonth,
  getTodayISO,
  isPaymentOverdue,
} from '../../utils/format';

type ReportType =
  | 'total-properties'
  | 'occupancy'
  | 'owners'
  | 'tenants'
  | 'monthly-collection'
  | 'outstanding-rent'
  | 'payment-history'
  | 'maintenance'
  | 'agreement-expiry';

const REPORT_TABS: Array<{ id: ReportType; label: string; staffOnly?: boolean }> = [
  { id: 'total-properties', label: 'Properties' },
  { id: 'occupancy', label: 'Occupancy' },
  { id: 'owners', label: 'Owners', staffOnly: true },
  { id: 'tenants', label: 'Tenants' },
  { id: 'monthly-collection', label: 'Monthly Collection' },
  { id: 'outstanding-rent', label: 'Outstanding Rent' },
  { id: 'payment-history', label: 'Payment History' },
  { id: 'maintenance', label: 'Maintenance' },
  { id: 'agreement-expiry', label: 'Agreement Expiry' },
];

function toIsoDate(value?: string | Timestamp | null): string {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Timestamp || typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString().slice(0, 10);
  }
  return '';
}

function inDateRange(dateStr: string, from: string, to: string): boolean {
  if (!from && !to) return true;
  if (!dateStr) return false;
  if (from && dateStr < from) return false;
  if (to && dateStr > to) return false;
  return true;
}

export function ReportsPage() {
  const { profile } = useAuth();
  const {
    properties,
    owners,
    tenants,
    agreements,
    payments,
    maintenanceRequests,
  } = usePmsData();

  const isStaff = profile?.role === 'admin' || profile?.role === 'manager';

  const [activeReport, setActiveReport] = useState<ReportType>('total-properties');
  const [search, setSearch] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const availableTabs = useMemo(
    () => REPORT_TABS.filter((t) => !t.staffOnly || isStaff),
    [isStaff]
  );

  const normalizedQuery = search.trim().toLowerCase();

  const filteredProperties = useMemo(() => {
    return properties.filter((p) => {
      if (!inDateRange(toIsoDate(p.createdAt), dateFrom, dateTo)) return false;
      if (!normalizedQuery) return true;
      return (
        p.propertyCode.toLowerCase().includes(normalizedQuery) ||
        p.title.toLowerCase().includes(normalizedQuery) ||
        p.propertyType.toLowerCase().includes(normalizedQuery) ||
        p.area.toLowerCase().includes(normalizedQuery) ||
        p.city.toLowerCase().includes(normalizedQuery) ||
        p.ownerName.toLowerCase().includes(normalizedQuery) ||
        (p.currentTenantName ?? '').toLowerCase().includes(normalizedQuery) ||
        p.status.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [properties, dateFrom, dateTo, normalizedQuery]);

  const filteredOwners = useMemo(() => {
    return owners.filter((o) => {
      if (!inDateRange(toIsoDate(o.createdAt), dateFrom, dateTo)) return false;
      if (!normalizedQuery) return true;
      return (
        o.ownerCode.toLowerCase().includes(normalizedQuery) ||
        o.fullName.toLowerCase().includes(normalizedQuery) ||
        o.email.toLowerCase().includes(normalizedQuery) ||
        o.phone.toLowerCase().includes(normalizedQuery) ||
        o.status.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [owners, dateFrom, dateTo, normalizedQuery]);

  const filteredTenants = useMemo(() => {
    return tenants.filter((t) => {
      const refDate = t.rentalStartDate || toIsoDate(t.createdAt);
      if (!inDateRange(refDate, dateFrom, dateTo)) return false;
      if (!normalizedQuery) return true;
      return (
        t.tenantCode.toLowerCase().includes(normalizedQuery) ||
        t.fullName.toLowerCase().includes(normalizedQuery) ||
        t.phone.toLowerCase().includes(normalizedQuery) ||
        t.email.toLowerCase().includes(normalizedQuery) ||
        (t.assignedPropertyTitle ?? '').toLowerCase().includes(normalizedQuery) ||
        t.status.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [tenants, dateFrom, dateTo, normalizedQuery]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      const refDate = p.paymentDate || p.dueDate;
      if (!inDateRange(refDate, dateFrom, dateTo)) return false;
      if (!normalizedQuery) return true;
      return (
        p.paymentCode.toLowerCase().includes(normalizedQuery) ||
        p.tenantName.toLowerCase().includes(normalizedQuery) ||
        p.propertyTitle.toLowerCase().includes(normalizedQuery) ||
        p.rentMonth.toLowerCase().includes(normalizedQuery) ||
        formatRentMonth(p.rentMonth).toLowerCase().includes(normalizedQuery) ||
        p.paymentMethod.toLowerCase().includes(normalizedQuery) ||
        p.status.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [payments, dateFrom, dateTo, normalizedQuery]);

  const monthlyTotals = useMemo(() => {
    const map = new Map<
      string,
      { month: string; billed: number; collected: number; balance: number; count: number }
    >();
    filteredPayments.forEach((p) => {
      const curr = map.get(p.rentMonth) ?? {
        month: p.rentMonth,
        billed: 0,
        collected: 0,
        balance: 0,
        count: 0,
      };
      curr.billed += p.rentAmount;
      curr.collected += p.amountPaid;
      curr.balance += p.remainingBalance;
      curr.count += 1;
      map.set(p.rentMonth, curr);
    });
    return Array.from(map.values()).sort((a, b) => b.month.localeCompare(a.month));
  }, [filteredPayments]);

  const outstandingList = useMemo(
    () => filteredPayments.filter((p) => p.remainingBalance > 0),
    [filteredPayments]
  );

  const filteredMaintenance = useMemo(() => {
    return maintenanceRequests.filter((m) => {
      if (!inDateRange(m.requestDate, dateFrom, dateTo)) return false;
      if (!normalizedQuery) return true;
      return (
        m.requestCode.toLowerCase().includes(normalizedQuery) ||
        m.title.toLowerCase().includes(normalizedQuery) ||
        m.propertyTitle.toLowerCase().includes(normalizedQuery) ||
        m.tenantName.toLowerCase().includes(normalizedQuery) ||
        m.category.toLowerCase().includes(normalizedQuery) ||
        m.priority.toLowerCase().includes(normalizedQuery) ||
        m.status.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [maintenanceRequests, dateFrom, dateTo, normalizedQuery]);

  const expiryList = useMemo(() => {
    return agreements
      .filter((a) => {
        if (!inDateRange(a.endDate, dateFrom, dateTo)) return false;
        if (!normalizedQuery) return true;
        return (
          a.agreementCode.toLowerCase().includes(normalizedQuery) ||
          a.propertyTitle.toLowerCase().includes(normalizedQuery) ||
          a.tenantName.toLowerCase().includes(normalizedQuery) ||
          a.ownerName.toLowerCase().includes(normalizedQuery) ||
          a.status.toLowerCase().includes(normalizedQuery)
        );
      })
      .sort((a, b) => a.endDate.localeCompare(b.endDate));
  }, [agreements, dateFrom, dateTo, normalizedQuery]);

  const handleExportCsv = () => {
    let headers: string[] = [];
    let rows: string[][] = [];

    if (activeReport === 'total-properties' || activeReport === 'occupancy') {
      headers = ['Code', 'Title', 'Type', 'Area', 'City', 'Owner', 'Monthly Rent (PKR)', 'Status'];
      rows = filteredProperties.map((p) => [
        p.propertyCode,
        p.title,
        p.propertyType,
        p.area,
        p.city,
        p.ownerName,
        String(p.monthlyRent),
        p.status,
      ]);
    } else if (activeReport === 'owners') {
      headers = ['Code', 'Name', 'Email', 'Phone', 'Properties', 'Status'];
      rows = filteredOwners.map((o) => [
        o.ownerCode,
        o.fullName,
        o.email,
        o.phone,
        String(properties.filter((p) => p.ownerId === o.id).length),
        o.status,
      ]);
    } else if (activeReport === 'tenants') {
      headers = ['Code', 'Name', 'Phone', 'Assigned Property', 'Lease Start', 'Lease End', 'Status'];
      rows = filteredTenants.map((t) => [
        t.tenantCode,
        t.fullName,
        t.phone,
        t.assignedPropertyTitle || 'Unassigned',
        t.rentalStartDate || '',
        t.rentalEndDate || '',
        t.status,
      ]);
    } else if (activeReport === 'monthly-collection') {
      headers = ['Month', 'Entries', 'Total Billed (PKR)', 'Collected (PKR)', 'Remaining (PKR)'];
      rows = monthlyTotals.map((m) => [
        m.month,
        String(m.count),
        String(m.billed),
        String(m.collected),
        String(m.balance),
      ]);
    } else if (activeReport === 'outstanding-rent' || activeReport === 'payment-history') {
      const list = activeReport === 'outstanding-rent' ? outstandingList : filteredPayments;
      headers = ['Payment Code', 'Tenant', 'Property', 'Month', 'Rent (PKR)', 'Paid (PKR)', 'Balance (PKR)', 'Status'];
      rows = list.map((p) => [
        p.paymentCode,
        p.tenantName,
        p.propertyTitle,
        p.rentMonth,
        String(p.rentAmount),
        String(p.amountPaid),
        String(p.remainingBalance),
        p.status,
      ]);
    } else if (activeReport === 'maintenance') {
      headers = ['Request Code', 'Title', 'Property', 'Tenant', 'Category', 'Priority', 'Date', 'Status'];
      rows = filteredMaintenance.map((m) => [
        m.requestCode,
        m.title,
        m.propertyTitle,
        m.tenantName,
        m.category,
        m.priority,
        m.requestDate,
        m.status,
      ]);
    } else {
      headers = ['Agreement Code', 'Property', 'Tenant', 'Start Date', 'End Date', 'Monthly Rent (PKR)', 'Status'];
      rows = expiryList.map((a) => [
        a.agreementCode,
        a.propertyTitle,
        a.tenantName,
        a.startDate,
        a.endDate,
        String(a.monthlyRent),
        a.status,
      ]);
    }

    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `alfalah-${activeReport}-${getTodayISO()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            Reports & Financial Statements
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            Live reports generated from Firestore records with print/PDF and CSV export.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#10264A] bg-white border border-[#CBD5E1] hover:bg-[#F5F7FB] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Print / PDF Report
          </button>
        </div>
      </div>

      {/* Report Selector, Search & Date Filter */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 space-y-4 no-print">
        <div className="flex flex-wrap gap-1.5">
          {availableTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveReport(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeReport === tab.id
                  ? 'bg-[#10264A] text-white'
                  : 'bg-[#F5F7FB] text-[#182235] hover:bg-[#E2E8F0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row md:items-center gap-3 pt-3 border-t border-[#E2E8F0] text-xs">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-3.5 h-3.5 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search code, property, owner, tenant, month, or status..."
              className="w-full pl-8 pr-3 py-1.5 text-xs border border-[#CBD5E1] rounded-lg"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#718096]">Date Filter:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg"
            />
            <span className="text-[#718096]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-2.5 py-1.5 border border-[#CBD5E1] rounded-lg"
            />
            {(dateFrom || dateTo || search) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                  setSearch('');
                }}
                className="text-xs font-semibold text-[#173B69] hover:underline cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Printable Report Surface */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-[#E2E8F0] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Seal"
              className="h-12 w-12 object-contain"
            />
            <div>
              <h3 className="text-base font-bold text-[#10264A]">
                Al Falah Property Management —{' '}
                {availableTabs.find((t) => t.id === activeReport)?.label} Report
              </h3>
              <p className="text-xs text-[#718096]">
                Generated on {formatDate(getTodayISO())} · Prepared for{' '}
                {profile?.fullName}
                {(dateFrom || dateTo) && ` · Period: ${dateFrom || 'Start'} to ${dateTo || 'Present'}`}
                {search.trim() && ` · Query: "${search.trim()}"`}
              </p>
            </div>
          </div>
          <BarChart3 className="w-5 h-5 text-[#D4A72C] no-print" />
        </div>

        <div className="overflow-x-auto">
          {activeReport === 'total-properties' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Location</th>
                  <th className="py-3 px-4">Owner</th>
                  <th className="py-3 px-4 text-right">Monthly Rent</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredProperties.map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{p.propertyCode}</td>
                    <td className="py-2.5 px-4 font-medium">{p.title}</td>
                    <td className="py-2.5 px-4 text-xs">{p.propertyType}</td>
                    <td className="py-2.5 px-4 text-xs">
                      {p.area}, {p.city}
                    </td>
                    <td className="py-2.5 px-4 text-xs">{p.ownerName}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatPKR(p.monthlyRent)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={p.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeReport === 'occupancy' && (
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 tabular-nums">
                <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
                  <p className="text-xs text-[#718096]">Total Units</p>
                  <p className="text-xl font-bold text-[#10264A] font-mono">
                    {filteredProperties.length}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
                  <p className="text-xs text-[#718096]">Occupied</p>
                  <p className="text-xl font-bold text-[#173B69] font-mono">
                    {filteredProperties.filter((p) => p.status === 'Occupied').length}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
                  <p className="text-xs text-[#718096]">Vacant / Available</p>
                  <p className="text-xl font-bold text-[#16865B] font-mono">
                    {filteredProperties.filter((p) => p.status === 'Available').length}
                  </p>
                </div>
                <div className="p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
                  <p className="text-xs text-[#718096]">Maintenance / Inactive</p>
                  <p className="text-xl font-bold text-[#D99A22] font-mono">
                    {
                      filteredProperties.filter(
                        (p) =>
                          p.status === 'Under Maintenance' || p.status === 'Inactive'
                      ).length
                    }
                  </p>
                </div>
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                    <th className="py-2.5 px-4">Property</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4">Current Tenant</th>
                    <th className="py-2.5 px-4 text-right">Monthly Rent</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {filteredProperties.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 px-4 font-medium">
                        {p.propertyCode} · {p.title}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={p.status} />
                      </td>
                      <td className="py-2.5 px-4 text-xs">
                        {p.currentTenantName || 'Vacant'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {formatPKR(p.monthlyRent)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {activeReport === 'owners' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Owner Name</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4 text-right">Properties</th>
                  <th className="py-3 px-4 text-right">Rent Collected</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredOwners.map((o) => {
                  const pCount = properties.filter((p) => p.ownerId === o.id).length;
                  const collected = filteredPayments
                    .filter((pay) => pay.ownerId === o.id)
                    .reduce((s, pay) => s + pay.amountPaid, 0);
                  return (
                    <tr key={o.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">{o.ownerCode}</td>
                      <td className="py-2.5 px-4 font-medium">{o.fullName}</td>
                      <td className="py-2.5 px-4 text-xs">
                        {o.phone} · {o.email}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {pCount}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-[#16865B] tabular-nums">
                        {formatPKR(collected)}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={o.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeReport === 'tenants' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Tenant Name</th>
                  <th className="py-3 px-4">Phone</th>
                  <th className="py-3 px-4">Assigned Property</th>
                  <th className="py-3 px-4">Lease Term</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredTenants.map((t) => (
                  <tr key={t.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{t.tenantCode}</td>
                    <td className="py-2.5 px-4 font-medium">{t.fullName}</td>
                    <td className="py-2.5 px-4 text-xs">{t.phone}</td>
                    <td className="py-2.5 px-4 text-xs">
                      {t.assignedPropertyTitle || 'Unassigned'}
                    </td>
                    <td className="py-2.5 px-4 text-xs tabular-nums">
                      {t.rentalStartDate
                        ? `${formatDate(t.rentalStartDate)} – ${formatDate(
                            t.rentalEndDate
                          )}`
                        : '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeReport === 'monthly-collection' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Billing Month</th>
                  <th className="py-3 px-4 text-right">Records</th>
                  <th className="py-3 px-4 text-right">Total Billed</th>
                  <th className="py-3 px-4 text-right">Collected</th>
                  <th className="py-3 px-4 text-right">Outstanding</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {monthlyTotals.map((m) => (
                  <tr key={m.month}>
                    <td className="py-2.5 px-4 font-medium">
                      {formatRentMonth(m.month)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {m.count}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatPKR(m.billed)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#16865B] font-semibold tabular-nums">
                      {formatPKR(m.collected)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#D99A22] font-semibold tabular-nums">
                      {formatPKR(m.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {(activeReport === 'outstanding-rent' ||
            activeReport === 'payment-history') && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Tenant</th>
                  <th className="py-3 px-4">Property</th>
                  <th className="py-3 px-4">Month</th>
                  <th className="py-3 px-4 text-right">Rent</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {(activeReport === 'outstanding-rent'
                  ? outstandingList
                  : filteredPayments
                ).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{p.paymentCode}</td>
                    <td className="py-2.5 px-4">{p.tenantName}</td>
                    <td className="py-2.5 px-4 text-xs">{p.propertyTitle}</td>
                    <td className="py-2.5 px-4 text-xs tabular-nums">{p.rentMonth}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                      {formatPKR(p.rentAmount)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#16865B] tabular-nums">
                      {formatPKR(p.amountPaid)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-[#D99A22] tabular-nums">
                      {formatPKR(p.remainingBalance)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText
                        status={
                          isPaymentOverdue(p) && p.status === 'Pending'
                            ? 'Overdue'
                            : p.status
                        }
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeReport === 'maintenance' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Title</th>
                  <th className="py-3 px-4">Property</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Priority</th>
                  <th className="py-3 px-4">Submitted</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {filteredMaintenance.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-mono text-xs">{m.requestCode}</td>
                    <td className="py-2.5 px-4 font-medium">{m.title}</td>
                    <td className="py-2.5 px-4 text-xs">{m.propertyTitle}</td>
                    <td className="py-2.5 px-4 text-xs">{m.category}</td>
                    <td className="py-2.5 px-4">
                      <StatusText status={m.priority} />
                    </td>
                    <td className="py-2.5 px-4 text-xs tabular-nums">
                      {formatDate(m.requestDate)}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={m.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeReport === 'agreement-expiry' && (
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F5F7FB] border-b border-[#E2E8F0] text-xs font-semibold text-[#718096]">
                  <th className="py-3 px-4">Agreement</th>
                  <th className="py-3 px-4">Property</th>
                  <th className="py-3 px-4">Tenant</th>
                  <th className="py-3 px-4">End Date</th>
                  <th className="py-3 px-4 text-right">Days Remaining</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {expiryList.map((a) => {
                  const d = daysUntil(a.endDate);
                  return (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono text-xs">
                        {a.agreementCode}
                      </td>
                      <td className="py-2.5 px-4 font-medium">{a.propertyTitle}</td>
                      <td className="py-2.5 px-4 text-xs">{a.tenantName}</td>
                      <td className="py-2.5 px-4 text-xs tabular-nums">
                        {formatDate(a.endDate)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono text-xs tabular-nums">
                        {d === null ? '—' : d >= 0 ? `${d}d` : `Expired ${Math.abs(d)}d ago`}
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusText status={a.status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
