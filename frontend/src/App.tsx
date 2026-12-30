import React, { useCallback, useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import {
  fetchHealth,
  fetchDashboards,
  fetchModels,
  type HealthResponse,
  type ParserMode,
  type SemanticModelSummary,
} from './lib/api';
import { AegisticLogo } from './components/AegisticLogo';
import { LandingPage } from './components/LandingPage';
import { AuthPage } from './components/AuthPage';
import { Sidebar, type NavTab } from './components/Sidebar';
import { QueryWorkspace } from './components/QueryWorkspace';
import { PinnedDashboardView } from './components/PinnedDashboardView';
import { SharedDashboardView } from './components/SharedDashboardView';
import { MetricCatalogView } from './components/MetricCatalogView';
import { DataSourcesView } from './components/DataSourcesView';
import { AuditLogView } from './components/AuditLogView';
import { BenchmarkView } from './components/BenchmarkView';
import { BillingView } from './components/BillingView';
import { GuideView } from './components/GuideView';
import { SettingsView } from './components/SettingsView';
import { clearAuthSession } from './lib/studioApi';

interface RouteState {
  page: 'landing' | 'auth' | 'share' | 'app';
  authMode?: 'login' | 'signup';
  shareBoardId?: string;
  view: NavTab;
}

function parseLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path.startsWith('/share/')) {
    const boardId = decodeURIComponent(path.slice('/share/'.length)) || 'default';
    return {
      page: 'share',
      shareBoardId: boardId,
      view: 'dashboard',
    };
  }
  if (path === '/auth' || path === '/login' || path === '/signup') {
    return {
      page: 'auth',
      authMode: path === '/login' ? 'login' : 'signup',
      view: 'ask',
    };
  }
  if (path === '/app') {
    const params = new URLSearchParams(window.location.search);
    const rawView = params.get('view');
    if (rawView === 'dashboard') return { page: 'app', view: 'dashboard' };
    if (rawView === 'metrics' || rawView === 'catalog') {
      return { page: 'app', view: 'metrics' };
    }
    if (rawView === 'sources' || rawView === 'studio') {
      return { page: 'app', view: 'sources' };
    }
    if (rawView === 'audit') return { page: 'app', view: 'audit' };
    if (rawView === 'benchmark') return { page: 'app', view: 'benchmark' };
    if (rawView === 'billing') return { page: 'app', view: 'billing' };
    if (rawView === 'guide' || rawView === 'tutorial') {
      return { page: 'app', view: 'guide' };
    }
    if (rawView === 'settings') {
      return { page: 'app', view: 'settings' };
    }
    return { page: 'app', view: 'ask' };
  }
  return { page: 'landing', view: 'ask' };
}

export interface AuthUser {
  id?: string;
  name: string;
  email: string;
  workspace: string;
  role?: string;
  rls_region?: string | null;
  plan?: string;
}

function loadStoredUser(): AuthUser | null {
  try {
    const raw = window.localStorage.getItem('aegistic_user');
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (parsed && typeof parsed.name === 'string' && typeof parsed.email === 'string') {
      return {
        id: parsed.id,
        name: parsed.name,
        email: parsed.email,
        workspace: parsed.workspace || 'AegisticBI Workspace',
        role: parsed.role,
        rls_region: parsed.rls_region ?? null,
      };
    }
  } catch {
    // Ignore invalid storage
  }
  return null;
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => loadStoredUser());
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [queuedQuestion, setQueuedQuestion] = useState<string | null>(null);
  const [parserMode, setParserMode] = useState<ParserMode | ''>('');
  const [models, setModels] = useState<SemanticModelSummary[]>([]);
  const [activeModelName, setActiveModelName] = useState<string>('nusantara_commerce');
  const [selectedBoardId, setSelectedBoardId] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [visitedTabs, setVisitedTabs] = useState<Set<NavTab>>(
    () => new Set([route.view])
  );

  useEffect(() => {
    setVisitedTabs((prev) => {
      if (prev.has(route.view)) return prev;
      const next = new Set(prev);
      next.add(route.view);
      return next;
    });
  }, [route.view]);

  const navigate = useCallback((targetPath: string) => {
    const normalized = targetPath.startsWith('/') ? targetPath : `/${targetPath}`;
    if (`${window.location.pathname}${window.location.search}` !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setRoute(parseLocation());
    setMobileNavOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseLocation());
      setMobileNavOpen(false);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const loadHealth = useCallback(async () => {
    setHealthLoading(true);
    setHealthError(null);
    try {
      const data = await fetchHealth();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setHealthError(
        err instanceof Error ? err.message : 'Unable to connect to backend.'
      );
    } finally {
      setHealthLoading(false);
    }
  }, []);

  const loadPinnedCount = useCallback(async () => {
    try {
      const data = await fetchDashboards();
      setPinnedCount(data.cards.length);
    } catch {
      // Handled via sidebar health indicator
    }
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const data = await fetchModels();
      setModels(data.models);
      if (
        data.models.length > 0 &&
        !data.models.some((m) => m.model_name === activeModelName)
      ) {
        setActiveModelName(data.default_model || data.models[0].model_name);
      }
    } catch {
      // Handled via sidebar health indicator
    }
  }, [activeModelName]);

  useEffect(() => {
    if (route.page === 'app' && currentUser) {
      void loadHealth();
      void loadPinnedCount();
      void loadModels();
    }
  }, [route.page, currentUser, loadHealth, loadPinnedCount, loadModels]);

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      const target = tab === 'ask' ? '/app' : `/app?view=${tab}`;
      navigate(target);
    },
    [navigate]
  );

  const handleAskQuestion = useCallback(
    (q: string) => {
      navigate('/app');
      if (q.trim()) {
        setQueuedQuestion(q);
      }
    },
    [navigate]
  );

  const handleExternalQuestionConsumed = useCallback(() => {
    setQueuedQuestion(null);
  }, []);

  const handleSignOut = useCallback(() => {
    clearAuthSession();
    setCurrentUser(null);
    navigate('/auth');
  }, [navigate]);

  if (route.page === 'share') {
    return (
      <SharedDashboardView
        boardId={route.shareBoardId || 'default'}
        onNavigate={navigate}
      />
    );
  }

  if (route.page === 'auth') {
    return (
      <AuthPage
        initialMode={route.authMode ?? 'signup'}
        onNavigate={navigate}
        onAuthenticated={(user) => {
          setCurrentUser(user);
        }}
      />
    );
  }

  if (route.page === 'landing') {
    return (
      <LandingPage
        onNavigate={navigate}
        onLaunchQuestion={handleAskQuestion}
      />
    );
  }

  if (route.page === 'app' && !currentUser) {
    return (
      <AuthPage
        initialMode="login"
        onNavigate={navigate}
        onAuthenticated={(user) => {
          setCurrentUser(user);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#08090A] text-[#F7F8F8]">
      {/* Mobile Top Bar (< lg) */}
      <div className="lg:hidden sticky top-0 z-30 h-[56px] px-4 bg-[#08090A]/95 backdrop-blur-md border-b border-white/[0.08] flex items-center justify-between gap-3">
        <AegisticLogo onClick={() => navigate('/')} size="sm" variant="dark" />
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          aria-label="Open workspace navigation"
          className="inline-flex items-center gap-2 px-3 py-1.5 rounded-md bg-[#141518] border border-white/[0.1] text-[13px] font-medium text-[#F7F8F8]"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </div>

      <Sidebar
        activeTab={route.view}
        onSelectTab={handleSelectTab}
        onNavigateHome={() => navigate('/')}
        currentUser={currentUser}
        onSignOut={handleSignOut}
        health={health}
        healthLoading={healthLoading}
        healthError={healthError}
        onRefreshHealth={() => void loadHealth()}
        pinnedCount={pinnedCount}
        parserMode={parserMode}
        onParserModeChange={setParserMode}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <main className="flex-1 min-w-0 flex flex-col">
        {visitedTabs.has('ask') && (
          <div className={route.view === 'ask' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <QueryWorkspace
              externalQuestion={queuedQuestion}
              onExternalQuestionConsumed={handleExternalQuestionConsumed}
              onCardPinned={() => void loadPinnedCount()}
              onNavigateDashboard={() => handleSelectTab('dashboard')}
              parserMode={parserMode}
              models={models}
              activeModelName={activeModelName}
              onSelectModel={setActiveModelName}
            />
          </div>
        )}

        {visitedTabs.has('dashboard') && (
          <div className={route.view === 'dashboard' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <PinnedDashboardView
              onCardsChanged={setPinnedCount}
              onAskQuestion={handleAskQuestion}
              models={models}
              activeModelName={activeModelName}
              initialBoardId={selectedBoardId}
            />
          </div>
        )}

        {visitedTabs.has('metrics') && (
          <div className={route.view === 'metrics' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <MetricCatalogView
              onAskMetric={handleAskQuestion}
              models={models}
              activeModelName={activeModelName}
              onSelectModel={setActiveModelName}
            />
          </div>
        )}

        {visitedTabs.has('sources') && (
          <div className={route.view === 'sources' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <DataSourcesView
              activeModelName={activeModelName}
              onSelectModelAndQuery={(modelName, starterQ) => {
                setActiveModelName(modelName);
                if (starterQ) setQueuedQuestion(starterQ);
                handleSelectTab('ask');
              }}
              onModelsChanged={() => void loadModels()}
              onOpenGeneratedBoard={(boardId) => {
                setSelectedBoardId(boardId);
                void loadPinnedCount();
                navigate('/app?view=dashboard');
              }}
            />
          </div>
        )}

        {visitedTabs.has('audit') && (
          <div className={route.view === 'audit' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <AuditLogView />
          </div>
        )}

        {visitedTabs.has('benchmark') && (
          <div className={route.view === 'benchmark' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <BenchmarkView />
          </div>
        )}

        {visitedTabs.has('billing') && (
          <div className={route.view === 'billing' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <BillingView />
          </div>
        )}

        {visitedTabs.has('guide') && (
          <div className={route.view === 'guide' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <GuideView
              onSelectTab={handleSelectTab}
              onAskQuestion={handleAskQuestion}
            />
          </div>
        )}

        {visitedTabs.has('settings') && (
          <div className={route.view === 'settings' ? 'flex-1 flex flex-col min-w-0' : 'hidden'}>
            <SettingsView
              currentUser={currentUser}
              onUpdateUser={setCurrentUser}
              onSignOut={handleSignOut}
              parserMode={parserMode}
              onParserModeChange={setParserMode}
              models={models}
              activeModelName={activeModelName}
              onSelectModel={setActiveModelName}
              onNavigateTab={(tab) => handleSelectTab(tab)}
            />
          </div>
        )}
      </main>
    </div>
  );
};

export default App;
