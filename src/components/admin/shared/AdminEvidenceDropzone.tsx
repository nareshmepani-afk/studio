'use client';

import React, { useCallback, useRef, useState } from 'react';
import {
  Camera,
  ExternalLink,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  classifyAttachmentContentType,
  formatBytesShort,
  type AdminEvidenceAttachment,
  type AdminVerificationScope,
} from '@/types/adminVerification';

export interface AdminEvidenceDropzoneProps {
  scope: AdminVerificationScope;
  recordId: string;
  itemKey: string;
  attachments?: AdminEvidenceAttachment[];
  onChange: (nextAttachments: AdminEvidenceAttachment[]) => void;
  compact?: boolean;
  label?: string;
  testIdPrefix?: string;
}

export async function uploadAdminEvidenceFile(params: {
  scope: AdminVerificationScope;
  recordId: string;
  itemKey: string;
  file: File;
}): Promise<AdminEvidenceAttachment> {
  const { scope, recordId, itemKey, file } = params;
  const check = classifyAttachmentContentType(file.type, file.name);
  if (!check.ok) {
    throw new Error(check.error);
  }
  if (file.size <= 0 || file.size > check.maxBytes) {
    throw new Error(
      `Attachment "${file.name}" (${formatBytesShort(file.size)}) exceeds the ${formatBytesShort(
        check.maxBytes
      )} limit for ${check.kind} files.`
    );
  }

  const fd = new FormData();
  fd.append('scope', scope);
  fd.append('recordId', recordId);
  fd.append('itemKey', itemKey);
  fd.append('file', file, file.name || `evidence_${Date.now()}.${check.ext}`);

  const res = await fetch('/api/admin/qa/evidence', {
    method: 'POST',
    credentials: 'same-origin',
    body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.success || !data.attachment) {
    throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
  }
  return data.attachment as AdminEvidenceAttachment;
}

export function extractClipboardFiles(e: React.ClipboardEvent | ClipboardEvent): File[] {
  const items = e.clipboardData?.items;
  const files: File[] = [];
  if (items) {
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'file') {
        const f = item.getAsFile();
        if (f) {
          const ext = f.type.split('/')[1] || 'png';
          const named =
            f.name && f.name !== 'image.png'
              ? f
              : new File([f], `pasted_${Date.now()}_${i}.${ext}`, { type: f.type || 'image/png' });
          files.push(named);
        }
      }
    }
  }
  return files;
}

export function AdminEvidenceDropzone({
  scope,
  recordId,
  itemKey,
  attachments = [],
  onChange,
  compact = false,
  label = 'Screenshots, Short Screen Clips & Logs',
  testIdPrefix,
}: AdminEvidenceDropzoneProps) {
  const [uploadingCount, setUploadingCount] = useState(0);
  const [isDragOver, setIsDragOver] = useState(false);
  const [lightboxItem, setLightboxItem] = useState<AdminEvidenceAttachment | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prefix = testIdPrefix || `evidence-${scope}-${recordId}-${itemKey}`;

  const handleFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return;
      setUploadingCount((c) => c + files.length);
      const uploaded: AdminEvidenceAttachment[] = [];

      for (const file of files) {
        try {
          const att = await uploadAdminEvidenceFile({
            scope,
            recordId,
            itemKey,
            file,
          });
          uploaded.push(att);
        } catch (err: any) {
          toast.error('Attachment Upload Failed', {
            description: err?.message || 'Could not upload file',
          });
        } finally {
          setUploadingCount((c) => Math.max(0, c - 1));
        }
      }

      if (uploaded.length > 0) {
        const next = [...attachments, ...uploaded];
        onChange(next);
        toast.success(
          uploaded.length === 1
            ? `Attached ${uploaded[0].name}`
            : `Attached ${uploaded.length} evidence files`,
          { description: 'Saved to Staging Cloud Storage' }
        );
      }
    },
    [attachments, itemKey, onChange, recordId, scope]
  );

  const handleRemove = async (target: AdminEvidenceAttachment) => {
    const next = attachments.filter((a) => a.path !== target.path);
    onChange(next);
    try {
      await fetch(`/api/admin/qa/evidence?path=${encodeURIComponent(target.path)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
    } catch {
      // Best-effort Storage cleanup; metadata already removed cleanly
    }
  };

  return (
    <div className="space-y-2" data-testid={`${prefix}-root`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
          {label} {attachments.length > 0 && `(${attachments.length})`}
        </span>
        <span className="text-[10px] font-mono text-slate-500">
          Ctrl+V paste · Drag &amp; Drop · PNG/JPG &le;10MB · MP4/WEBM &le;25MB · LOG/TXT &le;2MB
        </span>
      </div>

      <div
        tabIndex={0}
        data-testid={`${prefix}-dropzone`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragOver(false);
          const dropped = Array.from(e.dataTransfer?.files || []);
          if (dropped.length > 0) void handleFiles(dropped);
        }}
        onPaste={(e) => {
          const pasted = extractClipboardFiles(e);
          if (pasted.length > 0) {
            e.preventDefault();
            e.stopPropagation();
            void handleFiles(pasted);
          }
        }}
        className={`rounded-xl border border-dashed transition px-3 ${
          compact ? 'py-2' : 'py-2.5'
        } flex flex-wrap items-center justify-between gap-2 outline-none focus:border-amber-400/70 ${
          isDragOver
            ? 'border-amber-400 bg-amber-500/10'
            : 'border-slate-700/90 bg-[#07090E]/90 hover:border-slate-600'
        }`}
      >
        <div className="flex items-center gap-2 text-xs text-slate-300 min-w-0">
          {uploadingCount > 0 ? (
            <Loader2 className="h-4 w-4 text-amber-400 animate-spin shrink-0" />
          ) : (
            <ImagePlus className="h-4 w-4 text-sky-400 shrink-0" />
          )}
          <span className="truncate text-[11px]">
            {uploadingCount > 0
              ? `Uploading ${uploadingCount} file${uploadingCount > 1 ? 's' : ''} to Cloud Storage…`
              : 'Click here & press Ctrl+V to paste a screenshot, or drop files'}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime,.txt,.log,.json,text/plain,application/json"
            data-testid={`${prefix}-file-input`}
            onChange={(e) => {
              const selected = Array.from(e.target.files || []);
              if (selected.length > 0) void handleFiles(selected);
              e.target.value = '';
            }}
            className="hidden"
          />
          <button
            type="button"
            data-testid={`${prefix}-attach-btn`}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-200 text-[11px] font-mono font-semibold transition cursor-pointer"
          >
            <Camera className="h-3 w-3 text-sky-400" />
            <span>Attach / Camera</span>
          </button>
        </div>
      </div>

      {attachments.length > 0 && (
        <div
          data-testid={`${prefix}-gallery`}
          className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 pt-1"
        >
          {attachments.map((att) => (
            <div
              key={att.path}
              data-testid={`${prefix}-item-${att.name}`}
              className="group relative rounded-xl border border-slate-800 bg-slate-950/90 p-2 flex flex-col gap-1.5"
            >
              {att.kind === 'image' ? (
                <button
                  type="button"
                  onClick={() => setLightboxItem(att)}
                  className="relative block w-full h-24 rounded-lg overflow-hidden bg-black border border-slate-800/80 cursor-zoom-in"
                  title="Click to inspect full-size screenshot"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={att.url}
                    alt={att.name}
                    className="w-full h-full object-cover object-top"
                  />
                </button>
              ) : att.kind === 'video' ? (
                <video
                  src={att.url}
                  controls
                  preload="metadata"
                  className="w-full h-24 rounded-lg bg-black border border-slate-800/80 object-contain"
                />
              ) : (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2 h-14 px-2.5 rounded-lg bg-slate-900/90 border border-slate-800 hover:border-sky-500/40 text-xs font-mono text-sky-300"
                >
                  <FileText className="h-4 w-4 shrink-0 text-amber-300" />
                  <span className="truncate flex-1">{att.name}</span>
                  <ExternalLink className="h-3 w-3 shrink-0" />
                </a>
              )}

              <div className="flex items-center justify-between gap-1.5 text-[10px] font-mono text-slate-400 px-0.5">
                <span className="inline-flex items-center gap-1 truncate" title={att.name}>
                  {att.kind === 'video' && <Film className="h-3 w-3 text-indigo-400 shrink-0" />}
                  <span className="truncate">{att.name}</span>
                  {att.sizeBytes > 0 && (
                    <span className="text-slate-500 shrink-0">
                      ({formatBytesShort(att.sizeBytes)})
                    </span>
                  )}
                </span>
                <button
                  type="button"
                  onClick={() => void handleRemove(att)}
                  data-testid={`${prefix}-remove-${att.name}`}
                  title="Remove attachment"
                  className="p-1 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition cursor-pointer shrink-0"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid={`${prefix}-lightbox`}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-[200010] bg-black/90 flex items-center justify-center p-4 sm:p-8"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative max-w-5xl w-full max-h-[90vh] flex flex-col gap-2 rounded-2xl border border-slate-700 bg-slate-950 p-3 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 px-2 py-1 border-b border-slate-800 text-xs font-mono text-slate-300">
              <span className="truncate font-semibold text-white">{lightboxItem.name}</span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={lightboxItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-700 text-sky-300 hover:text-white"
                >
                  <span>Open Original</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxItem(null)}
                  className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="overflow-auto flex-1 flex items-center justify-center bg-black rounded-xl p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={lightboxItem.url}
                alt={lightboxItem.name}
                className="max-h-[78vh] w-auto object-contain rounded"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
