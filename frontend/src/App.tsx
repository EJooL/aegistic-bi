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
import { Sidebar, type NavTab } from './components/Sidebar';
import { QueryWorkspace } from './components/QueryWorkspace';
import { PinnedDashboardView } from './components/PinnedDashboardView';
import { MetricCatalogView } from './components/MetricCatalogView';
import { DataSourcesView } from './components/DataSourcesView';
import { BenchmarkView } from './components/BenchmarkView';

interface RouteState {
  page: 'landing' | 'app';
  view: NavTab;
}

function parseLocation(): RouteState {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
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
    if (rawView === 'benchmark') return { page: 'app', view: 'benchmark' };
    return { page: 'app', view: 'ask' };
  }
  return { page: 'landing', view: 'ask' };
}

export const App: React.FC = () => {
  const [route, setRoute] = useState<RouteState>(() => parseLocation());
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [healthLoading, setHealthLoading] = useState(true);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [pinnedCount, setPinnedCount] = useState(0);
  const [queuedQuestion, setQueuedQuestion] = useState<string | null>(null);
  const [parserMode, setParserMode] = useState<ParserMode | ''>('');
  const [models, setModels] = useState<SemanticModelSummary[]>([]);
  const [activeModelName, setActiveModelName] = useState<string>('nusantara_commerce');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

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
    if (route.page === 'app') {
      void loadHealth();
      void loadPinnedCount();
      void loadModels();
    }
  }, [route.page, loadHealth, loadPinnedCount, loadModels]);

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

  if (route.page === 'landing') {
    return (
      <LandingPage
        onNavigate={navigate}
        onLaunchQuestion={handleAskQuestion}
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
        {route.view === 'ask' && (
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
        )}

        {route.view === 'dashboard' && (
          <PinnedDashboardView
            onCardsChanged={setPinnedCount}
            onAskQuestion={handleAskQuestion}
          />
        )}

        {route.view === 'metrics' && (
          <MetricCatalogView
            onAskMetric={handleAskQuestion}
            models={models}
            activeModelName={activeModelName}
            onSelectModel={setActiveModelName}
          />
        )}

        {route.view === 'sources' && (
          <DataSourcesView
            activeModelName={activeModelName}
            onSelectModelAndQuery={(modelName, starterQ) => {
              setActiveModelName(modelName);
              if (starterQ) setQueuedQuestion(starterQ);
              handleSelectTab('ask');
            }}
            onModelsChanged={() => void loadModels()}
          />
        )}

        {route.view === 'benchmark' && <BenchmarkView />}
      </main>
    </div>
  );
};

export default App;
