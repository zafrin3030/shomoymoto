import React, { useState } from 'react';
import { Pencil, ShieldCheck, ShieldOff, Trash2 } from 'lucide-react';
import { Button, ConfirmModal, Field, Input, Modal, Select, Textarea } from '../../components/ui/Primitives';
import type { JobSourceRecord } from '../../types/models';
import { CURATED_BD_JOB_SOURCES } from '../../data/bdJobSources';
import {
  deleteAdminJobSource,
  listJobSources,
  setAdminJobSourceVerification,
  upsertAdminJobSource,
} from '../../lib/firestoreApi';

export interface AdminSourceEditForm {
  nameEn: string;
  nameBn: string;
  officialUrl: string;
  circularUrl: string;
  verificationStatus: JobSourceRecord['verificationStatus'];
  notes: string;
}

export function SourceActionButtons({
  src,
  isBn,
  busy,
  onEdit,
  onToggleVerification,
  onDelete,
}: {
  src: JobSourceRecord;
  isBn: boolean;
  busy: boolean;
  onEdit: (src: JobSourceRecord) => void;
  onToggleVerification: (src: JobSourceRecord) => void;
  onDelete: (src: JobSourceRecord) => void;
}) {
  const verified = src.verificationStatus === 'verified';
  const btn =
    'inline-flex h-9 items-center gap-1 rounded-full border border-[#DCE6EF] px-3 text-[12px] font-semibold transition-colors disabled:opacity-50 dark:border-[#1B3350]';
  return (
    <>
      <button type="button" disabled={busy} onClick={() => onEdit(src)} className={`${btn} text-[#1565C0] hover:bg-[#E3F2FD] dark:text-[#7DD3FC] dark:hover:bg-[#29B6F6]/15`}>
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{isBn ? 'এডিট' : 'Edit'}</span>
      </button>
      <button type="button" disabled={busy} onClick={() => onToggleVerification(src)} className={`${btn} text-[#0F7A46] hover:bg-[#0F7A46]/8 dark:text-[#32D583]`}>
        {verified ? <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" /> : <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
        <span>{verified ? (isBn ? 'বাতিল' : 'Unverify') : isBn ? 'যাচাই করুন' : 'Verify'}</span>
      </button>
      <button type="button" disabled={busy} onClick={() => onDelete(src)} aria-label={isBn ? 'মুছে ফেলুন' : 'Delete'} className={`${btn} px-2.5 text-[#C62828] hover:bg-[#E53935]/8 dark:text-[#EF9A9A]`}>
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </>
  );
}

export function SourceModals({
  isBn,
  deleteTarget,
  deleteBusy,
  onCloseDelete,
  onConfirmDelete,
  editSource,
  editForm,
  setEditForm,
  editSaving,
  onCloseEdit,
  onSaveEdit,
}: {
  isBn: boolean;
  deleteTarget: JobSourceRecord | null;
  deleteBusy: boolean;
  onCloseDelete: () => void;
  onConfirmDelete: () => void;
  editSource: JobSourceRecord | null;
  editForm: AdminSourceEditForm;
  setEditForm: React.Dispatch<React.SetStateAction<AdminSourceEditForm>>;
  editSaving: boolean;
  onCloseEdit: () => void;
  onSaveEdit: (e: React.FormEvent) => void;
}) {
  return (
    <>
      <ConfirmModal
        open={Boolean(deleteTarget)}
        onClose={onCloseDelete}
        onConfirm={onConfirmDelete}
        title={isBn ? 'উৎসটি মুছে ফেলবেন?' : 'Delete this source?'}
        description={deleteTarget ? `${isBn ? deleteTarget.nameBn || deleteTarget.nameEn : deleteTarget.nameEn} — ${isBn ? 'এটি তালিকা থেকে সরিয়ে ফেলা হবে।' : 'It will be removed from the list.'}` : ''}
        confirmLabel={isBn ? 'মুছে ফেলুন' : 'Delete'}
        cancelLabel={isBn ? 'বাতিল' : 'Cancel'}
        loading={deleteBusy}
      />
      <Modal open={Boolean(editSource)} onClose={onCloseEdit} title={isBn ? 'চাকরির উৎস এডিট করুন' : 'Edit job source'} maxWidth="max-w-lg">
        <form onSubmit={onSaveEdit} className="space-y-4">
          <Field label={isBn ? 'ইংরেজি নাম *' : 'English name *'} htmlFor="adm-src-en">
            <Input id="adm-src-en" value={editForm.nameEn} onChange={(e) => setEditForm((f) => ({ ...f, nameEn: e.target.value }))} maxLength={200} required />
          </Field>
          <Field label={isBn ? 'বাংলা নাম *' : 'Bengali name *'} htmlFor="adm-src-bn">
            <Input id="adm-src-bn" value={editForm.nameBn} onChange={(e) => setEditForm((f) => ({ ...f, nameBn: e.target.value }))} maxLength={200} required />
          </Field>
          <Field label={isBn ? 'অফিশিয়াল লিংক *' : 'Official link *'} htmlFor="adm-src-url">
            <Input id="adm-src-url" value={editForm.officialUrl} onChange={(e) => setEditForm((f) => ({ ...f, officialUrl: e.target.value }))} maxLength={500} required />
          </Field>
          <Field label={isBn ? 'নোটিশ/চাকরির লিংক' : 'Notices / jobs link'} htmlFor="adm-src-circular">
            <Input id="adm-src-circular" value={editForm.circularUrl} onChange={(e) => setEditForm((f) => ({ ...f, circularUrl: e.target.value }))} maxLength={500} />
          </Field>
          <Field label={isBn ? 'অবস্থা' : 'Status'} htmlFor="adm-src-status">
            <Select
              id="adm-src-status"
              value={editForm.verificationStatus}
              onChange={(e) => setEditForm((f) => ({ ...f, verificationStatus: e.target.value as JobSourceRecord['verificationStatus'] }))}
            >
              <option value="to_verify">{isBn ? 'যাচাই বাকি' : 'Pending'}</option>
              <option value="verified">{isBn ? 'যাচাইকৃত' : 'Verified'}</option>
            </Select>
          </Field>
          <Field label={isBn ? 'নোট' : 'Notes'} htmlFor="adm-src-notes">
            <Textarea id="adm-src-notes" value={editForm.notes} onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))} maxLength={500} rows={2} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-1">
            <Button variant="secondary" onClick={onCloseEdit}>
              {isBn ? 'বাতিল' : 'Cancel'}
            </Button>
            <Button type="submit" variant="lime" disabled={editSaving}>
              {editSaving ? (isBn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : isBn ? 'সংরক্ষণ করুন' : 'Save'}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

export function useAdminSourceActions({
  isBn,
  pushToast,
  setSources,
}: {
  isBn: boolean;
  pushToast: (msg: string, kind: 'success' | 'error' | 'info') => void;
  setSources: React.Dispatch<React.SetStateAction<JobSourceRecord[]>>;
}) {
  const [sourceBusyId, setSourceBusyId] = useState('');
  const [deleteSourceTarget, setDeleteSourceTarget] = useState<JobSourceRecord | null>(null);
  const [editSource, setEditSource] = useState<JobSourceRecord | null>(null);
  const [editForm, setEditForm] = useState<AdminSourceEditForm>({ nameEn: '', nameBn: '', officialUrl: '', circularUrl: '', verificationStatus: 'to_verify', notes: '' });
  const [editSaving, setEditSaving] = useState(false);

  const reloadSources = async () => {
    setSources(await listJobSources({ includeDisabled: true }).catch(() => [] as JobSourceRecord[]));
  };

  const handleToggleSourceVerification = async (src: JobSourceRecord) => {
    const next = src.verificationStatus === 'verified' ? 'to_verify' : 'verified';
    setSourceBusyId(src.id);
    try {
      await setAdminJobSourceVerification(src, next);
      pushToast(next === 'verified' ? (isBn ? 'উৎসটি যাচাইকৃত করা হয়েছে।' : 'Source marked as verified.') : isBn ? 'উৎসটি যাচাই বাকি করা হয়েছে।' : 'Source moved back to pending.', 'success');
      await reloadSources();
    } catch {
      pushToast(isBn ? 'আপডেট করা যায়নি। আবার চেষ্টা করুন।' : 'Could not update. Please try again.', 'error');
    } finally {
      setSourceBusyId('');
    }
  };

  const handleDeleteSource = async () => {
    if (!deleteSourceTarget) return;
    setSourceBusyId(deleteSourceTarget.id);
    try {
      await deleteAdminJobSource(deleteSourceTarget, CURATED_BD_JOB_SOURCES.some((c) => c.id === deleteSourceTarget.id));
      pushToast(isBn ? 'উৎসটি মুছে ফেলা হয়েছে।' : 'Source deleted.', 'success');
      setDeleteSourceTarget(null);
      await reloadSources();
    } catch {
      pushToast(isBn ? 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।' : 'Could not delete. Please try again.', 'error');
    } finally {
      setSourceBusyId('');
    }
  };

  const openEditSource = (src: JobSourceRecord) => {
    setEditSource(src);
    setEditForm({ nameEn: src.nameEn, nameBn: src.nameBn, officialUrl: src.officialUrl, circularUrl: src.circularUrl || '', verificationStatus: src.verificationStatus, notes: src.notes || '' });
  };

  const handleSaveEditSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSource || editSaving) return;
    if (!editForm.nameEn.trim() || !editForm.nameBn.trim() || !editForm.officialUrl.trim().startsWith('https://')) {
      pushToast(isBn ? 'নাম ও https:// লিংক ঠিকমতো দিন।' : 'Please give both names and an https:// link.', 'error');
      return;
    }
    setEditSaving(true);
    try {
      await upsertAdminJobSource({
        id: editSource.id,
        nameEn: editForm.nameEn.trim(),
        nameBn: editForm.nameBn.trim(),
        category: editSource.category,
        orgType: editSource.orgType,
        officialUrl: editForm.officialUrl.trim(),
        circularUrl: editForm.circularUrl.trim() || undefined,
        division: editSource.division,
        district: editSource.district,
        educationLevel: editSource.educationLevel,
        verificationStatus: editForm.verificationStatus,
        enabled: true,
        notes: editForm.notes.trim() || undefined,
        lastCheckedAt: new Date().toISOString().slice(0, 10),
      });
      pushToast(isBn ? 'উৎসটি সংরক্ষিত হয়েছে।' : 'Source saved.', 'success');
      setEditSource(null);
      await reloadSources();
    } catch {
      pushToast(isBn ? 'সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' : 'Could not save. Please try again.', 'error');
    } finally {
      setEditSaving(false);
    }
  };

  return {
    sourceBusyId, deleteSourceTarget, setDeleteSourceTarget,
    editSource, setEditSource, editForm, setEditForm, editSaving,
    handleToggleSourceVerification, handleDeleteSource, openEditSource, handleSaveEditSource,
  };
}
