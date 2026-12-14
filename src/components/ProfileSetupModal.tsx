import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Globe, Linkedin, Github, Save, X } from 'lucide-react';
import React, { useState } from 'react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { AcademicRole, LIMITS, MemberProfile, sanitizeHttpsUrl } from '../types';

interface ProfileSetupModalProps {
  uid: string;
  email: string;
  defaultName: string;
  defaultPhoto: string;
  existingProfile: MemberProfile | null;
  onClose: () => void;
  onSaved: () => void;
}

export function ProfileSetupModal({
  uid,
  email,
  defaultName,
  defaultPhoto,
  existingProfile,
  onClose,
  onSaved,
}: ProfileSetupModalProps) {
  const [displayName, setDisplayName] = useState(existingProfile?.displayName || defaultName || '');
  const [academicRole, setAcademicRole] = useState<AcademicRole>(
    existingProfile?.academicRole || 'junior',
  );
  const [branch, setBranch] = useState(existingProfile?.branch || 'Computer Science');
  const [yearLabel, setYearLabel] = useState(existingProfile?.yearLabel || '2nd Year');
  const [bio, setBio] = useState(existingProfile?.bio || '');
  const [skillsTeachRaw, setSkillsTeachRaw] = useState(
    (existingProfile?.skillsTeach || []).join(', '),
  );
  const [skillsLearnRaw, setSkillsLearnRaw] = useState(
    (existingProfile?.skillsLearn || []).join(', '),
  );
  const [linkedinUrl, setLinkedinUrl] = useState(existingProfile?.linkedinUrl || '');
  const [githubUrl, setGithubUrl] = useState(existingProfile?.githubUrl || '');
  const [portfolioUrl, setPortfolioUrl] = useState(existingProfile?.portfolioUrl || '');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const parseSkills = (raw: string): string[] =>
    raw
      .split(',')
      .map((s) => s.trim().slice(0, LIMITS.SKILL_MAX))
      .filter((s) => s.length > 0)
      .slice(0, LIMITS.SKILLS_ARRAY_MAX);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanName = displayName.trim().slice(0, LIMITS.DISPLAY_NAME_MAX);
    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }

    const skillsTeach = parseSkills(skillsTeachRaw);
    const skillsLearn = parseSkills(skillsLearnRaw);

    setSaving(true);
    try {
      // Update existing user account without overwriting immutable createdAt
      const userRef = doc(db, 'users', uid);
      const userSnap = await getDoc(userRef).catch((err) =>
        handleFirestoreError(err, OperationType.GET, `users/${uid}`),
      );
      if (userSnap.exists()) {
        await updateDoc(userRef, {
          displayName: cleanName,
          academicRole,
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`));
      } else {
        await setDoc(userRef, {
          uid,
          email,
          displayName: cleanName,
          academicRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `users/${uid}`));
      }

      // Create or update public member profile
      const profileRef = doc(db, 'profiles', uid);
      const sharedFields = {
        displayName: cleanName,
        academicRole,
        branch: branch.trim().slice(0, LIMITS.BRANCH_MAX),
        yearLabel: yearLabel.trim().slice(0, LIMITS.YEAR_MAX),
        bio: bio.trim().slice(0, LIMITS.BIO_MAX),
        skillsTeach,
        skillsLearn,
        linkedinUrl: sanitizeHttpsUrl(linkedinUrl),
        githubUrl: sanitizeHttpsUrl(githubUrl),
        portfolioUrl: sanitizeHttpsUrl(portfolioUrl),
        photoURL: defaultPhoto.slice(0, 500),
        updatedAt: serverTimestamp(),
      };

      if (existingProfile) {
        await updateDoc(profileRef, sharedFields).catch((err) =>
          handleFirestoreError(err, OperationType.UPDATE, `profiles/${uid}`),
        );
      } else {
        await setDoc(profileRef, {
          uid,
          ...sharedFields,
          isPublic: true,
          isVerifiedMentor: false,
        }).catch((err) => handleFirestoreError(err, OperationType.CREATE, `profiles/${uid}`));
      }

      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full p-6 sm:p-8 shadow-xl my-8">
        <div className="flex items-start justify-between gap-4 mb-6">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              {existingProfile ? 'Edit Member Profile' : 'Complete Your PeerVerse Profile'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Share what you can teach, what you want to learn, and your LinkedIn or GitHub profile.
            </p>
          </div>
          {existingProfile && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close profile dialog"
              className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {errorMsg && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={LIMITS.DISPLAY_NAME_MAX}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Academic Role</label>
              <select
                value={academicRole}
                onChange={(e) => setAcademicRole(e.target.value as AcademicRole)}
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-indigo-600"
              >
                <option value="junior">Junior Student</option>
                <option value="senior">Senior Peer Mentor</option>
                <option value="lecturer">Lecturer / Faculty</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Department / Branch
              </label>
              <input
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                maxLength={LIMITS.BRANCH_MAX}
                placeholder="Computer Science & Engineering"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Year / Designation
              </label>
              <input
                type="text"
                value={yearLabel}
                onChange={(e) => setYearLabel(e.target.value)}
                maxLength={LIMITS.YEAR_MAX}
                placeholder="2nd Year / Faculty"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Skills You Can Teach (comma-separated)
              </label>
              <input
                type="text"
                value={skillsTeachRaw}
                onChange={(e) => setSkillsTeachRaw(e.target.value)}
                placeholder="Java, Data Structures, React"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Skills You Want to Learn
              </label>
              <input
                type="text"
                value={skillsLearnRaw}
                onChange={(e) => setSkillsLearnRaw(e.target.value)}
                placeholder="Python, System Design, SQL"
                className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Short Bio</label>
            <textarea
              rows={2}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              maxLength={LIMITS.BIO_MAX}
              placeholder="Tell peers about your projects, study interests, or mentorship focus."
              className="w-full px-3.5 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <p className="text-xs font-semibold text-slate-800">
              Real-World Profile Links (shown on your peer card)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
                  <Linkedin className="w-3.5 h-3.5 text-sky-700" /> LinkedIn URL
                </label>
                <input
                  type="text"
                  value={linkedinUrl}
                  onChange={(e) => setLinkedinUrl(e.target.value)}
                  placeholder="https://linkedin.com/in/..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
                  <Github className="w-3.5 h-3.5 text-slate-800" /> GitHub URL
                </label>
                <input
                  type="text"
                  value={githubUrl}
                  onChange={(e) => setGithubUrl(e.target.value)}
                  placeholder="https://github.com/..."
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs text-slate-600 mb-1">
                  <Globe className="w-3.5 h-3.5 text-indigo-600" /> Portfolio / Website
                </label>
                <input
                  type="text"
                  value={portfolioUrl}
                  onChange={(e) => setPortfolioUrl(e.target.value)}
                  placeholder="https://yoursite.dev"
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 pt-4">
            {existingProfile && (
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Member Profile'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
