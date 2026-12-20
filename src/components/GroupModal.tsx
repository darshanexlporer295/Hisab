import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { ModalSheet } from './ModalSheet';
import { Group, GroupCategory } from '../types/models';
import { GROUP_CATEGORIES } from '../lib/format';
import {
  MAX_DISPLAY_NAME_LENGTH,
  MAX_GROUP_DESCRIPTION_LENGTH,
  MAX_GROUP_NAME_LENGTH,
  validateGroupName,
  validateInviteCode,
} from '../lib/validation';
import { createGroup, joinGroupByInvite, updateGroupDetails } from '../firebase/service';
import { getFriendlyErrorMessage } from '../firebase/errors';
import { Plus, Trash2 } from 'lucide-react';

interface GroupModalProps {
  open: boolean;
  onClose: () => void;
  user: User;
  editingGroup?: Group | null;
  initialTab?: 'create' | 'join';
  initialJoinCode?: string;
  onSuccess: (groupId: string) => void;
}

export function GroupModal({
  open,
  onClose,
  user,
  editingGroup,
  initialTab = 'create',
  initialJoinCode = '',
  onSuccess,
}: GroupModalProps) {
  const isEditing = Boolean(editingGroup);
  const [tab, setTab] = useState<'create' | 'join'>(initialTab);

  // Create / edit state
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GroupCategory>('flat');
  const [flatmateInput, setFlatmateInput] = useState('');
  const [flatmates, setFlatmates] = useState<string[]>([]);

  // Join state
  const [joinCode, setJoinCode] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setSubmitting(false);
    if (editingGroup) {
      setTab('create');
      setName(editingGroup.name);
      setDescription(editingGroup.description);
      setCategory(editingGroup.category);
      setFlatmates([]);
      setFlatmateInput('');
    } else {
      setTab(initialTab);
      setName('');
      setDescription('');
      setCategory('flat');
      setFlatmates([]);
      setFlatmateInput('');
      setJoinCode(initialJoinCode);
    }
  }, [open, editingGroup, initialTab, initialJoinCode]);

  const addFlatmate = () => {
    const trimmed = flatmateInput.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
    if (!trimmed) return;
    if (flatmates.some((f) => f.toLowerCase() === trimmed.toLowerCase())) {
      setFlatmateInput('');
      return;
    }
    setFlatmates((prev) => [...prev, trimmed]);
    setFlatmateInput('');
  };

  const removeFlatmate = (idx: number) => {
    setFlatmates((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmitCreateOrEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const nameErr = validateGroupName(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }

    // Include any pending flatmate typed in the input box
    const finalFlatmates = [...flatmates];
    const pending = flatmateInput.trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
    if (pending && !finalFlatmates.some((f) => f.toLowerCase() === pending.toLowerCase())) {
      finalFlatmates.push(pending);
    }

    setSubmitting(true);
    try {
      if (editingGroup) {
        await updateGroupDetails({
          group: editingGroup,
          name,
          description,
          category,
          actor: user,
        });
        onSuccess(editingGroup.id);
      } else {
        const created = await createGroup({
          name,
          description,
          category,
          initialMemberNames: finalFlatmates,
          user,
        });
        onSuccess(created.id);
      }
      onClose();
    } catch (err) {
      setError(getFriendlyErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const normalized = joinCode.trim().toUpperCase();
    const err = validateInviteCode(normalized);
    if (err) {
      setError(err);
      return;
    }

    setSubmitting(true);
    try {
      const joined = await joinGroupByInvite({
        inviteCode: normalized,
        user,
      });
      onSuccess(joined.groupId);
      onClose();
    } catch (errObj) {
      setError(getFriendlyErrorMessage(errObj));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit group' : tab === 'join' ? 'Join a group' : 'Create a group'}
      subtitle={
        isEditing
          ? 'Update the name, category, or description for this group.'
          : tab === 'join'
          ? 'Enter the invite code shared by your flatmate to sync live.'
          : 'Organize rent, groceries, trips, or shared bills in INR.'
      }
    >
      {!isEditing && (
        <div className="flex items-center gap-1 p-1 mb-5 rounded-xl bg-slate-900/[0.05]">
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setError(null);
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'create'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            New group
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('join');
              setError(null);
            }}
            className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
              tab === 'join'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Join with code
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
        >
          {error}
        </div>
      )}

      {tab === 'join' && !isEditing ? (
        <form onSubmit={handleJoin} className="space-y-4">
          <div>
            <label htmlFor="invite-code-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Group invite code
            </label>
            <input
              id="invite-code-input"
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="e.g. A7K9P-3M2QX"
              maxLength={32}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 font-mono text-sm tracking-wider placeholder:font-sans placeholder:tracking-normal focus:border-slate-900 focus:outline-none"
            />
          </div>
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-900/[0.05] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {submitting ? 'Joining...' : 'Join group'}
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={handleSubmitCreateOrEdit} className="space-y-4">
          <div>
            <label htmlFor="group-name-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Group name
            </label>
            <input
              id="group-name-input"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Indiranagar Flat 3B"
              maxLength={MAX_GROUP_NAME_LENGTH}
              required
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="group-category-select" className="block text-sm font-medium text-slate-700 mb-1.5">
              Category
            </label>
            <select
              id="group-category-select"
              value={category}
              onChange={(e) => setCategory(e.target.value as GroupCategory)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm focus:border-slate-900 focus:outline-none"
            >
              {GROUP_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="group-description-input" className="block text-sm font-medium text-slate-700 mb-1.5">
              Description <span className="text-slate-400 font-normal">(optional)</span>
            </label>
            <input
              id="group-description-input"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Monthly rent, utilities, cook, and groceries"
              maxLength={MAX_GROUP_DESCRIPTION_LENGTH}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          {!isEditing && (
            <div className="pt-1">
              <label htmlFor="flatmate-name-input" className="block text-sm font-medium text-slate-700 mb-1.5">
                Add flatmates now <span className="text-slate-400 font-normal">(optional)</span>
              </label>
              <div className="flex gap-2">
                <input
                  id="flatmate-name-input"
                  type="text"
                  value={flatmateInput}
                  onChange={(e) => setFlatmateInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addFlatmate();
                    }
                  }}
                  placeholder="Type a name and press Add"
                  maxLength={MAX_DISPLAY_NAME_LENGTH}
                  className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-slate-900 text-sm focus:border-slate-900 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addFlatmate}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Add
                </button>
              </div>
              {flatmates.length > 0 && (
                <ul className="mt-3 divide-y divide-slate-900/[0.06] border-t border-b border-slate-900/[0.06]">
                  {flatmates.map((fm, idx) => (
                    <li key={fm} className="flex items-center justify-between py-2 text-sm">
                      <span className="text-slate-800">{fm}</span>
                      <button
                        type="button"
                        onClick={() => removeFlatmate(idx)}
                        aria-label={`Remove ${fm}`}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#B84438] hover:bg-[#FEF2F0] transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="mt-2 text-xs text-slate-500">
                You are added automatically. You can also share an invite code afterwards so others sign in and sync live.
              </p>
            </div>
          )}

          <div className="pt-3 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-slate-900/[0.05] transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors disabled:opacity-60"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save changes' : 'Create group'}
            </button>
          </div>
        </form>
      )}
    </ModalSheet>
  );
}
