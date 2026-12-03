import React, { useMemo, useState } from 'react';
import {
  Building2,
  Plus,
  Search,
  Eye,
  Edit3,
  Trash2,
  Upload,
  MapPin,
  BedDouble,
  Bath,
  Maximize2,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { usePmsData } from '../../context/PmsDataContext';
import { useToast } from '../../components/ui/ToastContext';
import { Modal } from '../../components/ui/Modal';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { StatusText } from '../../components/ui/StatusText';
import { EmptyState } from '../../components/ui/EmptyState';
import { Pagination } from '../../components/ui/Pagination';
import {
  PropertyRecord,
  PropertyStatus,
  PropertyType,
  hasAnyManagerPermission,
} from '../../types/pms';
import {
  saveProperty,
  deleteOrArchiveProperty,
  uploadFileToStorage,
} from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';
import { formatDate, formatPKR, generateCode } from '../../utils/format';
import { validatePositiveNumber, validateUploadFile } from '../../utils/validation';

const PROPERTY_TYPES: PropertyType[] = [
  'House',
  'Apartment',
  'Flat',
  'Commercial Property',
  'Shop',
  'Office',
  'Other',
];

const PROPERTY_STATUSES: PropertyStatus[] = [
  'Available',
  'Occupied',
  'Under Maintenance',
  'Inactive',
];

const PAGE_SIZE = 9;

export function PropertiesPage() {
  const { profile } = useAuth();
  const { properties, owners, users, agreements, payments, maintenanceRequests } =
    usePmsData();
  const { showToast } = useToast();

  const isStaff = hasAnyManagerPermission(profile, [
    'manageProperties',
    'manageUnits',
  ]);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | PropertyType>('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | PropertyStatus>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'rent_desc' | 'rent_asc' | 'title'>('newest');
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PropertyRecord | null>(null);
  const [detailTarget, setDetailTarget] = useState<PropertyRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PropertyRecord | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    propertyCode: '',
    title: '',
    propertyType: 'House' as PropertyType,
    address: '',
    city: 'Sahiwal',
    area: '',
    bedrooms: 3,
    bathrooms: 2,
    size: '',
    description: '',
    monthlyRent: 45000,
    securityDeposit: 90000,
    ownerId: '',
    managerId: '',
    status: 'Available' as PropertyStatus,
    images: [] as string[],
  });

  const managers = useMemo(
    () =>
      users.filter(
        (u) =>
          (u.role === 'manager' || u.role === 'admin') && u.status === 'active'
      ),
    [users]
  );

  const cities = useMemo(() => {
    const set = new Set(properties.map((p) => p.city).filter(Boolean));
    return Array.from(set).sort();
  }, [properties]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = properties.filter((p) => {
      if (typeFilter !== 'all' && p.propertyType !== typeFilter) return false;
      if (cityFilter !== 'all' && p.city !== cityFilter) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (!q) return true;
      return (
        p.propertyCode.toLowerCase().includes(q) ||
        p.title.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q) ||
        p.area.toLowerCase().includes(q) ||
        p.city.toLowerCase().includes(q) ||
        p.ownerName.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'rent_desc') return b.monthlyRent - a.monthlyRent;
      if (sortBy === 'rent_asc') return a.monthlyRent - b.monthlyRent;
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      return (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0);
    });
  }, [properties, search, typeFilter, cityFilter, statusFilter, sortBy]);

  const paginated = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, page]);

  const openCreate = () => {
    if (owners.length === 0) {
      showToast('Please add at least one Property Owner before adding a property.', 'error');
      return;
    }
    setEditing(null);
    setForm({
      propertyCode: generateCode('PROP'),
      title: '',
      propertyType: 'House',
      address: '',
      city: 'Sahiwal',
      area: '',
      bedrooms: 3,
      bathrooms: 2,
      size: '10 Marla',
      description: '',
      monthlyRent: 45000,
      securityDeposit: 90000,
      ownerId: owners[0]?.id ?? '',
      managerId: profile?.uid ?? '',
      status: 'Available',
      images: [],
    });
    setFormOpen(true);
  };

  const openEdit = (p: PropertyRecord) => {
    setEditing(p);
    setForm({
      propertyCode: p.propertyCode,
      title: p.title,
      propertyType: p.propertyType,
      address: p.address,
      city: p.city,
      area: p.area,
      bedrooms: p.bedrooms,
      bathrooms: p.bathrooms,
      size: p.size,
      description: p.description ?? '',
      monthlyRent: p.monthlyRent,
      securityDeposit: p.securityDeposit,
      ownerId: p.ownerId,
      managerId: p.managerId ?? '',
      status: p.status,
      images: p.images ?? [],
    });
    setFormOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    if (form.images.length + files.length > 8) {
      showToast('A maximum of 8 images is allowed per property.', 'error');
      return;
    }
    setUploading(true);
    try {
      const urls: string[] = [];
      for (const file of files) {
        const errMsg = validateUploadFile(
          file,
          ['image/jpeg', 'image/png', 'image/webp'],
          5
        );
        if (errMsg) {
          showToast(errMsg, 'error');
          continue;
        }
        const url = await uploadFileToStorage(
          file,
          `properties/${form.propertyCode || 'new'}`
        );
        urls.push(url);
      }
      if (urls.length > 0) {
        setForm((f) => ({ ...f, images: [...f.images, ...urls].slice(0, 8) }));
        showToast(`${urls.length} image(s) uploaded.`, 'success');
      }
    } catch (err) {
      showToast(extractErrorMessage(err, 'Failed to upload image.'), 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;

    if (!form.title.trim() || !form.address.trim() || !form.city.trim() || !form.area.trim()) {
      showToast('Please complete all required location and title fields.', 'error');
      return;
    }
    const rentErr = validatePositiveNumber(form.monthlyRent, 'Monthly Rent', true);
    const depErr = validatePositiveNumber(form.securityDeposit, 'Security Deposit', true);
    if (rentErr || depErr) {
      showToast(rentErr || depErr || 'Invalid financial figures.', 'error');
      return;
    }
    const owner = owners.find((o) => o.id === form.ownerId);
    if (!owner) {
      showToast('Please select a valid Property Owner.', 'error');
      return;
    }

    // Prevent duplicate title + address in same city
    const duplicate = properties.find(
      (p) =>
        p.id !== editing?.id &&
        p.address.trim().toLowerCase() === form.address.trim().toLowerCase() &&
        p.city.trim().toLowerCase() === form.city.trim().toLowerCase()
    );
    if (duplicate) {
      showToast(
        `A property at this address in ${form.city} already exists (${duplicate.propertyCode}).`,
        'error'
      );
      return;
    }

    const manager = managers.find((m) => m.uid === form.managerId);

    setBusy(true);
    try {
      await saveProperty(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        {
          id: editing?.id,
          propertyCode: form.propertyCode,
          title: form.title,
          propertyType: form.propertyType,
          address: form.address,
          city: form.city,
          area: form.area,
          bedrooms: form.bedrooms,
          bathrooms: form.bathrooms,
          size: form.size,
          description: form.description,
          monthlyRent: form.monthlyRent,
          securityDeposit: form.securityDeposit,
          ownerId: owner.id,
          ownerName: owner.fullName,
          ownerUid: owner.userId ?? '',
          managerId: manager?.uid ?? '',
          managerName: manager?.fullName ?? '',
          status: form.status,
          images: form.images,
        }
      );
      showToast(
        editing ? 'Property updated successfully.' : 'Property added successfully.',
        'success'
      );
      setFormOpen(false);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget || !profile) return;
    setBusy(true);
    try {
      const outcome = await deleteOrArchiveProperty(
        { uid: profile.uid, fullName: profile.fullName, role: profile.role },
        deleteTarget
      );
      showToast(
        outcome === 'archived'
          ? `${deleteTarget.title} has historical rental/payment records, so it was archived as Inactive.`
          : `${deleteTarget.title} permanently deleted.`,
        'info'
      );
      setDeleteTarget(null);
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  };

  const detailAgreements = useMemo(() => {
    if (!detailTarget) return [];
    return agreements.filter((a) => a.propertyId === detailTarget.id);
  }, [detailTarget, agreements]);

  const detailPayments = useMemo(() => {
    if (!detailTarget) return [];
    return payments.filter((p) => p.propertyId === detailTarget.id);
  }, [detailTarget, payments]);

  const detailMaintenance = useMemo(() => {
    if (!detailTarget) return [];
    return maintenanceRequests.filter((m) => m.propertyId === detailTarget.id);
  }, [detailTarget, maintenanceRequests]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-[#10264A]">
            {profile?.role === 'tenant'
              ? 'My Rented Property'
              : profile?.role === 'owner'
              ? 'My Properties'
              : 'Property Portfolio'}
          </h2>
          <p className="text-sm text-[#718096] mt-0.5">
            {isStaff
              ? 'Manage residential and commercial units, ownership links, and occupancy status.'
              : 'View complete property specifications, occupancy, and monthly rental terms.'}
          </p>
        </div>
        {isStaff && (
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Property
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="relative lg:col-span-2">
          <Search className="w-4 h-4 text-[#718096] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search property ID, title, area, owner..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-[#CBD5E1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#173B69]/20"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value as 'all' | PropertyType);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
        >
          <option value="all">All Types</option>
          {PROPERTY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as 'all' | PropertyStatus);
            setPage(1);
          }}
          className="px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
        >
          <option value="all">All Statuses</option>
          {PROPERTY_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <div className="flex gap-2">
          <select
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setPage(1);
            }}
            className="flex-1 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
          >
            <option value="all">All Cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="flex-1 px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
            aria-label="Sort properties"
          >
            <option value="newest">Newest</option>
            <option value="rent_desc">Rent High–Low</option>
            <option value="rent_asc">Rent Low–High</option>
            <option value="title">Title A–Z</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No properties found"
          description={
            isStaff
              ? 'No properties match your current filters. Add a property to begin assigning owners, agreements, and rent ledgers.'
              : 'No property records are currently assigned to your account.'
          }
          actionLabel={isStaff ? 'Add First Property' : undefined}
          onAction={isStaff ? openCreate : undefined}
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {paginated.map((p) => (
              <article
                key={p.id}
                className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden flex flex-col hover:border-[#173B69]/40 transition-colors"
              >
                <div className="h-44 bg-[#10264A]/5 relative overflow-hidden border-b border-[#E2E8F0]">
                  {p.images && p.images[0] ? (
                    <img
                      src={p.images[0]}
                      alt={p.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-[#173B69]/40 bg-gradient-to-br from-[#F5F7FB] to-[#E2E8F0]/50">
                      <Building2 className="w-10 h-10 mb-1.5" />
                      <span className="text-xs font-medium text-[#718096]">
                        {p.propertyType}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#718096] mb-1.5">
                    <span className="font-mono font-semibold text-[#173B69]">
                      {p.propertyCode}
                    </span>
                    <StatusText status={p.status} />
                  </div>

                  <h3 className="text-base font-bold text-[#10264A] truncate mb-1">
                    {p.title}
                  </h3>

                  <p className="text-xs text-[#718096] flex items-center gap-1.5 truncate mb-3">
                    <MapPin className="w-3.5 h-3.5 shrink-0 text-[#D4A72C]" />
                    <span className="truncate">
                      {p.area}, {p.city}
                    </span>
                  </p>

                  <div className="flex items-center gap-4 text-xs text-[#182235] py-2.5 border-y border-[#E2E8F0] mb-3 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <BedDouble className="w-3.5 h-3.5 text-[#718096]" />
                      {p.bedrooms} Bed
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Bath className="w-3.5 h-3.5 text-[#718096]" />
                      {p.bathrooms} Bath
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Maximize2 className="w-3.5 h-3.5 text-[#718096]" />
                      {p.size}
                    </span>
                  </div>

                  <div className="space-y-1 text-xs text-[#718096] mb-4">
                    <div className="flex justify-between">
                      <span>Owner</span>
                      <span className="font-medium text-[#182235] truncate max-w-[160px]">
                        {p.ownerName}
                      </span>
                    </div>
                    {p.currentTenantName && (
                      <div className="flex justify-between">
                        <span>Current Tenant</span>
                        <span className="font-medium text-[#16865B] truncate max-w-[160px]">
                          {p.currentTenantName}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-auto pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] text-[#718096]">Monthly Rent</p>
                      <p className="text-sm font-bold text-[#10264A] font-mono tabular-nums">
                        {formatPKR(p.monthlyRent)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setDetailTarget(p)}
                        className="p-2 text-[#173B69] hover:bg-[#F5F7FB] rounded-lg cursor-pointer"
                        title="View property details"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {isStaff && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-2 text-[#10264A] hover:bg-[#F5F7FB] rounded-lg cursor-pointer"
                            title="Edit property"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {profile?.role === 'admin' && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              className="p-2 text-[#D64545] hover:bg-[#D64545]/10 rounded-lg cursor-pointer"
                              title="Delete or archive property"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          <div className="bg-white border border-[#E2E8F0] rounded-xl overflow-hidden">
            <Pagination
              currentPage={page}
              totalItems={filtered.length}
              pageSize={PAGE_SIZE}
              onPageChange={setPage}
            />
          </div>
        </div>
      )}

      {/* Add / Edit Property Modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? `Edit Property · ${editing.propertyCode}` : 'Add New Property'}
        subtitle="Complete property specifications, owner link, and rental pricing"
        size="xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property ID
              </label>
              <input
                type="text"
                disabled
                value={form.propertyCode}
                className="w-full px-3 py-2 text-sm font-mono bg-[#F5F7FB] border border-[#E2E8F0] rounded-lg text-[#718096]"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={form.title}
                onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Al Falah Residency Flat 4B"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property Type *
              </label>
              <select
                value={form.propertyType}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    propertyType: e.target.value as PropertyType,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                City *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={form.city}
                onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Area / Location *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={form.area}
                onChange={(e) => setForm((f) => ({ ...f, area: e.target.value }))}
                placeholder="Farid Town, Phase 2"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Street Address *
            </label>
            <input
              type="text"
              required
              maxLength={300}
              value={form.address}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
              placeholder="House 14-B, Street 3, Farid Town"
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Bedrooms
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.bedrooms}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bedrooms: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Bathrooms
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={form.bathrooms}
                onChange={(e) =>
                  setForm((f) => ({ ...f, bathrooms: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property Size *
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={form.size}
                onChange={(e) => setForm((f) => ({ ...f, size: e.target.value }))}
                placeholder="10 Marla / 1,800 sq ft"
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    status: e.target.value as PropertyStatus,
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                {PROPERTY_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Monthly Rent (PKR) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.monthlyRent}
                onChange={(e) =>
                  setForm((f) => ({ ...f, monthlyRent: Number(e.target.value) }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Security Deposit (PKR) *
              </label>
              <input
                type="number"
                min={0}
                required
                value={form.securityDeposit}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    securityDeposit: Number(e.target.value),
                  }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Property Owner *
              </label>
              <select
                required
                value={form.ownerId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, ownerId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">Select owner...</option>
                {owners.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.ownerCode} · {o.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#182235] mb-1">
                Assigned Manager
              </label>
              <select
                value={form.managerId}
                onChange={(e) =>
                  setForm((f) => ({ ...f, managerId: e.target.value }))
                }
                className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg bg-white"
              >
                <option value="">Unassigned</option>
                {managers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.fullName} ({m.role})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1">
              Description
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={form.description}
              onChange={(e) =>
                setForm((f) => ({ ...f, description: e.target.value }))
              }
              placeholder="Parking, utility meters, nearby landmarks, floor details..."
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#182235]">
                Property Images ({form.images.length}/8)
              </label>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#10264A] bg-[#F5F7FB] border border-[#CBD5E1] rounded-lg hover:bg-slate-100 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Upload Photos'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleImageUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
            </div>
            {form.images.length > 0 && (
              <div className="grid grid-cols-4 gap-2.5 mt-2">
                {form.images.map((url, idx) => (
                  <div
                    key={idx}
                    className="relative h-20 rounded-lg overflow-hidden border border-[#E2E8F0]"
                  >
                    <img
                      src={url}
                      alt={`Property preview ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          images: f.images.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1 right-1 p-0.5 rounded-full bg-black/60 text-white hover:bg-[#D64545] cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm font-medium border border-[#CBD5E1] rounded-lg hover:bg-[#F5F7FB] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
            >
              {busy ? 'Saving...' : editing ? 'Update Property' : 'Save Property'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Property Details Modal */}
      <Modal
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={detailTarget?.title ?? ''}
        subtitle={`${detailTarget?.propertyCode} · ${detailTarget?.propertyType}`}
        size="xl"
      >
        {detailTarget && (
          <div className="space-y-6">
            {detailTarget.images && detailTarget.images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {detailTarget.images.map((url, idx) => (
                  <img
                    key={idx}
                    src={url}
                    alt={`${detailTarget.title} ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-36 w-full object-cover rounded-lg border border-[#E2E8F0]"
                  />
                ))}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-[#F5F7FB] border border-[#E2E8F0]">
              <div>
                <p className="text-xs text-[#718096]">Monthly Rent</p>
                <p className="text-base font-bold text-[#10264A] font-mono tabular-nums">
                  {formatPKR(detailTarget.monthlyRent)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Security Deposit</p>
                <p className="text-base font-bold text-[#10264A] font-mono tabular-nums">
                  {formatPKR(detailTarget.securityDeposit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Status</p>
                <div className="mt-1">
                  <StatusText status={detailTarget.status} />
                </div>
              </div>
              <div>
                <p className="text-xs text-[#718096]">Created</p>
                <p className="text-sm font-medium text-[#182235] tabular-nums">
                  {formatDate(detailTarget.createdAt)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="space-y-2">
                <p>
                  <span className="text-[#718096]">Address:</span>{' '}
                  <span className="font-medium text-[#182235]">
                    {detailTarget.address}, {detailTarget.area}, {detailTarget.city}
                  </span>
                </p>
                <p>
                  <span className="text-[#718096]">Specifications:</span>{' '}
                  <span className="font-medium text-[#182235] tabular-nums">
                    {detailTarget.bedrooms} Bed · {detailTarget.bathrooms} Bath ·{' '}
                    {detailTarget.size}
                  </span>
                </p>
              </div>
              <div className="space-y-2">
                <p>
                  <span className="text-[#718096]">Owner:</span>{' '}
                  <span className="font-medium text-[#182235]">
                    {detailTarget.ownerName}
                  </span>
                </p>
                <p>
                  <span className="text-[#718096]">Assigned Manager:</span>{' '}
                  <span className="font-medium text-[#182235]">
                    {detailTarget.managerName || 'Unassigned'}
                  </span>
                </p>
                <p>
                  <span className="text-[#718096]">Current Tenant:</span>{' '}
                  <span className="font-medium text-[#16865B]">
                    {detailTarget.currentTenantName || 'Vacant'}
                  </span>
                </p>
              </div>
            </div>

            {detailTarget.description && (
              <div>
                <h4 className="text-xs font-semibold text-[#718096] mb-1">
                  Description
                </h4>
                <p className="text-sm text-[#182235] leading-relaxed">
                  {detailTarget.description}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-[#E2E8F0] text-xs">
              <div>
                <p className="font-semibold text-[#10264A] mb-1">
                  Agreements ({detailAgreements.length})
                </p>
                {detailAgreements.slice(0, 3).map((a) => (
                  <p key={a.id} className="text-[#718096] truncate">
                    {a.agreementCode} · {a.tenantName} ({a.status})
                  </p>
                ))}
              </div>
              <div>
                <p className="font-semibold text-[#10264A] mb-1">
                  Rent Entries ({detailPayments.length})
                </p>
                {detailPayments.slice(0, 3).map((pay) => (
                  <p key={pay.id} className="text-[#718096] truncate tabular-nums">
                    {pay.rentMonth} · {formatPKR(pay.amountPaid)} ({pay.status})
                  </p>
                ))}
              </div>
              <div>
                <p className="font-semibold text-[#10264A] mb-1">
                  Maintenance ({detailMaintenance.length})
                </p>
                {detailMaintenance.slice(0, 3).map((m) => (
                  <p key={m.id} className="text-[#718096] truncate">
                    {m.requestCode} · {m.title} ({m.status})
                  </p>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteConfirm}
        title="Delete or Archive Property"
        message={`Proceeding will check "${deleteTarget?.title}" for rental agreements and payment records. If historical records exist, it will be safely archived as Inactive instead of deleted.`}
        confirmLabel="Confirm"
        danger
        loading={busy}
      />
    </div>
  );
}
