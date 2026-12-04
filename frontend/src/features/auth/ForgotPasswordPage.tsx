import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeft, KeyRound } from 'lucide-react';
import { authApi } from '@/api/endpoints';
import { getApiErrorMessage } from '@/api/client';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await authApi.forgotPassword(email);
      toast.success(res.message);
      if (res.mockResetToken) {
        setToken(res.mockResetToken);
        toast.info('Mock email token pre-filled for local testing.');
      }
      setStep('reset');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await authApi.resetPassword({ token, newPassword });
      toast.success(res.message);
      navigate('/login');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-6">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 shadow-card space-y-6">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <KeyRound className="h-5 w-5" />
        </div>

        <div>
          <h1 className="text-xl font-bold">
            {step === 'request' ? 'Reset your password' : 'Enter new password'}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {step === 'request'
              ? 'Enter your email to receive a password reset token.'
              : 'Paste the reset token and choose a new password (min 8 chars).'}
          </p>
        </div>

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="demo@spendwise.com"
            />
            <Button type="submit" className="w-full" isLoading={loading}>
              Send Reset Instructions
            </Button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <Input
              label="Reset token"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <Input
              label="New password"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" className="w-full" isLoading={loading}>
              Reset Password
            </Button>
          </form>
        )}

        <Link
          to="/login"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
      </div>
    </div>
  );
}
