import React from 'react';
import {
  ShieldCheck,
  Briefcase,
  Building2,
  KeyRound,
  ArrowRight,
  UserPlus,
  Lock,
} from 'lucide-react';
import { AL_FALAH_LOGO_URL } from '../../utils/format';
import { AUTH_PATHS } from '../../utils/authRoutes';

interface RoleSelectionPageProps {
  onNavigatePath: (path: string) => void;
}

export function RoleSelectionPage({ onNavigatePath }: RoleSelectionPageProps) {
  return (
    <div className="min-h-screen bg-[#F5F7FB] flex flex-col">
      {/* Top Header */}
      <header className="bg-[#10264A] text-white border-b border-[#D4A72C]/30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="bg-white rounded-full p-1 shrink-0 shadow-sm">
              <img
                src={AL_FALAH_LOGO_URL}
                alt="Al Falah Property Management Seal"
                className="h-12 w-12 object-contain"
              />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-white leading-tight">
                Al Falah Property Management System
              </h1>
              <p className="text-xs text-[#D4A72C] font-medium">
                Official Role-Based Access Portal
              </p>
            </div>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
            <Lock className="w-3.5 h-3.5 text-[#D4A72C]" />
            <span>Protected Role Portals</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 flex flex-col justify-center">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center justify-center bg-white border border-[#E2E8F0] rounded-2xl p-3 shadow-sm mb-4">
            <img
              src={AL_FALAH_LOGO_URL}
              alt="Al Falah Property Management Seal"
              className="h-20 w-20 object-contain"
            />
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold text-[#10264A] [text-wrap:balance]">
            Select Your Portal to Sign In
          </h2>
          <p className="text-sm text-[#718096] mt-2 leading-relaxed">
            Choose your authorized account role below. Each role signs in through its
            own dedicated portal and transitions strictly to its authorized workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {/* Card 1: Administrator */}
          <div className="bg-white border border-[#E2E8F0] hover:border-[#173B69] rounded-xl p-6 flex flex-col justify-between transition-all shadow-xs hover:shadow-md">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#10264A] text-[#D4A72C] flex items-center justify-center mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D4A72C] mb-1">
                System Governance
              </p>
              <h3 className="text-lg font-bold text-[#10264A] mb-2">
                Administrator
              </h3>
              <p className="text-xs text-[#718096] leading-relaxed mb-5">
                Full system control, pending user approvals, staff account creation,
                audit logs, reports, and global settings.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.adminLogin)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
              >
                <span>Admin Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-center text-[#718096]">
                Authorized administrators only
              </p>
            </div>
          </div>

          {/* Card 2: Property Manager */}
          <div className="bg-white border border-[#E2E8F0] hover:border-[#173B69] rounded-xl p-6 flex flex-col justify-between transition-all shadow-xs hover:shadow-md">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#173B69] text-white flex items-center justify-center mb-4">
                <Briefcase className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#173B69] mb-1">
                Operations Staff
              </p>
              <h3 className="text-lg font-bold text-[#10264A] mb-2">
                Property Manager
              </h3>
              <p className="text-xs text-[#718096] leading-relaxed mb-5">
                Manage properties, owners, tenants, rental agreements, PKR rent
                collections, and maintenance workflows.
              </p>
            </div>

            <div className="space-y-3 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.managerLogin)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#173B69] hover:bg-[#10264A] rounded-lg transition-colors cursor-pointer"
              >
                <span>Manager Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-center text-[#718096]">
                Accounts provisioned by Admin
              </p>
            </div>
          </div>

          {/* Card 3: Property Owner */}
          <div className="bg-white border border-[#E2E8F0] hover:border-[#D4A72C] rounded-xl p-6 flex flex-col justify-between transition-all shadow-xs hover:shadow-md">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#D4A72C]/15 text-[#10264A] border border-[#D4A72C]/40 flex items-center justify-center mb-4">
                <Building2 className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D99A22] mb-1">
                Portfolio Portal
              </p>
              <h3 className="text-lg font-bold text-[#10264A] mb-2">
                Property Owner
              </h3>
              <p className="text-xs text-[#718096] leading-relaxed mb-5">
                Monitor your properties, tenant occupancy, monthly PKR rent
                collections, statements, and maintenance updates.
              </p>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.ownerLogin)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
              >
                <span>Owner Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.ownerSignup)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#173B69] bg-[#F5F7FB] hover:bg-[#E2E8F0]/60 border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register as Owner</span>
              </button>
            </div>
          </div>

          {/* Card 4: Tenant */}
          <div className="bg-white border border-[#E2E8F0] hover:border-[#16865B] rounded-xl p-6 flex flex-col justify-between transition-all shadow-xs hover:shadow-md">
            <div>
              <div className="w-11 h-11 rounded-xl bg-[#16865B]/12 text-[#16865B] border border-[#16865B]/30 flex items-center justify-center mb-4">
                <KeyRound className="w-5 h-5" />
              </div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#16865B] mb-1">
                Resident Portal
              </p>
              <h3 className="text-lg font-bold text-[#10264A] mb-2">
                Tenant
              </h3>
              <p className="text-xs text-[#718096] leading-relaxed mb-5">
                View your leased property, rental agreement terms, PKR rent payment
                receipts, and submit maintenance requests.
              </p>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-[#E2E8F0]">
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.tenantLogin)}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-semibold text-white bg-[#10264A] hover:bg-[#173B69] rounded-lg transition-colors cursor-pointer"
              >
                <span>Tenant Login</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigatePath(AUTH_PATHS.tenantSignup)}
                className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold text-[#173B69] bg-[#F5F7FB] hover:bg-[#E2E8F0]/60 border border-[#CBD5E1] rounded-lg transition-colors cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Register as Tenant</span>
              </button>
            </div>
          </div>
        </div>
      </main>

      <footer className="py-5 px-6 text-center text-xs text-[#718096] border-t border-[#E2E8F0] bg-white">
        Al Falah Property Management System · Secure Role-Protected Portal · All
        registrations require Administrator verification
      </footer>
    </div>
  );
}
