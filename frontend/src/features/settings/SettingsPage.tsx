import { UserIdCard } from '@/components/common/UserIdCard';
import { InstallAppCard } from '@/components/common/InstallApp';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Lock, Save, User as UserIcon } from 'lucide-react';
import { motion } from 'framer-motion';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { userApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name is required'),
  currency: z.string().min(3),
  themePreference: z.enum(['light', 'dark', 'system']),
  monthlyAllowance: z.coerce.number().min(0),
  overallMonthlyBudget: z.coerce.number().min(0),
});

type ProfileForm = z.infer<typeof profileSchema>;

export function SettingsPage() {
  const { user, setUser } = useAuth();
  const { setTheme } = useTheme();
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: user?.fullName || '',
      currency: user?.currency || 'INR',
      themePreference: (user?.themePreference as 'light' | 'dark' | 'system') || 'system',
      monthlyAllowance: user?.monthlyAllowance || 0,
      overallMonthlyBudget: user?.overallMonthlyBudget || 0,
    },
  });

  const onSaveProfile = async (values: ProfileForm) => {
    setSavingProfile(true);
    try {
      const updated = await userApi.updateProfile(values);
      setUser(updated);
      setTheme(values.themePreference);
      toast.success('Profile settings updated');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const onChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      const res = await userApi.changePassword({ currentPassword, newPassword });
      toast.success(res.message);
      setCurrentPassword('');
      setNewPassword('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-3xl space-y-6"
    >
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>
        <p className="text-sm text-muted-foreground">
          Customize your currency, theme, default allowance, and account security.
        </p>
      </div>

      <UserIdCard />

      <InstallAppCard />

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <UserIcon className="h-4 w-4 text-primary" />
            <CardTitle>Personal Preferences</CardTitle>
          </div>
          <CardDescription>Signed in as {user?.email}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSaveProfile)} className="space-y-4">
            <Input
              label="Full Name"
              {...register('fullName')}
              error={errors.fullName?.message}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Currency</label>
                <select
                  {...register('currency')}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="CAD">CAD (CA$)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium">Theme</label>
                <select
                  {...register('themePreference')}
                  className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm"
                >
                  <option value="system">System Default</option>
                  <option value="light">Light Mode</option>
                  <option value="dark">Dark Mode</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Default Monthly Allowance"
                type="number"
                step="0.01"
                {...register('monthlyAllowance')}
                error={errors.monthlyAllowance?.message}
              />
              <Input
                label="Default Monthly Budget"
                type="number"
                step="0.01"
                {...register('overallMonthlyBudget')}
                error={errors.overallMonthlyBudget?.message}
              />
            </div>

            <div className="flex justify-end">
              <Button type="submit" isLoading={savingProfile}>
                <Save className="h-4 w-4" /> Save Changes
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-primary" />
            <CardTitle>Change Password</CardTitle>
          </div>
          <CardDescription>Use a strong password of at least 8 characters.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onChangePassword} className="space-y-4">
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <div className="flex justify-end">
              <Button type="submit" variant="outline" isLoading={savingPassword}>
                Update Password
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </motion.div>
  );
}
