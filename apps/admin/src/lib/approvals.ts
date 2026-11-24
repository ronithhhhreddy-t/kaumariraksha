// Two-person rule for safety-critical changes: emergency numbers and helplines need TWO approvers other than
// the requester; "24×7 staffed", help-point phone numbers, danger signs, legal summaries and red alerts need
// ONE approver other than the requester. Nobody can approve their own change; super admins can't bypass it.
export type CriticalKind = 'helpline' | 'emergency_number' | 'staffed_24x7' | 'helppoint_phone' | 'danger_sign' | 'legal_summary' | 'red_alert' | 'normal';
export interface ChangeRequest { id: string; kind: CriticalKind; target: string; before: unknown; after: unknown; requestedBy: string; approvals: string[]; status: 'pending' | 'approved' | 'rejected' | 'published' }
export const approversNeeded = (k: CriticalKind): number => (k === 'helpline' || k === 'emergency_number' ? 2 : k === 'normal' ? 0 : 1);
export function approve(cr: ChangeRequest, userId: string): ChangeRequest | { error: string } {
  if (userId === cr.requestedBy) return { error: 'You cannot approve your own change' };
  if (cr.approvals.includes(userId)) return { error: 'Already approved by you' };
  const approvals = [...cr.approvals, userId];
  return { ...cr, approvals, status: approvals.length >= approversNeeded(cr.kind) ? 'approved' : 'pending' };
}
export const canPublish = (cr: ChangeRequest): boolean => cr.approvals.filter((a) => a !== cr.requestedBy).length >= approversNeeded(cr.kind);
