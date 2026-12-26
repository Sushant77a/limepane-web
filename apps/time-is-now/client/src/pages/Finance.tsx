import { useMemo, useState } from 'react'
import { financeApi } from '../api/resources'
import { useAsync } from '../hooks/useAsync'
import {
  Badge,
  CategoryDot,
  CategorySelect,
  EmptyState,
  ErrorBanner,
  Field,
  IconButton,
  Modal,
  PageHeader,
  Spinner,
  buttonPrimary,
  buttonSecondary,
  cardClass,
  inputClass,
} from '../components/ui'
import {
  AlertTriangle,
  Check,
  Pencil,
  Plus,
  Scale,
  ShoppingBag,
  SkipForward,
  Trash2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from '../components/icons'
import type {
  FinanceBudget,
  FinanceCategory,
  FinanceEntry,
  FinanceType,
  PlannedPurchase,
  PlannedPurchaseStatus,
} from '../types'
import { SpendingDonut, type SpendingSlice } from '../components/finance/SpendingDonut'
import { currentMonthValue, formatDate, formatMonth, monthRange, todayIso } from '../lib/format'

interface FinanceForm {
  categoryId: number | null
  type: FinanceType
  amount: string
  date: string
  description: string
}

interface PlanForm {
  categoryId: number | null
  name: string
  estimatedCost: string
  targetDate: string
  notes: string
}

const emptyForm: FinanceForm = {
  categoryId: null,
  type: 'Expense',
  amount: '',
  date: todayIso(),
  description: '',
}

const emptyPlanForm: PlanForm = {
  categoryId: null,
  name: '',
  estimatedCost: '',
  targetDate: '',
  notes: '',
}

type Tab = 'transactions' | 'plans'

function entryBadgeClasses(type: FinanceType): string {
  switch (type) {
    case 'Income':
      return 'bg-emerald-100 text-emerald-700'
    case 'Savings':
      return 'bg-indigo-100 text-indigo-700'
    default:
      return 'bg-red-100 text-red-700'
  }
}

function entryAmountClasses(type: FinanceType): string {
  switch (type) {
    case 'Income':
      return 'text-emerald-600'
    case 'Savings':
      return 'text-indigo-600'
    default:
      return 'text-red-600'
  }
}

function planStatusClasses(status: PlannedPurchaseStatus): string {
  switch (status) {
    case 'Bought':
      return 'bg-emerald-100 text-emerald-700'
    case 'Dropped':
      return 'bg-gray-200 text-gray-600'
    default:
      return 'bg-sky-100 text-sky-700'
  }
}

export default function Finance() {
  const [tab, setTab] = useState<Tab>('transactions')
  const [categoryFilter, setCategoryFilter] = useState<number | null>(null)
  const [typeFilter, setTypeFilter] = useState<string>('')
  const [month, setMonth] = useState<string>(currentMonthValue())
  const [editing, setEditing] = useState<FinanceEntry | null>(null)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState<FinanceForm>(emptyForm)
  const [editingPlan, setEditingPlan] = useState<PlannedPurchase | null>(null)
  const [creatingPlan, setCreatingPlan] = useState(false)
  const [planForm, setPlanForm] = useState<PlanForm>(emptyPlanForm)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [managingBudgets, setManagingBudgets] = useState(false)
  const [budgetDrafts, setBudgetDrafts] = useState<Record<number, string>>({})
  const [savingBudgetId, setSavingBudgetId] = useState<number | null>(null)
  const [managingCategories, setManagingCategories] = useState(false)
  const [categoryDrafts, setCategoryDrafts] = useState<Record<number, { name: string; color: string }>>({})
  const [savingCategoryId, setSavingCategoryId] = useState<number | null>(null)
  const [newCategoryName, setNewCategoryName] = useState('')
  const [newCategoryColor, setNewCategoryColor] = useState('#4F46E5')
  const [creatingCategory, setCreatingCategory] = useState(false)
  const [savingsOpen, setSavingsOpen] = useState(false)
  const [savingsForm, setSavingsForm] = useState({ amount: '', date: todayIso(), description: '' })

  const {
    data: financeCategories,
    error: categoriesError,
    reload: reloadCategories,
  } = useAsync(() => financeApi.getCategories(), [])

  const range = useMemo(() => monthRange(month), [month])

  const { data: entries, error, loading, reload } = useAsync(
    () =>
      financeApi.getList({
        categoryId: categoryFilter ?? undefined,
        type: typeFilter || undefined,
        from: range.from,
        to: range.to,
      }),
    [categoryFilter, typeFilter, range],
  )

  const {
    data: plans,
    error: plansError,
    loading: plansLoading,
    reload: reloadPlans,
  } = useAsync(
    () => financeApi.getPlans({ categoryId: categoryFilter ?? undefined }),
    [categoryFilter],
  )

  const {
    data: budgets,
    error: budgetsError,
    loading: budgetsLoading,
    reload: reloadBudgets,
  } = useAsync(() => financeApi.getBudgets(), [])

  const { data: expenseEntries, reload: reloadSpending } = useAsync(
    () => financeApi.getList({ type: 'Expense', from: range.from, to: range.to }),
    [range],
  )

  const categoryById = useMemo<Map<number, FinanceCategory>>(
    () => new Map((financeCategories ?? []).map((category) => [category.id, category])),
    [financeCategories],
  )

  const defaultCategoryId = categoryFilter ?? financeCategories?.[0]?.id ?? null

  const spending = useMemo<{ slices: SpendingSlice[]; total: number }>(() => {
    const byCategory = new Map<number, number>()
    for (const entry of expenseEntries ?? []) {
      byCategory.set(entry.categoryId, (byCategory.get(entry.categoryId) ?? 0) + entry.amount)
    }
    const slices = [...byCategory.entries()]
      .map(([categoryId, amount]) => {
        const category = categoryById.get(categoryId)
        return {
          categoryId,
          amount,
          name: category?.name ?? 'Uncategorized',
          color: category?.color ?? '#6B7280',
        }
      })
      .sort((a, b) => b.amount - a.amount)
    return { slices, total: slices.reduce((sum, slice) => sum + slice.amount, 0) }
  }, [expenseEntries, categoryById])

  const budgetByCategory = useMemo<Map<number, FinanceBudget>>(
    () => new Map((budgets ?? []).map((budget) => [budget.categoryId, budget])),
    [budgets],
  )

  const totals = useMemo(() => {
    let income = 0
    let expense = 0
    let savings = 0
    for (const entry of entries ?? []) {
      if (entry.type === 'Income') income += entry.amount
      else if (entry.type === 'Savings') savings += entry.amount
      else expense += entry.amount
    }
    const planned = (plans ?? [])
      .filter((plan) => plan.status === 'Planned')
      .reduce((sum, plan) => sum + plan.estimatedCost, 0)
    return { income, expense, savings, balance: income - expense - savings, planned }
  }, [entries, plans])

  function openCreate() {
    setForm({ ...emptyForm, categoryId: defaultCategoryId })
    setEditing(null)
    setCreating(true)
  }

  function openSavings() {
    setSavingsForm({ amount: '', date: todayIso(), description: '' })
    setSavingsOpen(true)
  }

  async function saveSavings() {
    const amount = Number(savingsForm.amount)
    if (!amount || amount <= 0 || !savingsForm.date) return
    setSaving(true)
    setActionError(null)
    try {
      let savingsCategory = (financeCategories ?? []).find(
        (category) => category.name.toLowerCase() === 'savings',
      )
      if (!savingsCategory) {
        savingsCategory = await financeApi.createCategory({ name: 'Savings', color: '#6366F1' })
        reloadCategories()
      }
      await financeApi.create({
        categoryId: savingsCategory.id,
        type: 'Savings',
        amount,
        date: savingsForm.date,
        description: savingsForm.description || null,
      })
      setSavingsOpen(false)
      reload()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  function openEdit(entry: FinanceEntry) {
    setForm({
      categoryId: entry.categoryId,
      type: entry.type,
      amount: String(entry.amount),
      date: entry.date.slice(0, 10),
      description: entry.description ?? '',
    })
    setEditing(entry)
    setCreating(false)
  }

  function closeEntryModal() {
    setCreating(false)
    setEditing(null)
  }

  async function save() {
    if (!form.categoryId || !form.amount) return
    setSaving(true)
    setActionError(null)
    const body = {
      categoryId: form.categoryId,
      type: form.type,
      amount: Number(form.amount),
      date: form.date,
      description: form.description || null,
    }
    try {
      if (editing) {
        await financeApi.update(editing.id, body)
      } else {
        await financeApi.create(body)
      }
      closeEntryModal()
      reload()
      reloadBudgets()
      reloadSpending()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function remove(id: number) {
    if (!confirm('Delete this entry?')) return
    await financeApi.remove(id)
    reload()
    reloadBudgets()
    reloadSpending()
  }

  function openCreatePlan() {
    setPlanForm({ ...emptyPlanForm, categoryId: defaultCategoryId })
    setEditingPlan(null)
    setCreatingPlan(true)
  }

  function openEditPlan(plan: PlannedPurchase) {
    setPlanForm({
      categoryId: plan.categoryId,
      name: plan.name,
      estimatedCost: String(plan.estimatedCost),
      targetDate: plan.targetDate?.slice(0, 10) ?? '',
      notes: plan.notes ?? '',
    })
    setEditingPlan(plan)
    setCreatingPlan(false)
  }

  function closePlanModal() {
    setCreatingPlan(false)
    setEditingPlan(null)
  }

  async function savePlan() {
    if (!planForm.categoryId || !planForm.name.trim() || !planForm.estimatedCost) return
    setSaving(true)
    setActionError(null)
    const body = {
      categoryId: planForm.categoryId,
      name: planForm.name.trim(),
      estimatedCost: Number(planForm.estimatedCost),
      targetDate: planForm.targetDate || null,
      notes: planForm.notes || null,
    }
    try {
      if (editingPlan) {
        await financeApi.updatePlan(editingPlan.id, body)
      } else {
        await financeApi.createPlan(body)
      }
      closePlanModal()
      reloadPlans()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function buyPlan(plan: PlannedPurchase) {
    if (
      !confirm(
        `Mark "${plan.name}" as bought and log ${plan.estimatedCost.toFixed(2)} as an expense?`,
      )
    )
      return
    setActionError(null)
    try {
      await financeApi.buyPlan(plan.id)
      reloadPlans()
      reload()
      reloadBudgets()
      reloadSpending()
    } catch (err) {
      setActionError((err as Error).message)
    }
  }

  async function dropPlan(plan: PlannedPurchase) {
    if (!confirm(`Drop "${plan.name}" from your plans?`)) return
    setActionError(null)
    try {
      await financeApi.dropPlan(plan.id)
      reloadPlans()
    } catch (err) {
      setActionError((err as Error).message)
    }
  }

  async function removePlan(id: number) {
    if (!confirm('Delete this planned purchase?')) return
    await financeApi.removePlan(id)
    reloadPlans()
  }

  function openBudgetManager() {
    const drafts: Record<number, string> = {}
    for (const category of financeCategories ?? []) {
      const budget = budgetByCategory.get(category.id)
      drafts[category.id] = budget ? String(budget.monthlyLimit) : ''
    }
    setBudgetDrafts(drafts)
    setManagingBudgets(true)
  }

  async function saveBudget(categoryId: number) {
    const raw = budgetDrafts[categoryId]?.trim() ?? ''
    const existing = budgetByCategory.get(categoryId)

    if (raw && Number(raw) <= 0) {
      setActionError('Enter a monthly limit greater than zero, or leave it empty.')
      return
    }

    setSavingBudgetId(categoryId)
    setActionError(null)
    try {
      if (!raw) {
        if (existing) await financeApi.deleteBudget(existing.id)
      } else {
        await financeApi.setBudget(categoryId, Number(raw))
      }
      reloadBudgets()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSavingBudgetId(null)
    }
  }

  function openCategoryManager() {
    const drafts: Record<number, { name: string; color: string }> = {}
    for (const category of financeCategories ?? []) {
      drafts[category.id] = { name: category.name, color: category.color }
    }
    setCategoryDrafts(drafts)
    setNewCategoryName('')
    setNewCategoryColor('#4F46E5')
    setManagingCategories(true)
  }

  async function addCategory() {
    const name = newCategoryName.trim()
    if (!name) return
    setCreatingCategory(true)
    setActionError(null)
    try {
      await financeApi.createCategory({ name, color: newCategoryColor })
      setNewCategoryName('')
      reloadCategories()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setCreatingCategory(false)
    }
  }

  async function saveCategory(id: number) {
    const draft = categoryDrafts[id]
    if (!draft || !draft.name.trim()) {
      setActionError('Category name is required.')
      return
    }
    setSavingCategoryId(id)
    setActionError(null)
    try {
      await financeApi.updateCategory(id, { name: draft.name.trim(), color: draft.color })
      reloadCategories()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSavingCategoryId(null)
    }
  }

  async function removeCategory(id: number) {
    if (
      !confirm(
        'Delete this category? Categories with entries, a monthly limit, or planned purchases cannot be deleted.',
      )
    )
      return
    setSavingCategoryId(id)
    setActionError(null)
    try {
      await financeApi.deleteCategory(id)
      if (categoryFilter === id) setCategoryFilter(null)
      reloadCategories()
      reloadBudgets()
      reload()
      reloadPlans()
      reloadSpending()
    } catch (err) {
      setActionError((err as Error).message)
    } finally {
      setSavingCategoryId(null)
    }
  }

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition ${
      active
        ? 'bg-accent text-accent-ink shadow-e1'
        : 'text-gray-500 hover:text-gray-800'
    }`

  return (
    <div>
      <PageHeader
        title="Finance"
        subtitle="Finance-only categories like Food, Recharge, and Rent. Plan purchases first, log them when you actually buy."
        actions={
          tab === 'transactions' ? (
            <>
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className={`${inputClass} w-auto`}
              >
                <option value="">All types</option>
                <option value="Expense">Expense</option>
                <option value="Income">Income</option>
                <option value="Savings">Savings</option>
              </select>
              <button onClick={openSavings} className={buttonSecondary}>
                <Wallet size={15} /> Add to savings
              </button>
              <button onClick={openCreate} className={buttonPrimary}>
                <Plus size={15} /> New entry
              </button>
            </>
          ) : (
            <button onClick={openCreatePlan} className={buttonPrimary}>
              <Plus size={15} /> New planned purchase
            </button>
          )
        }
      />

      {categoriesError && <ErrorBanner message={categoriesError} />}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex gap-1 rounded-lg border border-hairline bg-surface p-1 shadow-e1">
          <button className={tabClass(tab === 'transactions')} onClick={() => setTab('transactions')}>
            Transactions ({entries?.length ?? 0})
          </button>
          <button className={tabClass(tab === 'plans')} onClick={() => setTab('plans')}>
            Planned purchases ({plans?.length ?? 0})
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Filter by month"
            value={month}
            onChange={(e) => setMonth(e.target.value || currentMonthValue())}
            className={`${inputClass} w-auto`}
          />
          <CategorySelect
            categories={financeCategories ?? []}
            value={categoryFilter}
            onChange={setCategoryFilter}
          />
        </div>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-3xl sm:grid-cols-5">
        <div className={`${cardClass} px-4 py-2`}>
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <TrendingUp size={13} className="text-emerald-500" /> Income
          </p>
          <p className="text-lg font-semibold text-emerald-600">+{totals.income.toFixed(2)}</p>
        </div>
        <div className={`${cardClass} px-4 py-2`}>
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <TrendingDown size={13} className="text-red-500" /> Expense
          </p>
          <p className="text-lg font-semibold text-red-600">−{totals.expense.toFixed(2)}</p>
        </div>
        <div className={`${cardClass} px-4 py-2`}>
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <Wallet size={13} className="text-indigo-500" /> Savings
          </p>
          <p className="text-lg font-semibold text-indigo-600">−{totals.savings.toFixed(2)}</p>
        </div>
        <div className={`${cardClass} px-4 py-2`}>
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <Scale size={13} className="text-accent-400" /> Balance
          </p>
          <p className={`text-lg font-semibold ${totals.balance >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
            {totals.balance.toFixed(2)}
          </p>
        </div>
        <div className={`${cardClass} px-4 py-2`}>
          <p className="flex items-center gap-1.5 text-xs text-gray-400">
            <ShoppingBag size={13} className="text-sky-500" /> Planned
          </p>
          <p className="text-lg font-semibold text-gray-800">{totals.planned.toFixed(2)}</p>
        </div>
      </div>

      <section className={`mb-5 ${cardClass} px-4 py-4`}>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-700">Spending by category</h2>
          <p className="text-xs text-gray-500">
            Every logged expense in {formatMonth(month)}, grouped by category
          </p>
        </div>
        {spending.slices.length === 0 ? (
          <p className="rounded-lg border border-dashed border-hairline px-4 py-6 text-center text-sm text-gray-500">
            No expenses logged yet. Add an expense entry and the breakdown shows up here.
          </p>
        ) : (
          <SpendingDonut slices={spending.slices} total={spending.total} />
        )}
      </section>

      <section className="mb-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-gray-700">Monthly limits</h2>
          <div className="flex items-center gap-2">
            <button onClick={openCategoryManager} className={buttonSecondary}>
              <Pencil size={14} /> Categories
            </button>
            <button onClick={openBudgetManager} className={buttonSecondary}>
              <Plus size={14} /> Set limits
            </button>
          </div>
        </div>

        {budgetsError && <ErrorBanner message={budgetsError} />}
        {budgetsLoading && <Spinner />}
        {!budgetsLoading && (budgets?.length ?? 0) === 0 && (
          <p className="rounded-lg border border-dashed border-hairline px-4 py-3 text-sm text-gray-500">
            No limits yet. Set a monthly cap for a category like Food and you'll see what's left.
          </p>
        )}

        {(budgets?.length ?? 0) > 0 && (
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {budgets?.map((budget) => {
              const category = categoryById.get(budget.categoryId)
              const nearLimit = !budget.isOverBudget && budget.percentUsed >= 80
              const barColor = budget.isOverBudget
                ? 'bg-red-500'
                : nearLimit
                  ? 'bg-amber-400'
                  : 'bg-accent-500'
              return (
                <div
                  key={budget.id}
                  className={`${cardClass} px-4 py-3 ${
                    budget.isOverBudget ? 'border-red-500/40' : nearLimit ? 'border-amber-400/40' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <CategoryDot category={category} />
                    <span
                      className={`text-xs font-medium ${
                        budget.isOverBudget
                          ? 'text-red-400'
                          : nearLimit
                            ? 'text-amber-400'
                            : 'text-gray-500'
                      }`}
                    >
                      {budget.percentUsed.toFixed(0)}% used
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-lg font-semibold ${
                      budget.isOverBudget ? 'text-red-500' : 'text-gray-800'
                    }`}
                  >
                    {budget.isOverBudget
                      ? `${Math.abs(budget.remaining).toFixed(2)} over`
                      : `${budget.remaining.toFixed(2)} left`}
                  </p>
                  <p className="text-xs text-gray-500">
                    this month · {budget.spent.toFixed(2)} of {budget.monthlyLimit.toFixed(2)}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.min(budget.percentUsed, 100)}%` }}
                    />
                  </div>
                  {budget.isOverBudget ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-red-400">
                      <AlertTriangle size={13} /> Over your monthly limit
                    </p>
                  ) : nearLimit ? (
                    <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-400">
                      <AlertTriangle size={13} /> Almost at your limit
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {actionError && <ErrorBanner message={actionError} />}

      {tab === 'transactions' ? (
        <>
          {error && <ErrorBanner message={error} />}
          {loading && <Spinner />}
          {!loading && (entries?.length ?? 0) === 0 && (
            <EmptyState icon={Wallet} message={`No finance entries in ${formatMonth(month)}.`} />
          )}

          {entries?.map((entry) => (
            <div key={entry.id} className={`mb-2 flex items-center gap-3 ${cardClass} px-4 py-3`}>
              <div className="w-24 shrink-0">
                <p className="text-sm text-gray-500">{formatDate(entry.date)}</p>
              </div>
              <Badge text={entry.type} className={entryBadgeClasses(entry.type)} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-gray-800">{entry.description || '-'}</p>
                <CategoryDot category={categoryById.get(entry.categoryId)} />
              </div>
              <p className={`shrink-0 text-sm font-semibold ${entryAmountClasses(entry.type)}`}>
                {entry.type === 'Income' ? '+' : '−'}{entry.amount.toFixed(2)}
              </p>
              <div className="flex shrink-0 gap-0.5">
                <IconButton icon={Pencil} label="Edit entry" onClick={() => openEdit(entry)} />
                <IconButton icon={Trash2} label="Delete entry" tone="danger" onClick={() => remove(entry.id)} />
              </div>
            </div>
          ))}
        </>
      ) : (
        <>
          {plansError && <ErrorBanner message={plansError} />}
          {plansLoading && <Spinner />}
          {!plansLoading && (plans?.length ?? 0) === 0 && (
            <EmptyState
              icon={ShoppingBag}
              message="Nothing planned yet. Add something you want to buy later."
            />
          )}

          {plans?.map((plan) => (
            <div key={plan.id} className={`mb-2 flex items-center gap-3 ${cardClass} px-4 py-3`}>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-medium text-gray-800">{plan.name}</p>
                  <Badge text={plan.status} className={planStatusClasses(plan.status)} />
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <CategoryDot category={categoryById.get(plan.categoryId)} />
                  {plan.targetDate && (
                    <span className="text-xs text-gray-500">by {formatDate(plan.targetDate)}</span>
                  )}
                  {plan.notes && (
                    <span className="truncate text-xs text-gray-400">{plan.notes}</span>
                  )}
                </div>
              </div>
              <p className="shrink-0 text-sm font-semibold text-gray-800">
                {plan.estimatedCost.toFixed(2)}
              </p>
              <div className="flex shrink-0 gap-0.5">
                {plan.status === 'Planned' && (
                  <>
                    <IconButton
                      icon={Check}
                      label="Mark as bought (logs an expense)"
                      tone="success"
                      onClick={() => buyPlan(plan)}
                    />
                    <IconButton
                      icon={SkipForward}
                      label="Drop this plan"
                      tone="warning"
                      onClick={() => dropPlan(plan)}
                    />
                  </>
                )}
                <IconButton icon={Pencil} label="Edit planned purchase" onClick={() => openEditPlan(plan)} />
                <IconButton
                  icon={Trash2}
                  label="Delete planned purchase"
                  tone="danger"
                  onClick={() => removePlan(plan.id)}
                />
              </div>
            </div>
          ))}
        </>
      )}

      {(creating || editing) && (
        <Modal title={editing ? 'Edit entry' : 'New finance entry'} onClose={closeEntryModal}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              <select
                className={inputClass}
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as FinanceType })}
              >
                <option>Expense</option>
                <option>Income</option>
                <option>Savings</option>
              </select>
            </Field>
            <Field label="Amount">
              <input
                type="number"
                step="0.01"
                min="0.01"
                className={inputClass}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                autoFocus
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <input
                type="date"
                className={inputClass}
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </Field>
            <Field label="Category">
              <CategorySelect
                categories={financeCategories ?? []}
                value={form.categoryId}
                onChange={(id) => setForm({ ...form, categoryId: id })}
                allowAll={false}
              />
            </Field>
          </div>
          <Field label="Description">
            <input
              className={inputClass}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button className={buttonSecondary} onClick={closeEntryModal}>
              Cancel
            </button>
            <button className={buttonPrimary} onClick={save} disabled={saving || !form.amount || !form.categoryId}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </Modal>
      )}

      {savingsOpen && (
        <Modal title="Add to savings" onClose={() => setSavingsOpen(false)}>
          <p className="text-sm text-gray-500">
            Money moved into savings. It lowers your balance but is never counted as an expense.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount">
              <input
                type="number"
                step="0.01"
                min="0.01"
                className={inputClass}
                value={savingsForm.amount}
                onChange={(e) => setSavingsForm({ ...savingsForm, amount: e.target.value })}
                autoFocus
              />
            </Field>
            <Field label="Date">
              <input
                type="date"
                className={inputClass}
                value={savingsForm.date}
                onChange={(e) => setSavingsForm({ ...savingsForm, date: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Note (optional)">
            <input
              className={inputClass}
              value={savingsForm.description}
              onChange={(e) => setSavingsForm({ ...savingsForm, description: e.target.value })}
              placeholder="e.g. Monthly transfer to savings account"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button className={buttonSecondary} onClick={() => setSavingsOpen(false)}>
              Cancel
            </button>
            <button
              className={buttonPrimary}
              onClick={saveSavings}
              disabled={saving || !savingsForm.amount || !savingsForm.date}
            >
              {saving ? 'Saving…' : 'Log savings'}
            </button>
          </div>
        </Modal>
      )}

      {(creatingPlan || editingPlan) && (
        <Modal
          title={editingPlan ? 'Edit planned purchase' : 'New planned purchase'}
          onClose={closePlanModal}
        >
          <Field label="What do you want?">
            <input
              className={inputClass}
              value={planForm.name}
              onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
              placeholder="e.g. Noise-cancelling headphones"
              autoFocus
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Estimated cost">
              <input
                type="number"
                step="0.01"
                min="0.01"
                className={inputClass}
                value={planForm.estimatedCost}
                onChange={(e) => setPlanForm({ ...planForm, estimatedCost: e.target.value })}
              />
            </Field>
            <Field label="Target date (optional)">
              <input
                type="date"
                className={inputClass}
                value={planForm.targetDate}
                onChange={(e) => setPlanForm({ ...planForm, targetDate: e.target.value })}
              />
            </Field>
          </div>
          <Field label="Category">
            <CategorySelect
              categories={financeCategories ?? []}
              value={planForm.categoryId}
              onChange={(id) => setPlanForm({ ...planForm, categoryId: id })}
              allowAll={false}
            />
          </Field>
          <Field label="Notes (optional)">
            <input
              className={inputClass}
              value={planForm.notes}
              onChange={(e) => setPlanForm({ ...planForm, notes: e.target.value })}
              placeholder="Why you want it, where to buy it, alternatives…"
            />
          </Field>
          <div className="flex justify-end gap-2">
            <button className={buttonSecondary} onClick={closePlanModal}>
              Cancel
            </button>
            <button
              className={buttonPrimary}
              onClick={savePlan}
              disabled={saving || !planForm.name.trim() || !planForm.estimatedCost || !planForm.categoryId}
            >
              {saving ? 'Saving…' : 'Save plan'}
            </button>
          </div>
        </Modal>
      )}

      {managingBudgets && (
        <Modal title="Monthly limits" size="lg" onClose={() => setManagingBudgets(false)}>
          <p className="mb-3 text-sm text-gray-500">
            Set a cap for a category's expenses each month. Leave a field empty to remove its limit.
          </p>
          <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
            {(financeCategories ?? []).map((category) => {
              const budget = budgetByCategory.get(category.id)
              return (
                <div
                  key={category.id}
                  className="flex items-center gap-3 rounded-lg border border-hairline px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <CategoryDot category={category} />
                    {budget && (
                      <p className="mt-0.5 text-xs text-gray-500">
                        {budget.spent.toFixed(2)} spent this month
                      </p>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="No limit"
                    className={`${inputClass} w-32`}
                    value={budgetDrafts[category.id] ?? ''}
                    onChange={(e) =>
                      setBudgetDrafts((drafts) => ({ ...drafts, [category.id]: e.target.value }))
                    }
                  />
                  <button
                    className={buttonSecondary}
                    onClick={() => saveBudget(category.id)}
                    disabled={savingBudgetId === category.id}
                  >
                    {savingBudgetId === category.id ? 'Saving…' : 'Save'}
                  </button>
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex justify-end">
            <button className={buttonPrimary} onClick={() => setManagingBudgets(false)}>
              Done
            </button>
          </div>
        </Modal>
      )}

      {managingCategories && (
        <Modal title="Finance categories" size="lg" onClose={() => setManagingCategories(false)}>
          <p className="mb-3 text-sm text-gray-500">
            These subcategories are used only for finance — Food, Recharge, Rent, and so on. They are
            separate from your life categories.
          </p>

          {actionError && <ErrorBanner message={actionError} />}

          <div className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-dashed border-hairline px-3 py-2">
            <Field label="New category">
              <input
                className={inputClass}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Gifts"
              />
            </Field>
            <label className="flex items-center gap-2 pb-1.5 text-xs text-gray-500">
              Color
              <input
                type="color"
                value={newCategoryColor}
                onChange={(e) => setNewCategoryColor(e.target.value)}
                className="h-9 w-10 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
              />
            </label>
            <button
              className={buttonSecondary}
              onClick={addCategory}
              disabled={creatingCategory || !newCategoryName.trim()}
            >
              {creatingCategory ? 'Adding…' : 'Add'}
            </button>
          </div>

          <div className="max-h-[45vh] space-y-2 overflow-y-auto pr-1">
            {(financeCategories ?? []).map((category) => {
              const draft = categoryDrafts[category.id] ?? {
                name: category.name,
                color: category.color,
              }
              return (
                <div
                  key={category.id}
                  className="flex items-center gap-2 rounded-lg border border-hairline px-3 py-2"
                >
                  <input
                    type="color"
                    aria-label={`${category.name} color`}
                    value={draft.color}
                    onChange={(e) =>
                      setCategoryDrafts((drafts) => ({
                        ...drafts,
                        [category.id]: { ...draft, color: e.target.value },
                      }))
                    }
                    className="h-9 w-10 shrink-0 cursor-pointer rounded border border-hairline bg-transparent p-0.5"
                  />
                  <input
                    className={`${inputClass} flex-1`}
                    value={draft.name}
                    onChange={(e) =>
                      setCategoryDrafts((drafts) => ({
                        ...drafts,
                        [category.id]: { ...draft, name: e.target.value },
                      }))
                    }
                  />
                  <button
                    className={buttonSecondary}
                    onClick={() => saveCategory(category.id)}
                    disabled={savingCategoryId === category.id}
                  >
                    {savingCategoryId === category.id ? 'Saving…' : 'Save'}
                  </button>
                  <IconButton
                    icon={Trash2}
                    label="Delete category"
                    tone="danger"
                    onClick={() => removeCategory(category.id)}
                  />
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex justify-end">
            <button className={buttonPrimary} onClick={() => setManagingCategories(false)}>
              Done
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
