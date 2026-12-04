'use client';

import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { Camera, Upload, X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { readFileAsDataUrl } from '../lib/api';

interface PhotoUploadFieldProps {
  value: string;
  existingUrl?: string;
  onChange: (dataUrl: string, meta?: { name: string; sizeKb: number }) => void;
  required?: boolean;
  label?: string;
  error?: string;
}

const ACCEPTED_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export function PhotoUploadField({
  value,
  existingUrl,
  onChange,
  required = true,
  label = 'Employee Profile Photo',
  error,
}: PhotoUploadFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [localError, setLocalError] = useState<string>('');
  const [fileMeta, setFileMeta] = useState<{ name: string; sizeKb: number } | null>(null);

  const previewSrc = value || existingUrl || '';

  async function processFile(file: File | undefined) {
    if (!file) return;
    setLocalError('');

    if (!ACCEPTED_TYPES.has(file.type.toLowerCase())) {
      setLocalError('Only JPG, PNG, or WEBP images are accepted.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('Profile photo must be 5 MB or smaller.');
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      const meta = { name: file.name, sizeKb: Math.max(1, Math.round(file.size / 1024)) };
      setFileMeta(meta);
      onChange(dataUrl, meta);
    } catch {
      setLocalError('Could not read the selected image file.');
    }
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    processFile(e.target.files?.[0]);
    e.target.value = '';
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    processFile(e.dataTransfer.files?.[0]);
  }

  const displayError = localError || error;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label className="block text-sm font-medium text-slate-900">
          {label}
          {required && <span className="text-red-600 ml-1">*</span>}
        </label>
        <span className="text-xs text-slate-500">
          {required ? 'Required · JPG, PNG, WEBP up to 5 MB' : 'JPG, PNG, WEBP up to 5 MB'}
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`flex flex-col sm:flex-row items-center gap-4 p-4 rounded-xl border transition-colors ${
          displayError
            ? 'border-red-300 bg-red-50/40'
            : dragging
              ? 'border-[#0B3B8C] bg-blue-50/60'
              : 'border-slate-200 bg-slate-50/60'
        }`}
      >
        <div className="relative w-20 h-20 rounded-xl border border-slate-200 bg-white overflow-hidden flex items-center justify-center shrink-0">
          {previewSrc ? (
            <img
              src={previewSrc}
              alt="Profile preview"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : (
            <Camera className="w-7 h-7 text-slate-400" />
          )}
        </div>

        <div className="flex-1 min-w-0 text-center sm:text-left">
          {previewSrc ? (
            <div className="space-y-1">
              <div className="flex items-center justify-center sm:justify-start gap-1.5 text-sm font-medium text-emerald-700">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {fileMeta ? `${fileMeta.name} (${fileMeta.sizeKb} KB)` : 'Profile photo attached'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Photo verified and ready for employee profile badge and directory.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              <p className="text-sm font-medium text-slate-800">
                Drag and drop headshot here, or select a file
              </p>
              <p className="text-xs text-slate-500">
                A clear portrait photo is mandatory for employee ID & attendance verification.
              </p>
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFileInput}
              className="hidden"
              aria-label={label}
            />
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0B3B8C] rounded-lg hover:bg-[#082B68] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              {previewSrc ? 'Change Photo' : 'Upload Photo'}
            </button>
            {value && (
              <button
                type="button"
                onClick={() => {
                  setFileMeta(null);
                  setLocalError('');
                  onChange('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>
      </div>

      {displayError && (
        <div className="flex items-center gap-1.5 text-xs text-red-600 font-medium">
          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
}
