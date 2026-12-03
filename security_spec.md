# Security Specification & Payload-First Verification — Al Falah Property Management System

## 1. Core Data Invariants
1. **Role & Privilege Isolation**: No unauthenticated or non-admin user can create or elevate a user profile to `admin` or `manager` role, or set their own status to `active` (except the runtime bootstrapped admin email with verified token).
2. **PII Isolation**: User profiles, owner records, and tenant records containing CNIC, email, phone, and address are never readable via blanket `isSignedIn()` reads. Access is strictly scoped to Admins, assigned Property Managers, or the record's verified owner/tenant.
3. **Referential & Financial Integrity**:
   - Properties must reference an existing `ownerId` in `/owners/{ownerId}`.
   - Rental agreements must reference existing `propertyId`, `ownerId`, and `tenantId`, and enforce `monthlyRent > 0`.
   - Rent payments must reference an existing `agreementId` and enforce `rentAmount > 0`, `amountPaid >= 0`, `amountPaid <= rentAmount`, and `remainingBalance == rentAmount - amountPaid`.
   - Deterministic rent payment document IDs (`{agreementId}_{rentMonth}`) prevent duplicate monthly billing records.
4. **Terminal State Locking**: Terminated/Expired agreements and Completed/Rejected maintenance requests cannot be modified by non-admins.
5. **Immutable Audit Logs**: `activityLogs` are append-only; updates and deletes are rejected for all clients.
6. **Temporal Integrity**: `createdAt` and `updatedAt` must equal `request.time` on creation; `createdAt` is immutable on update and `updatedAt` must equal `request.time`.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Self-Admin Escalation**: Public user creates `/users/{uid}` with `role: "admin"`, `status: "active"`. Expected: `PERMISSION_DENIED`.
2. **Self-Role Promotion**: Existing tenant updates `/users/{uid}` changing `role` from `"tenant"` to `"manager"`. Expected: `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection**: User includes `isVerified: true` or `bypassAudit: true` when creating a maintenance request. Expected: `PERMISSION_DENIED`.
4. **Unapproved / Unverified Staff Write**: Pending/unapproved user or unverified Staff (`admin`/`manager`) attempts to create a maintenance request or modify portal records. Expected: `PERMISSION_DENIED`. (Primary Admin may still approve unverified Owner/Tenant registrations without spoofing `emailVerified`, granting portal access while `emailVerified` stays independently tracked.)
5. **Cross-Tenant Data Read**: Tenant A reads Tenant B's `/rentPayments/{id}` or `/rentalAgreements/{id}`. Expected: `PERMISSION_DENIED`.
6. **Cross-Owner Property Mutation**: Owner A attempts to update Owner B's `/properties/{id}`. Expected: `PERMISSION_DENIED`.
7. **Orphaned Rental Agreement**: Manager creates `/rentalAgreements/{id}` pointing to non-existent `propertyId: "fake_prop"`. Expected: `PERMISSION_DENIED`.
8. **Negative / Inflated Payment Tampering**: Attempt to write `rentPayments` with `amountPaid: -500` or `amountPaid > rentAmount` or mismatched `remainingBalance`. Expected: `PERMISSION_DENIED`.
9. **Resource Exhaustion / ID Poisoning**: Attempt to write `/properties/{200-char-invalid-id}` or 50KB description string. Expected: `PERMISSION_DENIED`.
10. **Timestamp Spoofing**: Client attempts to forge `createdAt` in the past on document creation or alter `createdAt` on update. Expected: `PERMISSION_DENIED`.
11. **Audit Log Tampering**: User or Manager attempts to `update` or `delete` an entry in `/activityLogs/{logId}`. Expected: `PERMISSION_DENIED`.
12. **Tenant Direct Payment Manipulation**: Tenant attempts to create or update `/rentPayments/{id}` to mark rent as `"Paid"`. Expected: `PERMISSION_DENIED`.
