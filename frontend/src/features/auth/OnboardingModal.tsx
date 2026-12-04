import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Sparkles } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { userApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { useAuth } from '@/context/AuthContext';

const onboardingSchema = z.object({
  currency: z.string().min(3),
  monthlyAllowance: z.coerce.number().min(0, 'Must be 0 or more'),
  overallMonthlyBudget: z.coerce.number().min(0, 'Must be 0 or more'),
});

type OnboardingForm = z.infer<typeof onboardingSchema>;

export function OnboardingModal() {
  const { user, setUser } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OnboardingForm>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      currency: user?.currency || 'INR',
      monthlyAllowance: 15000,
      overallMonthlyBudget: 12000,
    },
  });

  const onSubmit = async (values: OnboardingForm) => {
    setSubmitting(true);
    try {
      const updated = await userApi.completeOnboarding(values);
      setUser(updated);
      toast.success('Welcome to SpendWise! Your monthly budget is ready.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={true}
      onClose={() => {}}
      title="Quick Setup — Let's personalize SpendWise"
      description="Set your monthly student allowance and spending budget to unlock insights."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="flex items-center gap-3 rounded-xl bg-primary/10 p-3 text-xs text-primary">
          <Sparkles className="h-5 w-5 shrink-0" />
          <span>You can always adjust your allowance, currency, and category budgets later.</span>
        </div>

        <div className="space-y-1.5">
          <label className="block text-sm font-medium">Preferred Currency</label>
          <select
            {...register('currency')}
            className="flex h-10 w-full rounded-lg border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="INR">INR (₹) — Indian Rupee</option>
            <option value="USD">USD ($) — US Dollar</option>
            <option value="EUR">EUR (€) — Euro</option>
            <option value="GBP">GBP (£) — British Pound</option>
          </select>
        </div>

        <Input
          label="Monthly Allowance / Income"
          type="number"
          step="0.01"
          {...register('monthlyAllowance')}
          error={errors.monthlyAllowance?.message}
        />

        <Input
          label="Monthly Spending Budget"
          type="number"
          step="0.01"
          {...register('overallMonthlyBudget')}
          error={errors.overallMonthlyBudget?.message}
        />

        <Button type="submit" className="w-full" isLoading={submitting}>
          Complete Setup
        </Button>
      </form>
    </Modal>
  );
}
