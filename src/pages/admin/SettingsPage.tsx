import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/ui/ToastContext';
import { getSystemSettings, saveSystemSettings } from '../../services/pmsService';
import { extractErrorMessage } from '../../lib/firebase';

export function SettingsPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const [organizationName, setOrganizationName] = useState(
    'Al Falah Property Management System'
  );
  const [defaultDueDay, setDefaultDueDay] = useState(5);
  const [gracePeriodDays, setGracePeriodDays] = useState(5);
  const [allowPublicRegistration, setAllowPublicRegistration] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getSystemSettings()
      .then((res) => {
        if (res) {
          setOrganizationName(res.organizationName);
          setDefaultDueDay(res.defaultDueDay);
          setGracePeriodDays(res.gracePeriodDays);
          setAllowPublicRegistration(res.allowPublicRegistration);
        }
      })
      .catch((err) => showToast(extractErrorMessage(err), 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    try {
      await saveSystemSettings(
        {
          uid: profile.uid,
          fullName: profile.fullName,
          role: profile.role,
        },
        {
          organizationName,
          defaultDueDay,
          gracePeriodDays,
          allowPublicRegistration,
        }
      );
      showToast('System settings saved to Firestore.', 'success');
    } catch (err) {
      showToast(extractErrorMessage(err), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white border border-[#E2E8F0] rounded-xl p-8 text-sm text-[#718096]">
        Loading settings...
      </div>
    );
  }

  return (
    <div className="max-w-2xl bg-white border border-[#E2E8F0] rounded-xl p-6">
      <h2 className="text-lg font-bold text-[#10264A] mb-1">
        System Configuration
      </h2>
      <p className="text-sm text-[#718096] mb-6">
        Manage organization-wide billing defaults and registration governance.
      </p>

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label className="block text-xs font-semibold text-[#182235] mb-1.5">
            Organization Name
          </label>
          <input
            type="text"
            required
            maxLength={160}
            value={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1.5">
              Default Monthly Due Day (1–28)
            </label>
            <input
              type="number"
              min={1}
              max={28}
              value={defaultDueDay}
              onChange={(e) => setDefaultDueDay(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#182235] mb-1.5">
              Grace Period (Days)
            </label>
            <input
              type="number"
              min={0}
              max={30}
              value={gracePeriodDays}
              onChange={(e) => setGracePeriodDays(Number(e.target.value))}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-lg tabular-nums"
            />
          </div>
        </div>

        <label className="flex items-center gap-2.5 text-sm text-[#182235] pt-2 cursor-pointer">
          <input
            type="checkbox"
            checked={allowPublicRegistration}
            onChange={(e) => setAllowPublicRegistration(e.target.checked)}
            className="rounded border-[#CBD5E1] text-[#10264A]"
          />
          <span>Allow public Tenant/Owner account registration (requires Admin approval)</span>
        </label>

        <div className="pt-4 border-t border-[#E2E8F0] flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </form>
    </div>
  );
}
