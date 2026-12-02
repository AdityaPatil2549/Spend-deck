'use client';

import React, { useState } from 'react';
import { useStore } from '@/store';
import { DEFAULT_QUICK_ADD_PRESETS, updateQuickAddPresets } from '@/lib/user/index';
import {
  PencilSimple as Pencil,
  Plus,
  ArrowsClockwise as RotateCcw,
  X,
} from '@phosphor-icons/react/dist/ssr';
import { CategoryPicker } from '@/components/shared/CategoryPicker';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import type { QuickAddPreset } from '@/types/firestore';
import { formatCurrency } from '@/lib/utils';
import { CURRENCY_SYMBOL, MAX_EXPENSE_AMOUNT } from '@/config/constants';

export const QuickAddManager: React.FC = () => {
  const { user, quickAddPresets, setQuickAddPresets, categoriesMap, addToast } = useStore();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newAmount, setNewAmount] = useState('');
  const [newNote, setNewNote] = useState('');
  const [newCategoryId, setNewCategoryId] = useState('food');
  const [isSaving, setIsSaving] = useState(false);

  const activePresets =
    quickAddPresets !== null ? quickAddPresets : DEFAULT_QUICK_ADD_PRESETS;
  const isCustomized = quickAddPresets !== null;

  const openAddForm = () => {
    setEditingId(null);
    setNewNote('');
    setNewAmount('');
    setNewCategoryId('food');
    setIsFormOpen(true);
  };

  const openEditForm = (preset: QuickAddPreset) => {
    setEditingId(preset.id);
    setNewNote(preset.note);
    setNewAmount(String(preset.amount));
    setNewCategoryId(preset.categoryId || 'food');
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setIsFormOpen(false);
    setEditingId(null);
    setNewNote('');
    setNewAmount('');
  };

  const handleDelete = async (id: string) => {
    if (!user || isSaving) return;
    const updated = activePresets.filter((p) => p.id !== id);
    setIsSaving(true);
    try {
      await updateQuickAddPresets(user.uid, updated);
      setQuickAddPresets(updated);
      addToast({ type: 'success', message: 'Quick Log option removed.' });
    } catch {
      addToast({ type: 'error', message: 'Failed to remove option.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetDefaults = async () => {
    if (!user || isSaving) return;
    setIsSaving(true);
    try {
      await updateQuickAddPresets(user.uid, null);
      setQuickAddPresets(null);
      handleCloseForm();
      addToast({ type: 'success', message: 'Quick Log options reset to defaults.' });
    } catch {
      addToast({ type: 'error', message: 'Failed to reset options.' });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSaving) return;

    const trimmedNote = newNote.trim();
    const amount = Number(newAmount);
    if (!trimmedNote) {
      addToast({ type: 'error', message: 'Enter a label for the Quick Log option.' });
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0 || amount > MAX_EXPENSE_AMOUNT) {
      addToast({ type: 'error', message: 'Enter a valid amount greater than 0.' });
      return;
    }
    if (!newCategoryId) {
      addToast({ type: 'error', message: 'Select a category.' });
      return;
    }

    const cat = categoriesMap.get(newCategoryId);
    const presetIcon = cat?.icon || 'Tag';
    const presetColor = cat?.color || '#d97706';

    const generatedId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `preset_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const updated: QuickAddPreset[] = editingId
      ? activePresets.map((p) =>
          p.id === editingId
            ? {
                ...p,
                note: trimmedNote,
                amount,
                categoryId: newCategoryId,
                icon: presetIcon,
                color: presetColor,
              }
            : p
        )
      : [
          ...activePresets,
          {
            id: generatedId,
            amount,
            note: trimmedNote,
            categoryId: newCategoryId,
            icon: presetIcon,
            color: presetColor,
          },
        ];

    setIsSaving(true);
    try {
      await updateQuickAddPresets(user.uid, updated);
      setQuickAddPresets(updated);
      handleCloseForm();
      addToast({
        type: 'success',
        message: editingId ? 'Quick Log option updated.' : 'Quick Log option added.',
      });
    } catch {
      addToast({ type: 'error', message: 'Failed to save Quick Log option.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-sm text-theme-primary">Quick Log Options</h4>
          <p className="text-xs text-theme-secondary">
            Add, edit, or remove 1-tap presets shown on your Dashboard.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isCustomized && (
            <button
              type="button"
              onClick={handleResetDefaults}
              disabled={isSaving}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-theme-elevated text-theme-secondary hover:text-theme-primary rounded-xl border border-theme-border transition-colors font-medium text-xs cursor-pointer disabled:opacity-50"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
          {!isFormOpen && (
            <button
              type="button"
              onClick={openAddForm}
              disabled={isSaving}
              className="inline-flex items-center gap-1 px-3 py-1.5 bg-theme-accent text-theme-on-accent rounded-xl hover:opacity-90 transition-opacity font-semibold text-xs cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add Option</span>
            </button>
          )}
        </div>
      </div>

      {isFormOpen && (
        <form
          onSubmit={handleSave}
          className="bg-theme-base border border-theme-border rounded-2xl p-4 space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="quick-log-label"
                className="block text-xs font-semibold text-theme-secondary mb-1"
              >
                Label
              </label>
              <input
                id="quick-log-label"
                type="text"
                placeholder="e.g. Coffee, Metro"
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                maxLength={40}
                className="w-full bg-theme-surface border border-theme-border rounded-xl px-3 py-2 text-theme-primary text-sm focus:outline-none focus:border-theme-accent"
                required
              />
            </div>
            <div>
              <label
                htmlFor="quick-log-amount"
                className="block text-xs font-semibold text-theme-secondary mb-1"
              >
                Amount ({CURRENCY_SYMBOL})
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-theme-secondary text-sm pointer-events-none">
                  {CURRENCY_SYMBOL}
                </span>
                <input
                  id="quick-log-amount"
                  type="number"
                  min="1"
                  step="any"
                  placeholder="20"
                  value={newAmount}
                  onChange={(e) => setNewAmount(e.target.value)}
                  className="w-full bg-theme-surface border border-theme-border rounded-xl pl-8 pr-3 py-2 text-theme-primary text-sm font-mono tabular-nums focus:outline-none focus:border-theme-accent"
                  required
                />
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-theme-secondary mb-1.5">
              Category
            </span>
            <div className="bg-theme-surface border border-theme-border rounded-xl px-2 py-1.5">
              <CategoryPicker selectedId={newCategoryId} onSelect={setNewCategoryId} />
            </div>
          </div>

          <div className="flex gap-2 justify-end pt-1">
            <button
              type="button"
              onClick={handleCloseForm}
              disabled={isSaving}
              className="px-3.5 py-2 text-xs font-semibold text-theme-secondary hover:text-theme-primary rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 text-xs font-semibold bg-theme-accent text-theme-on-accent rounded-xl hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : editingId ? 'Update Option' : 'Save Option'}
            </button>
          </div>
        </form>
      )}

      {activePresets.length === 0 ? (
        <div className="p-5 rounded-2xl bg-theme-base border border-dashed border-theme-border text-center space-y-2">
          <p className="text-xs text-theme-secondary">
            No Quick Log options configured yet.
          </p>
          <button
            type="button"
            onClick={openAddForm}
            className="inline-flex items-center gap-1 px-3 py-1.5 bg-theme-accent text-theme-on-accent rounded-xl text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Add First Option</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {activePresets.map((preset) => {
            const cat = categoriesMap.get(preset.categoryId);
            const iconName = cat?.icon || preset.icon || 'Tag';
            const color = cat?.color || preset.color || '#6b7280';

            return (
              <div
                key={preset.id}
                className="flex items-center justify-between p-3 bg-theme-base rounded-xl border border-theme-border gap-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: `${color}1A`, color }}
                  >
                    <CategoryIcon iconName={iconName} size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold text-theme-primary text-sm truncate">
                      {preset.note}
                    </p>
                    <p className="text-xs text-theme-secondary font-mono tabular-nums">
                      {formatCurrency(preset.amount)} · {cat?.name || 'Category'}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditForm(preset)}
                    disabled={isSaving}
                    className="p-2 text-theme-secondary hover:text-theme-primary hover:bg-theme-surface rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    aria-label={`Edit ${preset.note}`}
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(preset.id)}
                    disabled={isSaving}
                    className="p-2 text-theme-secondary hover:text-theme-danger hover:bg-theme-danger/10 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                    aria-label={`Remove ${preset.note}`}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
