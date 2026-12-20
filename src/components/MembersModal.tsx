import React, { useState } from 'react';
import { User } from 'firebase/auth';
import { Check, Copy, RefreshCw, Trash2, UserPlus } from 'lucide-react';
import { ModalSheet } from './ModalSheet';
import { Expense, Group, GroupMember, Settlement } from '../types/models';
import { MAX_DISPLAY_NAME_LENGTH, validateMemberName } from '../lib/validation';
import {
  addVirtualMember,
  removeGroupMember,
  rotateGroupInviteCode,
  updateMemberName,
} from '../firebase/service';
import { getFriendlyErrorMessage } from '../firebase/errors';
import { getInitials } from '../lib/format';

interface MembersModalProps {
  open: boolean;
  onClose: () => void;
  group: Group;
  members: GroupMember[];
  expenses: Expense[];
  settlements: Settlement[];
  user: User;
}

export function MembersModal({
  open,
  onClose,
  group,
  members,
  expenses,
  settlements,
  user,
}: MembersModalProps) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [rotating, setRotating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isCreator = group.createdBy === user.uid;

  const memberHasHistory = (memberId: string): boolean => {
    const inExpenses = expenses.some(
      (e) =>
        e.paidByMemberId === memberId || e.splits.some((s) => s.memberId === memberId && s.amountPaise > 0)
    );
    const inSettlements = settlements.some(
      (s) => s.fromMemberId === memberId || s.toMemberId === memberId
    );
    return inExpenses || inSettlements;
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const err = validateMemberName(newName);
    if (err) {
      setError(err);
      return;
    }
    if (members.length >= 30) {
      setError('A group can have up to 30 members.');
      return;
    }
    setBusy(true);
    try {
      await addVirtualMember({
        groupId: group.id,
        displayName: newName,
        actor: user,
      });
      setNewName('');
    } catch (errObj) {
      setError(getFriendlyErrorMessage(errObj));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveRename = async (memberId: string) => {
    setError(null);
    const err = validateMemberName(editingName);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    try {
      await updateMemberName({
        groupId: group.id,
        memberId,
        displayName: editingName,
      });
      setEditingId(null);
      setEditingName('');
    } catch (errObj) {
      setError(getFriendlyErrorMessage(errObj));
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async (member: GroupMember) => {
    setError(null);
    if (memberHasHistory(member.id)) {
      setError(
        `${member.displayName} is part of existing expenses or settlements. Remove or update those records first.`
      );
      return;
    }
    setBusy(true);
    try {
      await removeGroupMember({ group, member, actor: user });
    } catch (errObj) {
      setError(getFriendlyErrorMessage(errObj));
    } finally {
      setBusy(false);
    }
  };

  const copyText = async (value: string, type: 'code' | 'link') => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2000);
    } catch {
      setError('Could not copy automatically. Please copy the invite code manually.');
    }
  };

  const handleRotateCode = async () => {
    setError(null);
    setRotating(true);
    try {
      await rotateGroupInviteCode({ group, actor: user });
    } catch (errObj) {
      setError(getFriendlyErrorMessage(errObj));
    } finally {
      setRotating(false);
    }
  };

  const inviteUrl = `${window.location.origin}/?join=${encodeURIComponent(group.inviteCode)}`;

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title="Members & invite"
      subtitle={`Manage flatmates in ${group.name} or share the invite code.`}
    >
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
        >
          {error}
        </div>
      )}

      <div className="pb-5 mb-5 border-b border-slate-900/[0.08]">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Invite code</h3>
          {isCreator && (
            <button
              type="button"
              onClick={handleRotateCode}
              disabled={rotating}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${rotating ? 'animate-spin' : ''}`} />
              Rotate code
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-500">
          Anyone with this code can sign in with Google and join this group directly.
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <code className="px-3.5 py-2 rounded-xl bg-slate-900/[0.04] text-slate-900 font-mono text-sm font-medium tracking-wider select-all">
            {group.inviteCode}
          </code>
          <button
            type="button"
            onClick={() => copyText(group.inviteCode, 'code')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copiedType === 'code' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedType === 'code' ? 'Copied' : 'Copy code'}
          </button>
          <button
            type="button"
            onClick={() => copyText(inviteUrl, 'link')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            {copiedType === 'link' ? <Check className="w-3.5 h-3.5 text-[#047857]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedType === 'link' ? 'Link copied' : 'Copy invite link'}
          </button>
        </div>
      </div>

      <form onSubmit={handleAddMember} className="mb-5">
        <label htmlFor="add-member-input" className="block text-sm font-semibold text-slate-900 mb-2">
          Add flatmate by name
        </label>
        <div className="flex gap-2">
          <input
            id="add-member-input"
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="e.g. Rohan Mehta"
            maxLength={MAX_DISPLAY_NAME_LENGTH}
            className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !newName.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            Add
          </button>
        </div>
      </form>

      <div>
        <h3 className="text-sm font-semibold text-slate-900 mb-2">
          Current members ({members.length})
        </h3>
        <ul className="divide-y divide-slate-900/[0.06] border-t border-b border-slate-900/[0.06]">
          {members.map((member) => {
            const isEditingThis = editingId === member.id;
            const isOwner = member.role === 'owner';
            const isCurrentUser = member.linkedUid === user.uid;
            return (
              <li key={member.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <div className="w-8 h-8 rounded-full bg-slate-900/[0.06] text-slate-700 text-xs font-semibold flex items-center justify-center shrink-0">
                    {getInitials(member.displayName)}
                  </div>
                  {isEditingThis ? (
                    <div className="flex items-center gap-2 flex-1 min-w-0">
                      <input
                        type="text"
                        value={editingName}
                        onChange={(e) => setEditingName(e.target.value)}
                        maxLength={MAX_DISPLAY_NAME_LENGTH}
                        aria-label="Edit member name"
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-slate-300 text-sm bg-white focus:border-slate-900 focus:outline-none"
                        autoFocus
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveRename(member.id)}
                        disabled={busy}
                        className="text-xs font-medium text-slate-900 hover:underline shrink-0"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setEditingName('');
                        }}
                        className="text-xs text-slate-500 hover:text-slate-700 shrink-0"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {member.displayName}
                        {isCurrentUser && (
                          <span className="text-slate-500 font-normal"> (You)</span>
                        )}
                      </p>
                      <p className="text-xs text-slate-500">
                        {isOwner ? 'Owner' : 'Member'}
                        <span aria-hidden="true"> · </span>
                        {member.isVirtual ? 'Added by name' : 'Google account synced'}
                      </p>
                    </div>
                  )}
                </div>

                {!isEditingThis && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(member.id);
                        setEditingName(member.displayName);
                        setError(null);
                      }}
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      Rename
                    </button>
                    {!isOwner && !isCurrentUser && (
                      <button
                        type="button"
                        onClick={() => handleRemove(member)}
                        disabled={busy}
                        aria-label={`Remove ${member.displayName}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#B84438] hover:bg-[#FEF2F0] transition-colors disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </ModalSheet>
  );
}
