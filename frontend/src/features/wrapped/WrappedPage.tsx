import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Download, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { analyticsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Button } from '@/components/ui/Button';

export function WrappedPage() {
  const now = new Date();
  const [slide, setSlide] = useState(0);

  const { data: wrapped } = useQuery({
    queryKey: ['wrapped', now.getMonth() + 1, now.getFullYear()],
    queryFn: () => analyticsApi.wrapped(now.getMonth() + 1, now.getFullYear()),
  });

  if (!wrapped) return null;

  const cards = [
    {
      gradient: 'from-indigo-600 via-purple-600 to-pink-600',
      kicker: `${wrapped.monthLabel} Wrapped`,
      title: `You spent ${formatCurrency(wrapped.totalSpent, 'INR')}`,
      subtitle: `Across ${wrapped.totalTransactions} transactions, while saving ${formatCurrency(wrapped.totalSaved, 'INR')} (${wrapped.savingsRate.toFixed(1)}%).`,
    },
    {
      gradient: 'from-emerald-600 via-teal-600 to-cyan-600',
      kicker: 'Your #1 Category',
      title: wrapped.topCategoryName,
      subtitle: `Led your spending at ${formatCurrency(wrapped.topCategoryAmount, 'INR')} this month.`,
    },
    {
      gradient: 'from-orange-500 via-rose-500 to-pink-600',
      kicker: 'Biggest Single Spend',
      title: wrapped.biggestExpenseTitle,
      subtitle: `${formatCurrency(wrapped.biggestExpenseAmount, 'INR')} • Most used payment: ${wrapped.topPaymentMethod}`,
    },
    {
      gradient: 'from-violet-600 via-blue-600 to-indigo-700',
      kicker: 'Mindful Streaks',
      title: `${wrapped.noSpendDays} No-Spend Days`,
      subtitle: `Every zero-spend day boosts your Financial Health Score and savings runway!`,
    },
  ];

  const current = cards[slide];

  const handleExportImage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1100;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 900, 1100);
    grad.addColorStop(0, '#4f46e5');
    grad.addColorStop(1, '#db2777');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 1100);

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = 'bold 34px Inter, sans-serif';
    ctx.fillText(`SpendWise Wrapped — ${wrapped.monthLabel}`, 70, 120);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 58px Inter, sans-serif';
    ctx.fillText(current.kicker, 70, 320);

    ctx.font = 'bold 74px Inter, sans-serif';
    ctx.fillText(current.title, 70, 440);

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '32px Inter, sans-serif';
    ctx.fillText(`Total Spent: ${formatCurrency(wrapped.totalSpent, 'INR')}`, 70, 680);
    ctx.fillText(`Total Saved: ${formatCurrency(wrapped.totalSaved, 'INR')}`, 70, 740);
    ctx.fillText(`Top Category: ${wrapped.topCategoryName}`, 70, 800);
    ctx.fillText(`No-Spend Days: ${wrapped.noSpendDays}`, 70, 860);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `spendwise-wrapped-${wrapped.monthLabel.replace(/\s+/g, '-')}.png`;
    a.click();
  };

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-primary" /> SpendWise Wrapped
          </h1>
          <p className="text-sm text-muted-foreground">Swipe through your monthly story cards & export to share</p>
        </div>
        <Button onClick={handleExportImage} variant="outline" size="sm">
          <Download className="h-4 w-4" /> Export PNG
        </Button>
      </div>

      {/* Story Progress Bars */}
      <div className="grid grid-cols-4 gap-2">
        {cards.map((_, i) => (
          <button
            key={i}
            type="button"
            onClick={() => setSlide(i)}
            className={`h-1.5 rounded-full transition-colors ${i === slide ? 'bg-primary' : 'bg-muted'}`}
          />
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={slide}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.25 }}
          className={`rounded-3xl bg-gradient-to-br ${current.gradient} p-8 sm:p-12 text-white shadow-2xl min-h-[380px] flex flex-col justify-between`}
        >
          <span className="text-xs font-bold uppercase tracking-widest opacity-85">{current.kicker}</span>
          <div className="space-y-3">
            <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight">{current.title}</h2>
            <p className="text-sm sm:text-base opacity-90 max-w-md">{current.subtitle}</p>
          </div>
          <div className="flex items-center justify-between pt-6">
            <Button
              type="button"
              variant="ghost"
              className="text-white hover:bg-white/20"
              disabled={slide === 0}
              onClick={() => setSlide((s) => Math.max(0, s - 1))}
            >
              <ChevronLeft className="h-4 w-4" /> Prev
            </Button>
            <span className="text-xs opacity-75">
              {slide + 1} / {cards.length}
            </span>
            <Button
              type="button"
              variant="ghost"
              className="text-white hover:bg-white/20"
              disabled={slide === cards.length - 1}
              onClick={() => setSlide((s) => Math.min(cards.length - 1, s + 1))}
            >
              Next <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
