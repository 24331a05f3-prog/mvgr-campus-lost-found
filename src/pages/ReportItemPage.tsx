import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Building2,
  Camera,
  CheckCircle2,
  EyeOff,
  Info,
  Lock,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { portalService } from '../services/portalService';
import { CustodyType, PostType } from '../types/models';
import { isHighValueCategory } from '../config/portalDefaults';
import { compressImageFile } from '../utils/imageUtils';
import { toLocalDateTimeInputValue } from '../utils/dateUtils';

export function ReportItemPage({ type }: { type: PostType }) {
  const { user, config, refreshUserAndNotifications } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(config.categories[0]?.id || 'other');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState(config.locations[0] || '');
  const [incidentAt, setIncidentAt] = useState(() => toLocalDateTimeInputValue());

  // Photo state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBlob, setPhotoBlob] = useState<Blob | null>(null);
  const [photoLabels, setPhotoLabels] = useState<string[]>([]);
  const [photoInfo, setPhotoInfo] = useState<string | null>(null);

  // Contact preference
  const [sharePhone, setSharePhone] = useState(false);
  const [contactPhone, setContactPhone] = useState('');

  // Found-only fields
  const [hiddenDetail, setHiddenDetail] = useState('');
  const [custodyType, setCustodyType] = useState<CustodyType>('office');
  const [officeId, setOfficeId] = useState(config.offices[0]?.id || 'cse_office');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const highValue = isHighValueCategory(category, config.categories);

  // Force option (b) for high-value categories on Found reports
  useEffect(() => {
    if (type === 'found' && highValue) {
      setCustodyType('office');
      setSharePhone(false);
    }
  }, [type, highValue]);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setError(null);
    setPhotoInfo(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const processed = await compressImageFile(file);
      setPhotoPreview(processed.dataUrl);
      setPhotoBlob(processed.blob);
      setPhotoLabels([processed.dominantColorTag, category]);
      setPhotoInfo(
        `Compressed to ${Math.round(processed.sizeBytes / 1024)} KB (${processed.width}×${processed.height})`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid image file.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);

    if (sharePhone && !contactPhone.trim()) {
      setError('Please enter your phone number or uncheck "Share my phone number".');
      return;
    }

    setSubmitting(true);
    try {
      let photoUrl: string | undefined;
      if (photoPreview && photoBlob) {
        photoUrl = await portalService.uploadPhoto(user.uid, 'posts', photoBlob, photoPreview);
      }

      const result = await portalService.createPost(user, {
        type,
        title,
        category,
        description,
        location,
        incidentAt: new Date(incidentAt).toISOString(),
        photoUrl,
        photoLabels,
        sharePhone,
        contactPhone: sharePhone ? contactPhone : undefined,
        hiddenDetail: type === 'found' ? hiddenDetail : undefined,
        custodyType: type === 'found' ? custodyType : undefined,
        officeId: type === 'found' && custodyType === 'office' ? officeId : undefined,
      });

      await refreshUserAndNotifications();
      navigate(`/posts/${result.post.id}`, {
        state: { justCreated: true, matchedCount: result.matchedCount },
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit report.');
    } finally {
      setSubmitting(false);
    }
  };

  const isFound = type === 'found';

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <span
          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider ${
            isFound
              ? 'bg-crimson-100 text-crimson-700 dark:bg-crimson-950 dark:text-crimson-300'
              : 'bg-navy-100 text-navy-800 dark:bg-navy-900 dark:text-navy-200'
          }`}
        >
          {isFound ? 'Report Found Item' : 'Report Lost Item'}
        </span>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white mt-2">
          {isFound ? 'Log an item you found on campus' : 'Report an item you lost'}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {isFound
            ? 'Provide accurate details and one hidden detail only the real owner would know.'
            : 'We automatically match your report against found items and notify you immediately.'}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/50 dark:border-red-800 p-4 text-sm text-red-800 dark:text-red-200"
        >
          <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-crimson-600" />
          <span>{error}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-6 rounded-2xl bg-white dark:bg-slate-900 p-6 sm:p-8 border border-slate-200 dark:border-slate-800 shadow-sm"
      >
        {/* Title */}
        <div>
          <label htmlFor="item-title" className="block text-sm font-semibold mb-1.5">
            Item Title *
          </label>
          <input
            id="item-title"
            type="text"
            required
            minLength={3}
            maxLength={100}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isFound
                ? 'e.g., Blue Milton Water Bottle or Black Leather Wallet'
                : 'e.g., Casio Scientific Calculator or CSE ID Card'
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm"
          />
        </div>

        {/* Category & Location */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="item-category" className="block text-sm font-semibold mb-1.5">
              Category *
            </label>
            <select
              id="item-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
            >
              {config.categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label} {c.highValue ? '(High Value)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="item-location" className="block text-sm font-semibold mb-1.5">
              {isFound ? 'Where it was found *' : 'Where it was lost *'}
            </label>
            <select
              id="item-location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
            >
              {config.locations.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Date and Time */}
        <div>
          <label htmlFor="incident-at" className="block text-sm font-semibold mb-1.5">
            Approximate Date &amp; Time *
          </label>
          <input
            id="incident-at"
            type="datetime-local"
            required
            value={incidentAt}
            onChange={(e) => setIncidentAt(e.target.value)}
            className="w-full sm:w-auto rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm"
          />
        </div>

        {/* Description */}
        <div>
          <label htmlFor="item-description" className="block text-sm font-semibold mb-1.5">
            Public Description *
          </label>
          <textarea
            id="item-description"
            required
            rows={3}
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isFound
                ? 'Describe color, brand, and general appearance — DO NOT include your hidden detail here.'
                : 'Describe distinguishing marks, brand, color, or contents to help identify it.'
            }
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-sm"
          />
        </div>

        {/* Hidden Detail (Found only) */}
        {isFound && (
          <div className="rounded-xl border-2 border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-4 space-y-2">
            <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-semibold text-sm">
              <EyeOff className="h-4 w-4 text-amber-700 dark:text-amber-300" />
              <span>Hidden Verification Detail (Required &amp; Private) *</span>
            </div>
            <p className="text-xs text-amber-800 dark:text-amber-300">
              Never shown publicly. Only you and Department Office staff can see it to verify the
              real owner when someone claims this item.
            </p>
            <textarea
              id="hidden-detail"
              required
              rows={2}
              minLength={4}
              value={hiddenDetail}
              onChange={(e) => setHiddenDetail(e.target.value)}
              placeholder="e.g., Sticker on the inside cover, lock-screen wallpaper photo, scratch on back, or card inside wallet"
              className="w-full rounded-xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
          </div>
        )}

        {/* Custody Choice (Found only) */}
        {isFound && (
          <div className="space-y-3 rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50 dark:bg-slate-800/40">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-navy-600 dark:text-navy-300" />
                Where is the item right now? *
              </span>
              {highValue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-crimson-100 text-crimson-700 px-2.5 py-0.5 text-[11px] font-bold">
                  <Lock className="h-3 w-3" /> High-Value Rule
                </span>
              )}
            </div>

            {highValue && (
              <div className="flex items-start gap-2 rounded-lg bg-crimson-50 dark:bg-crimson-950/50 border border-crimson-200 dark:border-crimson-800 p-3 text-xs text-crimson-800 dark:text-crimson-200">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
                <span>
                  For high-value items (<strong>phone, wallet, ID card, laptop, keys</strong>),
                  handing the item to a Department Office is compulsory for campus safety and proper
                  ID-checked release.
                </span>
              </div>
            )}

            <div className="space-y-2.5">
              <label
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition ${
                  custodyType === 'office'
                    ? 'border-navy-600 bg-white dark:bg-slate-900 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="custodyType"
                  checked={custodyType === 'office'}
                  onChange={() => setCustodyType('office')}
                  className="mt-1"
                />
                <div>
                  <span className="block text-sm font-semibold">
                    I handed it to a Department Office
                  </span>
                  <span className="block text-xs text-slate-500">
                    The office staff will confirm physical receipt and verify the owner&apos;s ID
                    before release.
                  </span>
                </div>
              </label>

              {custodyType === 'office' && (
                <div className="pl-7">
                  <label htmlFor="office-select" className="block text-xs font-semibold mb-1">
                    Select Department Office *
                  </label>
                  <select
                    id="office-select"
                    value={officeId}
                    onChange={(e) => setOfficeId(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                  >
                    {config.offices.map((off) => (
                      <option key={off.id} value={off.id}>
                        {off.name} — {off.building}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <label
                className={`flex items-start gap-3 rounded-xl border p-3 transition ${
                  highValue
                    ? 'opacity-50 cursor-not-allowed border-slate-200 dark:border-slate-800'
                    : custodyType === 'finder_keeps'
                      ? 'border-navy-600 bg-white dark:bg-slate-900 shadow-sm cursor-pointer'
                      : 'border-slate-200 dark:border-slate-700 cursor-pointer'
                }`}
              >
                <input
                  type="radio"
                  name="custodyType"
                  disabled={highValue}
                  checked={custodyType === 'finder_keeps'}
                  onChange={() => setCustodyType('finder_keeps')}
                  className="mt-1"
                />
                <div>
                  <span className="block text-sm font-semibold">
                    I will keep it and share my contact
                  </span>
                  <span className="block text-xs text-slate-500">
                    {highValue
                      ? 'Disabled for high-value categories.'
                      : 'Contact happens privately through the portal unless you opt to share your phone.'}
                  </span>
                </div>
              </label>
            </div>
          </div>
        )}

        {/* Photo Upload (Optional, validated & compressed) */}
        <div>
          <label htmlFor="item-photo" className="block text-sm font-semibold mb-1.5">
            Optional Photo (JPEG / PNG / WebP, auto-compressed)
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <label
              htmlFor="item-photo"
              className="touch-target inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition"
            >
              <Camera className="h-4 w-4 text-navy-600 dark:text-navy-300" />
              <span>{photoPreview ? 'Replace Photo' : 'Upload Photo'}</span>
              <input
                id="item-photo"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={handlePhotoChange}
                className="sr-only"
              />
            </label>
            {photoInfo && (
              <span className="text-xs text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> {photoInfo}
              </span>
            )}
          </div>
          {photoPreview && (
            <div className="mt-3 flex items-center gap-3">
              <img
                src={photoPreview}
                alt="Uploaded item preview"
                className="h-24 w-24 rounded-xl object-cover border border-slate-200 dark:border-slate-700"
              />
              <button
                type="button"
                onClick={() => {
                  setPhotoPreview(null);
                  setPhotoBlob(null);
                  setPhotoLabels([]);
                  setPhotoInfo(null);
                }}
                className="text-xs font-medium text-crimson-600 hover:underline"
              >
                Remove photo
              </button>
            </div>
          )}
        </div>

        {/* Contact Preference */}
        {(!isFound || custodyType === 'finder_keeps') && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 bg-slate-50 dark:bg-slate-800/40">
            <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Info className="h-4 w-4 text-navy-600 dark:text-navy-300 shrink-0 mt-0.5" />
              <span>
                By default, contact happens via <strong>in-portal messages and email alerts</strong>
                . Your college email is never shown publicly.
              </span>
            </div>

            <label className="flex items-center gap-2.5 text-sm font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={sharePhone}
                onChange={(e) => setSharePhone(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span className="inline-flex items-center gap-1.5">
                <Phone className="h-4 w-4 text-slate-500" />
                Share my phone number on this post
              </span>
            </label>

            {sharePhone && (
              <div>
                <label htmlFor="contact-phone" className="block text-xs font-semibold mb-1">
                  Phone Number *
                </label>
                <input
                  id="contact-phone"
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full sm:w-72 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
                />
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="touch-target flex-1 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-semibold py-3 px-6 text-sm shadow-sm transition disabled:opacity-60"
          >
            {submitting
              ? 'Submitting & Scanning Matches...'
              : isFound
                ? 'Submit Found Report'
                : 'Submit Lost Report'}
          </button>
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="touch-target rounded-xl border border-slate-300 dark:border-slate-700 px-5 py-3 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition"
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
