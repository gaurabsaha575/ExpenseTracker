import React, { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Check, FileSpreadsheet, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { importsApi } from '@/api/endpoints';
import { formatCurrency } from '@/lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import type { ParsedImportRow } from '@/types';

export function ImportPage() {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'CSV' | 'SMS'>('SMS');
  const [rawText, setRawText] = useState('');
  const [rows, setRows] = useState<ParsedImportRow[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(false);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMode('CSV');
    setRawText(text);
  };

  const handleParse = async () => {
    if (!rawText.trim()) return;
    setLoading(true);
    try {
      const parsed = await importsApi.parse({ rawText, mode });
      setRows(parsed);
      const sel: Record<string, boolean> = {};
      parsed.forEach((r) => {
        sel[r.tempId] = !r.duplicate;
      });
      setSelected(sel);
      toast.success(`Parsed ${parsed.length} item(s)`);
    } catch {
      toast.error('Failed to parse statement');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmImport = async () => {
    const items = rows
      .filter((r) => selected[r.tempId])
      .map((r) => ({
        categoryId: r.categoryId,
        title: r.title,
        amount: r.amount,
        expenseDate: r.expenseDate,
        paymentMethod: r.paymentMethod,
        notes: `Imported via ${mode}`,
        recurring: false,
      }));
    if (items.length === 0) return;

    setLoading(true);
    try {
      await importsApi.confirm(items);
      toast.success(`Imported ${items.length} expense(s)!`);
      setRows([]);
      setRawText('');
      queryClient.invalidateQueries({ queryKey: ['expenses'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      queryClient.invalidateQueries({ queryKey: ['safe-to-spend'] });
    } catch {
      toast.error('Import failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileSpreadsheet className="h-6 w-6 text-primary" /> Statement & UPI SMS Import
        </h1>
        <p className="text-sm text-muted-foreground">
          Upload a CSV bank statement or paste UPI SMS alerts—auto-categorized with duplicate detection.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Paste SMS or Upload CSV</CardTitle>
          <CardDescription>
            Example SMS: "Rs 249.00 debited from a/c **1234 to Zomato via UPI" | Example CSV: "2026-12-03,Uber Auto,120"
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              size="sm"
              variant={mode === 'SMS' ? 'default' : 'outline'}
              onClick={() => setMode('SMS')}
            >
              UPI SMS Mode
            </Button>
            <Button
              type="button"
              size="sm"
              variant={mode === 'CSV' ? 'default' : 'outline'}
              onClick={() => setMode('CSV')}
            >
              CSV Mode
            </Button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium hover:bg-muted">
              <Upload className="h-3.5 w-3.5" /> Upload CSV File
              <input type="file" accept=".csv,.txt" className="hidden" onChange={handleFileUpload} />
            </label>
          </div>

          <textarea
            rows={5}
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            placeholder="Paste bank CSV rows or UPI SMS messages (one per line)..."
            className="w-full rounded-xl border bg-background p-3 text-sm"
          />

          <Button onClick={handleParse} isLoading={loading} disabled={!rawText.trim()}>
            Parse & Review
          </Button>
        </CardContent>
      </Card>

      {rows.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Review Parsed Transactions ({rows.length})</CardTitle>
              <CardDescription>Duplicates are unchecked by default</CardDescription>
            </div>
            <Button onClick={handleConfirmImport} isLoading={loading}>
              <Check className="h-4 w-4" /> Import Selected
            </Button>
          </CardHeader>
          <CardContent className="space-y-2">
            {rows.map((r) => (
              <label
                key={r.tempId}
                className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm cursor-pointer hover:bg-muted/40"
              >
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={Boolean(selected[r.tempId])}
                    onChange={(e) =>
                      setSelected((prev) => ({ ...prev, [r.tempId]: e.target.checked }))
                    }
                  />
                  <div>
                    <p className="font-semibold">{r.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {r.expenseDate} • {r.paymentMethod}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{r.categoryName}</Badge>
                  {r.duplicate && <Badge variant="warning">Duplicate</Badge>}
                  <span className="font-bold">{formatCurrency(r.amount, 'INR')}</span>
                </div>
              </label>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
