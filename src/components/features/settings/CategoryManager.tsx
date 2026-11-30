'use client';

import React, { useState } from 'react';
import { useStore } from '@/store';
import { Button } from '@/components/ui/Button';
import { CategoryIcon } from '@/components/shared/CategoryIcon';
import { CategoryForm } from './CategoryForm';
import { MAX_CUSTOM_CATEGORIES } from '@/config/constants';
import { Edit2, Trash2 } from 'lucide-react';
import type { CategoryDocument } from '@/types/firestore';
import { deleteCustomCategory } from '@/lib/categories/index';

export const CategoryManager = () => {
  const { householdId, categories, removeCategoryOptimistic, addToast } = useStore();
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CategoryDocument | null>(null);
  const [currentType, setCurrentType] = useState<'expense' | 'income'>('expense');

  const customCategories = categories.filter((c) => !c.isDefault && (c.type || 'expense') === currentType);
  const presetCategories = categories.filter((c) => c.isDefault && (c.type || 'expense') === currentType);

  const canAddMore = customCategories.length < MAX_CUSTOM_CATEGORIES;

  const handleEdit = (category: CategoryDocument) => {
    setEditingCategory(category);
    setIsFormOpen(true);
  };

  const handleDelete = async (category: CategoryDocument) => {
    if (!householdId) return;
    if (confirm(`Are you sure you want to delete "${category.name}"? Existing ${currentType}s will show as "Misc".`)) {
      try {
        if (householdId !== 'guest_demo_household') {
          await deleteCustomCategory(householdId, category.id);
        }
        removeCategoryOptimistic(category.id);
        addToast({ type: 'success', message: 'Category deleted' });
      } catch {
        addToast({ type: 'error', message: 'Failed to delete category' });
      }
    }
  };

  return (
    <div className="space-y-8">
      {/* Type Toggle */}
      <div className="flex bg-theme-surface p-1 rounded-xl mb-6 border border-theme-border/50">
        <button
          type="button"
          onClick={() => setCurrentType('expense')}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${currentType === 'expense' ? 'bg-theme-base text-theme-primary shadow-sm' : 'text-theme-secondary hover:text-theme-primary'}`}
        >
          Expense
        </button>
        <button
          type="button"
          onClick={() => setCurrentType('income')}
          className={`flex-1 py-2 text-sm font-medium rounded-lg transition-all ${currentType === 'income' ? 'bg-theme-base text-[#10b981] shadow-sm' : 'text-theme-secondary hover:text-[#10b981]'}`}
        >
          Income
        </button>
      </div>

      {/* Custom Categories */}
 <div>
 <div className="flex items-center justify-between mb-4">
 <h4 className="font-medium text-theme-primary">Custom Categories</h4>
 <span className="text-xs font-semibold px-2 py-1 bg-theme-elevated text-theme-tertiary rounded-full">
 {customCategories.length} / {MAX_CUSTOM_CATEGORIES}
 </span>
 </div>
 
 {customCategories.length === 0 ? (
 <p className="text-sm text-theme-secondary p-4 bg-theme-surface rounded-xl border border-theme-border/50">
 No custom categories yet. Add one below!
 </p>
 ) : (
 <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
 {customCategories.map((cat) => (
 <div key={cat.id} className="flex items-center justify-between p-3 bg-theme-surface rounded-xl border border-theme-border/50 group">
 <div className="flex items-center gap-3">
 <div className="w-8 h-8 rounded-full flex items-center justify-center text-sm" style={{ backgroundColor: `${cat.color}22`, color: cat.color }}>
 {cat.icon ? <CategoryIcon iconName={cat.icon} size={16} /> : cat.emoji}
 </div>
 <span className="font-medium text-sm text-theme-primary">{cat.name}</span>
 </div>
 <div className="flex items-center gap-1 opacity-100 md:opacity-0 md:group-hover:opacity-100 md:group-focus-within:opacity-100 transition-opacity">
 <button type="button" aria-label={`Edit ${cat.name}`} onClick={() => handleEdit(cat)} className="p-1.5 text-theme-tertiary hover:text-theme-primary hover:bg-theme-elevated rounded-md transition-colors">
 <Edit2 className="w-3.5 h-3.5" />
 </button>
 <button type="button" aria-label={`Delete ${cat.name}`} onClick={() => handleDelete(cat)} className="p-1.5 text-red-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors">
 <Trash2 className="w-3.5 h-3.5" />
 </button>
 </div>
 </div>
 ))}
 </div>
 )}

 <div className="mt-4">
 <Button 
 variant="outline" 
 onClick={() => { setEditingCategory(null); setIsFormOpen(true); }}
 disabled={!canAddMore}
 >
 + Add Custom Category
 </Button>
 {!canAddMore && <p className="text-xs text-theme-tertiary mt-2">You have reached the maximum number of custom categories.</p>}
 </div>
 </div>

 {/* Preset Categories */}
 <div className="pt-6 border-t border-theme-border/30">
 <h4 className="font-medium text-theme-primary mb-4">Preset Categories (Default)</h4>
 <div className="flex flex-wrap gap-2">
 {presetCategories.map((cat) => (
 <div key={cat.id} className="flex items-center gap-2 px-3 py-1.5 bg-theme-elevated/50 rounded-full border border-theme-border/30">
 <span style={{ color: cat.color }} className="text-xs">
 {cat.icon ? <CategoryIcon iconName={cat.icon} size={14} /> : cat.emoji}
 </span>
 <span className="text-xs font-medium text-theme-tertiary">{cat.name}</span>
 </div>
 ))}
 </div>
 </div>

 {isFormOpen && (
 <CategoryForm 
 editingCategory={editingCategory} 
 type={currentType}
 onClose={() => setIsFormOpen(false)} 
 />
 )}
 </div>
 );
};
