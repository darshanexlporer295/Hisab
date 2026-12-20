import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  LogOut,
  Menu,
  Pencil,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  useGroupDetail,
  useOverallBalances,
  useUserGroups,
} from '../hooks/useFirestoreData';
import { computeGroupSummary } from '../lib/balances';
import { buildGroupLedgerCsv, triggerCsvDownload } from '../lib/csv';
import {
  getGroupCategoryLabel,
  getInitials,
  slugifyFilename,
} from '../lib/format';
import { formatPaiseToInr } from '../lib/paise';
import { DebtTransfer, Expense, Group } from '../types/models';
import { OverviewTab } from './OverviewTab';
import { ExpensesTab } from './ExpensesTab';
import { BalancesTab } from './BalancesTab';
import { ActivityTab } from './ActivityTab';
import { GroupModal } from './GroupModal';
import { MembersModal } from './MembersModal';
import { ExpenseModal } from './ExpenseModal';
import { SettlementModal } from './SettlementModal';

type WorkspaceTab = 'overview' | 'expenses' | 'balances' | 'activity';

const NAV_TABS: Array<{ id: WorkspaceTab; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'balances', label: 'Balances' },
  { id: 'activity', label: 'Activity' },
];

export function Workspace() {
  const { user, authReady, logout } = useAuth();
  const uid = user?.uid;

  const {
    groups,
    confirmedGroupIds,
    loading: groupsLoading,
    error: groupsError,
  } = useUserGroups(uid, authReady);

  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Modals
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [groupModalTab, setGroupModalTab] = useState<'create' | 'join'>('create');
  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  const [membersModalOpen, setMembersModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [settlementModalOpen, setSettlementModalOpen] = useState(false);
  const [suggestedTransfer, setSuggestedTransfer] = useState<DebtTransfer | null>(null);

  const [csvMessage, setCsvMessage] = useState<string | null>(null);
  const [balanceRefreshToken, setBalanceRefreshToken] = useState(0);

  // Auto-open join modal if URL contains ?join=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('join');
    if (code && code.trim()) {
      setInitialJoinCode(code.trim().toUpperCase());
      setGroupModalTab('join');
      setEditingGroup(null);
      setGroupModalOpen(true);
      params.delete('join');
      const nextUrl = `${window.location.pathname}${
        params.toString() ? `?${params.toString()}` : ''
      }`;
      window.history.replaceState({}, '', nextUrl);
    }
  }, []);

  // Keep selected group synced with user's available groups
  useEffect(() => {
    if (groupsLoading) return;
    if (groups.length === 0) {
      setSelectedGroupId(null);
      return;
    }
    if (!selectedGroupId || !groups.some((g) => g.id === selectedGroupId)) {
      const saved = window.localStorage.getItem('hisab_selected_group');
      if (saved && groups.some((g) => g.id === saved)) {
        setSelectedGroupId(saved);
      } else {
        setSelectedGroupId(groups[0].id);
      }
    }
  }, [groups, groupsLoading, selectedGroupId]);

  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId]
  );

  const activeGroupConfirmed = Boolean(
    activeGroup && confirmedGroupIds.includes(activeGroup.id)
  );

  const {
    members,
    expenses,
    settlements,
    activities,
    loading: detailLoading,
    error: detailError,
  } = useGroupDetail(activeGroup?.id ?? null, uid, authReady, activeGroupConfirmed);

  const summary = useMemo(
    () =>
      computeGroupSummary(members, expenses, settlements, uid ?? ''),
    [members, expenses, settlements, uid]
  );

  // Trigger lightweight overall balance refresh when active group's records change
  useEffect(() => {
    setBalanceRefreshToken((t) => t + 1);
  }, [confirmedGroupIds.length]);

  const overall = useOverallBalances(
    groups,
    confirmedGroupIds,
    uid,
    authReady,
    activeGroup?.id ?? null,
    activeGroup && !detailLoading ? summary.currentUserNetPaise : null,
    balanceRefreshToken
  );

  const selectGroup = (groupId: string) => {
    setSelectedGroupId(groupId);
    window.localStorage.setItem('hisab_selected_group', groupId);
    setDrawerOpen(false);
    setCsvMessage(null);
  };

  const openCreateGroup = () => {
    setEditingGroup(null);
    setGroupModalTab('create');
    setInitialJoinCode('');
    setGroupModalOpen(true);
    setDrawerOpen(false);
  };

  const openJoinGroup = () => {
    setEditingGroup(null);
    setGroupModalTab('join');
    setInitialJoinCode('');
    setGroupModalOpen(true);
    setDrawerOpen(false);
  };

  const openEditGroup = () => {
    if (!activeGroup) return;
    setEditingGroup(activeGroup);
    setGroupModalTab('create');
    setGroupModalOpen(true);
  };

  const openAddExpense = () => {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  };

  const openEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setExpenseModalOpen(true);
  };

  const openSettleTransfer = (transfer: DebtTransfer) => {
    setSuggestedTransfer(transfer);
    setSettlementModalOpen(true);
  };

  const openCustomSettlement = () => {
    setSuggestedTransfer(null);
    setSettlementModalOpen(true);
  };

  const handleExportCsv = () => {
    if (!activeGroup) return;
    const csv = buildGroupLedgerCsv({
      group: activeGroup,
      members,
      expenses,
      settlements,
    });
    const filename = `${slugifyFilename(activeGroup.name)}-ledger.csv`;
    triggerCsvDownload(filename, csv);
    setCsvMessage(`Exported ${filename}`);
    setTimeout(() => setCsvMessage(null), 3500);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      {/* Overall net balance across groups */}
      <div className="p-5 border-b border-slate-900/[0.06]">
        <p className="text-xs font-medium text-slate-500">Overall net balance</p>
        <p
          className={`mt-1 text-2xl font-semibold font-mono tabular-nums tracking-tight ${
            overall.totalNetPaise > 0
              ? 'text-[#047857]'
              : overall.totalNetPaise < 0
              ? 'text-[#B84438]'
              : 'text-slate-900'
          }`}
        >
          {overall.totalNetPaise === 0
            ? formatPaiseToInr(0)
            : formatPaiseToInr(overall.totalNetPaise, { showSign: true })}
        </p>
        <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
          {overall.loading
            ? 'Updating...'
            : overall.totalNetPaise > 0
            ? `Owed ${formatPaiseToInr(overall.totalOwedToYouPaise)} · Owe ${formatPaiseToInr(overall.totalYouOwePaise)}`
            : overall.totalNetPaise < 0
            ? `Owe ${formatPaiseToInr(overall.totalYouOwePaise)} · Owed ${formatPaiseToInr(overall.totalOwedToYouPaise)}`
            : 'Settled across all groups'}
        </p>
      </div>

      {/* Groups list */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="flex items-center justify-between px-2 mb-2">
          <span className="text-xs font-semibold text-slate-500">Groups</span>
          <button
            type="button"
            onClick={openCreateGroup}
            aria-label="Create new group"
            className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.05] transition-colors"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>

        {groupsLoading ? (
          <div className="space-y-2 px-1">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-12 rounded-xl bg-slate-900/[0.05] animate-pulse"
              />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <p className="px-2 py-4 text-xs text-slate-500 leading-relaxed">
            No groups yet. Create one for your flat, trip, or groceries.
          </p>
        ) : (
          <ul className="space-y-1">
            {groups.map((g) => {
              const active = g.id === activeGroup?.id;
              const net = overall.byGroupNetPaise[g.id] ?? 0;
              return (
                <li key={g.id}>
                  <button
                    type="button"
                    onClick={() => selectGroup(g.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors flex items-center justify-between gap-2 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-700 hover:bg-slate-900/[0.04]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{g.name}</p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {getGroupCategoryLabel(g.category)}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono tabular-nums font-medium shrink-0 ${
                        net > 0
                          ? 'text-[#047857]'
                          : net < 0
                          ? 'text-[#B84438]'
                          : 'text-slate-400'
                      }`}
                    >
                      {net === 0 ? '₹0' : formatPaiseToInr(net, { showSign: true, hideZeroDecimals: true })}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 pt-4 border-t border-slate-900/[0.06] space-y-1.5 px-1">
          <button
            type="button"
            onClick={openCreateGroup}
            className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-900/[0.05] transition-colors"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>New group</span>
          </button>
          <button
            type="button"
            onClick={openJoinGroup}
            className="w-full inline-flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-900/[0.05] transition-colors"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>Join with code</span>
          </button>
        </div>
      </div>

      {/* User profile & sign out */}
      {user && (
        <div className="p-4 border-t border-slate-900/[0.06] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName ?? 'User avatar'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0 border border-white"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-900 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {getInitials(user.displayName || user.email || 'U')}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">
                {user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            aria-label="Sign out"
            title="Sign out"
            className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.05] transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );

  if (!user) return null;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Sticky Frosted Header — strict 3-zone contract */}
      <header className="glass-header sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open groups menu"
              className="lg:hidden p-2 -ml-2 rounded-xl text-slate-600 hover:text-slate-900 hover:bg-slate-900/[0.05] transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
              Hisab
            </span>
          </div>

          {activeGroup && (
            <nav
              aria-label="Group sections"
              className="hidden md:flex items-center gap-6 h-full"
            >
              {NAV_TABS.map((tab) => {
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`h-full relative inline-flex items-center text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'text-slate-900'
                        : 'text-slate-500 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-900 rounded-full"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <button
            type="button"
            onClick={activeGroup ? openAddExpense : openCreateGroup}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{activeGroup ? 'Add expense' : 'New group'}</span>
          </button>
        </div>
      </header>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/25 backdrop-blur-[2px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-80 max-w-[85vw] h-full glass-sheet flex flex-col">
            <div className="flex items-center justify-between px-5 h-16 border-b border-slate-900/[0.06]">
              <span className="text-lg font-bold tracking-tight text-slate-900">Hisab</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close groups menu"
                className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.05]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-hidden">{sidebarContent}</div>
          </aside>
        </div>
      )}

      {/* Main layout shell */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto flex">
        {/* Desktop persistent sidebar */}
        <aside className="hidden lg:block w-72 shrink-0 border-r border-slate-900/[0.06] bg-white/35 backdrop-blur-sm">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{sidebarContent}</div>
        </aside>

        {/* Workspace main content */}
        <main className="flex-1 min-w-0 px-4 sm:px-8 py-6 sm:py-8">
          {(groupsError || detailError) && (
            <div
              role="alert"
              className="mb-6 rounded-xl bg-[#FEF2F0] border border-[#B84438]/20 px-4 py-3 text-sm text-[#99352A]"
            >
              {groupsError || detailError}
            </div>
          )}

          {groupsLoading ? (
            <div className="space-y-6">
              <div className="h-16 rounded-2xl bg-white/50 animate-pulse" />
              <div className="h-32 rounded-2xl bg-white/50 animate-pulse" />
              <div className="h-64 rounded-2xl bg-white/50 animate-pulse" />
            </div>
          ) : !activeGroup ? (
            /* Clean empty state when user has no groups yet */
            <div className="max-w-lg mx-auto py-16 text-center glass-panel rounded-2xl p-8 sm:p-10">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Welcome to Hisab
              </h1>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">
                Create a group for your flat, weekend trip, or shared groceries—or join an existing group using your flatmate&apos;s invite code.
              </p>
              <div className="mt-7 flex flex-col sm:flex-row items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={openCreateGroup}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-slate-900 text-white text-sm font-medium hover:bg-slate-800 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Create your first group
                </button>
                <button
                  type="button"
                  onClick={openJoinGroup}
                  className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white border border-slate-200 text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  Join with invite code
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Group Title & Toolbar */}
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="min-w-0">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 truncate">
                    {activeGroup.name}
                  </h1>
                  <p className="mt-1 text-sm text-slate-500">
                    {getGroupCategoryLabel(activeGroup.category)}
                    <span aria-hidden="true"> · </span>
                    {members.length} {members.length === 1 ? 'member' : 'members'}
                    <span aria-hidden="true"> · </span>
                    INR (₹)
                    {activeGroup.description && (
                      <>
                        <span aria-hidden="true"> · </span>
                        {activeGroup.description}
                      </>
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {csvMessage && (
                    <span className="text-xs font-medium text-[#047857] mr-1">
                      {csvMessage}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setMembersModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <Users className="w-3.5 h-3.5" />
                    Members
                  </button>
                  <button
                    type="button"
                    onClick={openEditGroup}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/80 border border-slate-200/90 text-xs font-medium text-slate-700 hover:bg-white hover:text-slate-900 transition-colors whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              {/* Mobile segmented tab bar (non-sticky so mobile chrome stays compact) */}
              <div className="md:hidden flex items-center gap-1 p-1 rounded-xl bg-slate-900/[0.05] overflow-x-auto">
                {NAV_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex-1 py-2 px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      activeTab === tab.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Active Tab Content */}
              {detailLoading ? (
                <div className="space-y-6">
                  <div className="h-32 rounded-2xl bg-white/50 animate-pulse" />
                  <div className="h-64 rounded-2xl bg-white/50 animate-pulse" />
                </div>
              ) : activeTab === 'overview' ? (
                <OverviewTab
                  members={members}
                  expenses={expenses}
                  balances={summary.balances}
                  transfers={summary.transfers}
                  totalSpentPaise={summary.totalSpentPaise}
                  currentUserNetPaise={summary.currentUserNetPaise}
                  currentUserSharePaise={summary.currentUserSharePaise}
                  currentUserMemberId={summary.currentUserMemberId}
                  onAddExpense={openAddExpense}
                  onEditExpense={openEditExpense}
                  onSettleTransfer={openSettleTransfer}
                  onOpenSettlement={openCustomSettlement}
                  onNavigateTab={setActiveTab}
                />
              ) : activeTab === 'expenses' ? (
                <ExpensesTab
                  members={members}
                  expenses={expenses}
                  currentUserMemberId={summary.currentUserMemberId}
                  onAddExpense={openAddExpense}
                  onEditExpense={openEditExpense}
                />
              ) : activeTab === 'balances' ? (
                <BalancesTab
                  members={members}
                  balances={summary.balances}
                  transfers={summary.transfers}
                  settlements={settlements}
                  user={user}
                  onSettleTransfer={openSettleTransfer}
                  onOpenSettlement={openCustomSettlement}
                />
              ) : (
                <ActivityTab activities={activities} />
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modals */}
      <GroupModal
        open={groupModalOpen}
        onClose={() => setGroupModalOpen(false)}
        user={user}
        editingGroup={editingGroup}
        initialTab={groupModalTab}
        initialJoinCode={initialJoinCode}
        onSuccess={(gid) => {
          selectGroup(gid);
          setBalanceRefreshToken((t) => t + 1);
        }}
      />

      {activeGroup && (
        <>
          <MembersModal
            open={membersModalOpen}
            onClose={() => setMembersModalOpen(false)}
            group={activeGroup}
            members={members}
            expenses={expenses}
            settlements={settlements}
            user={user}
          />
          <ExpenseModal
            open={expenseModalOpen}
            onClose={() => setExpenseModalOpen(false)}
            groupId={activeGroup.id}
            members={members}
            user={user}
            currentUserMemberId={summary.currentUserMemberId}
            editingExpense={editingExpense}
          />
          <SettlementModal
            open={settlementModalOpen}
            onClose={() => setSettlementModalOpen(false)}
            groupId={activeGroup.id}
            members={members}
            user={user}
            suggestedTransfer={suggestedTransfer}
          />
        </>
      )}
    </div>
  );
}
