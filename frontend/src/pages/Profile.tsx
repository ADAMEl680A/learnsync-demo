import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Check,
  Clock,
  KeyRound,
  Lock,
  Mail,
  Save,
  ShieldCheck,
  Target,
  UserCircle,
  X,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import api, { getErrorMessage } from '../lib/api';
import { useAuth } from '../hooks/useAuth';
import { Badge, Card, PageHeader, RoleBadge } from '../components/common';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { formatDate, formatMinutes, initials } from '../lib/format';

const TIMEZONES = [
  'UTC',
  'Africa/Casablanca',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Tokyo',
  'Asia/Shanghai',
  'Asia/Dubai',
  'Australia/Sydney',
];

export default function Profile() {
  const { user, updateUser } = useAuth();

  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [timezone, setTimezone] = useState('UTC');
  const [weeklyGoalMinutes, setWeeklyGoalMinutes] = useState('120');
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  useEffect(() => {
    if (!user) return;
    setName(user.name || '');
    setBio(user.bio || '');
    setAvatarUrl(user.avatarUrl || '');
    setTimezone(user.timezone || 'UTC');
    setWeeklyGoalMinutes(String(user.weeklyGoalMinutes ?? 120));
  }, [user]);

  const profileDirty = useMemo(() => {
    if (!user) return false;
    return (
      name.trim() !== (user.name || '') ||
      bio.trim() !== (user.bio || '') ||
      avatarUrl.trim() !== (user.avatarUrl || '') ||
      timezone !== (user.timezone || 'UTC') ||
      Number(weeklyGoalMinutes) !== (user.weeklyGoalMinutes ?? 120)
    );
  }, [user, name, bio, avatarUrl, timezone, weeklyGoalMinutes]);

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const minutes = Number(weeklyGoalMinutes);
    if (Number.isNaN(minutes) || minutes < 0 || minutes > 1440) {
      toast.error('Weekly goal must be between 0 and 1440 minutes.');
      return;
    }
    if (avatarUrl.trim()) {
      try {
        new URL(avatarUrl.trim());
      } catch {
        toast.error('Avatar URL must be a valid URL (e.g. https://...).');
        return;
      }
    }

    setSavingProfile(true);
    try {
      const payload: {
        name: string;
        bio: string;
        timezone: string;
        weeklyGoalMinutes: number;
        avatarUrl?: string;
      } = {
        name: name.trim(),
        bio: bio.trim(),
        timezone,
        weeklyGoalMinutes: minutes,
      };
      if (avatarUrl.trim()) payload.avatarUrl = avatarUrl.trim();
      await updateUser(payload);
    } catch {
      // Toast already shown by AuthProvider
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    if (!/^(?=.*[A-Za-z])(?=.*\d).{8,}$/.test(newPassword)) {
      toast.error('New password must be 8+ characters and include letters and digits.');
      return;
    }
    setSavingPassword(true);
    try {
      await api.put('/users/me/password', { currentPassword, newPassword });
      toast.success('Password changed successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error) {
      toast.error(getErrorMessage(error, 'Failed to change password'));
    } finally {
      setSavingPassword(false);
    }
  };

  if (!user) return null;

  const goalHours = Math.floor((user.weeklyGoalMinutes ?? 0) / 60);
  const goalMins = (user.weeklyGoalMinutes ?? 0) % 60;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader title="Profile & Settings" description="Manage your public profile, learning goal and account security." />

      {/* Profile banner */}
      <Card className="relative overflow-hidden p-0">
        <div className="h-24 border-b bg-secondary" />
        <div className="flex flex-col gap-4 px-5 pb-6 sm:flex-row sm:items-end sm:px-7">
          <div className="-mt-12 flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden border-4 border-card bg-primary text-3xl font-bold text-primary-foreground">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.name} className="h-full w-full object-cover" />
            ) : (
              initials(user.name)
            )}
          </div>
          <div className="min-w-0 flex-1 pt-1 sm:pb-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-bold text-foreground">{user.name}</h2>
              <RoleBadge role={user.role} />
            </div>
            <p className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Mail className="h-3.5 w-3.5" /> {user.email}
            </p>
            {user.bio && <p className="mt-2 max-w-2xl text-sm text-muted-foreground">{user.bio}</p>}
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-muted-foreground sm:pb-2">
            <span className="flex items-center gap-1.5">
              <CalendarDays className="h-3.5 w-3.5" /> Joined {formatDate(user.createdAt)}
            </span>
            <span className="flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" /> {user.timezone || 'UTC'}
            </span>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Edit profile */}
        <Card className="lg:col-span-2">
          <div className="mb-5 flex items-center gap-2">
            <UserCircle className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-lg font-semibold text-foreground">Personal information</h2>
              <p className="text-sm text-muted-foreground">This is how you appear to mentors and fellow learners.</p>
            </div>
          </div>

          <form onSubmit={handleSaveProfile} className="grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="profile-name">Full name</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                minLength={2}
                maxLength={100}
                placeholder="Your full name"
              />
            </div>
            <div>
              <Label htmlFor="profile-email">Email</Label>
              <Input id="profile-email" value={user.email} disabled className="opacity-70" />
              <p className="mt-1 text-[11px] text-muted-foreground">Email cannot be changed.</p>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="profile-bio">Bio</Label>
              <textarea
                id="profile-bio"
                className="textarea-input min-h-[90px]"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={500}
                placeholder="Tell the community a little about your learning journey..."
              />
              <p className="mt-1 text-right text-[11px] text-muted-foreground">{bio.length}/500</p>
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="profile-avatar">Avatar image URL (optional)</Label>
              <Input
                id="profile-avatar"
                type="url"
                value={avatarUrl}
                onChange={(e) => setAvatarUrl(e.target.value)}
                placeholder="https://example.com/avatar.jpg"
              />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Leave blank to use your initials. Existing avatars are kept unless replaced.
              </p>
            </div>
            <div>
              <Label htmlFor="profile-timezone">Timezone</Label>
              <select
                id="profile-timezone"
                className="select-input"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
              >
                {(TIMEZONES.includes(timezone) ? TIMEZONES : [timezone, ...TIMEZONES]).map((tz) => (
                  <option key={tz} value={tz}>
                    {tz || 'UTC'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <Label htmlFor="profile-goal">Weekly learning goal (minutes)</Label>
              <Input
                id="profile-goal"
                type="number"
                min={0}
                max={1440}
                step={15}
                value={weeklyGoalMinutes}
                onChange={(e) => setWeeklyGoalMinutes(e.target.value)}
                required
              />
              <p className="mt-1 text-[11px] text-muted-foreground">0–1440 minutes per week.</p>
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t pt-4 sm:col-span-2">
              <Button
                type="button"
                variant="outline"
                disabled={!profileDirty || savingProfile}
                onClick={() => {
                  setName(user.name || '');
                  setBio(user.bio || '');
                  setAvatarUrl(user.avatarUrl || '');
                  setTimezone(user.timezone || 'UTC');
                  setWeeklyGoalMinutes(String(user.weeklyGoalMinutes ?? 120));
                }}
              >
                <X className="mr-1.5 h-4 w-4" /> Reset
              </Button>
              <Button type="submit" disabled={!profileDirty || savingProfile}>
                <Save className="mr-1.5 h-4 w-4" />
                {savingProfile ? 'Saving...' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Card>

        {/* Sidebar */}
        <div className="space-y-6">
          {/* Summary */}
          <Card>
            <h2 className="mb-4 flex items-center gap-2 text-sm font-semibold text-foreground">
              <Target className="h-4 w-4 text-primary" /> Learning profile
            </h2>
            <div className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5">
                <span className="text-muted-foreground">Role</span>
                <RoleBadge role={user.role} />
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5">
                <span className="text-muted-foreground">Status</span>
                <Badge tone={user.isActive ? 'green' : 'red'}>{user.isActive ? 'Active' : 'Deactivated'}</Badge>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5">
                <span className="text-muted-foreground">Weekly goal</span>
                <span className="font-semibold text-foreground">
                  {formatMinutes(user.weeklyGoalMinutes ?? 0)}
                  <span className="ml-1 text-xs font-normal text-muted-foreground">
                    ({goalHours}h {goalMins}m)
                  </span>
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2.5">
                <span className="text-muted-foreground">Account since</span>
                <span className="font-medium text-foreground">{formatDate(user.createdAt)}</span>
              </div>
            </div>
          </Card>

          <Card>
            <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-emerald-500" /> Account safety
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Your password is hashed before being stored. Use a strong, unique password and never share your
              login details. If you deactivate your account, contact an administrator.
            </p>
          </Card>
        </div>
      </div>

      {/* Password */}
      <Card>
        <div className="mb-5 flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <div>
            <h2 className="text-lg font-semibold text-foreground">Change password</h2>
            <p className="text-sm text-muted-foreground">Choose a new password with at least 8 characters, letters and digits.</p>
          </div>
        </div>

        <form onSubmit={handleChangePassword} className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="current-password">Current password</Label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="current-password"
                type={showPasswords ? 'text' : 'password'}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder="Enter current password"
                className="pl-9"
                autoComplete="current-password"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="new-password">New password</Label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="new-password"
                type={showPasswords ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={8}
                placeholder="At least 8 characters"
                className="pl-9"
                autoComplete="new-password"
              />
            </div>
          </div>
          <div>
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <div className="relative">
              <Check className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="confirm-password"
                type={showPasswords ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                minLength={8}
                placeholder="Repeat new password"
                className="pl-9"
                autoComplete="new-password"
              />
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground sm:col-span-2">
            <input
              type="checkbox"
              checked={showPasswords}
              onChange={(e) => setShowPasswords(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            Show passwords
          </label>
          <div className="flex justify-end sm:col-span-1">
            <Button type="submit" disabled={savingPassword} className="w-full">
              {savingPassword ? 'Updating...' : 'Update password'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
