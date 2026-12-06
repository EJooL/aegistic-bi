import React, { useCallback, useEffect, useState } from 'react';
import {
  Database,
  Upload,
  FileCode2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ArrowRight,
  Loader2,
  Server,
} from 'lucide-react';
import {
  fetchSources,
  uploadDataSource,
  testPostgresSource,
  createPostgresSource,
  deleteDataSource,
  fetchModels,
  fetchModelDetail,
  validateModelYaml,
  saveModelYaml,
  deleteSemanticModel,
  type DataSourceItem,
  type PostgresTestResponse,
  type SemanticModelSummary,
  type UploadDataResponse,
  type ValidateYamlResponse,
} from '../lib/api';

interface DataSourcesViewProps {
  activeModelName: string;
  onSelectModelAndQuery: (modelName: string, starterQuestion?: string) => void;
  onModelsChanged: () => void;
}

type StudioTab = 'sources' | 'studio';

export const DataSourcesView: React.FC<DataSourcesViewProps> = ({
  activeModelName,
  onSelectModelAndQuery,
  onModelsChanged,
}) => {
  const [tab, setTab] = useState<StudioTab>('sources');

  // Sources state
  const [sources, setSources] = useState<DataSourceItem[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [sourcesError, setSourcesError] = useState<string | null>(null);

  // CSV/Parquet Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploadSourceName, setUploadSourceName] = useState('');
  const [uploadTableName, setUploadTableName] = useState('');
  const [autoGenerateModel, setAutoGenerateModel] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState<UploadDataResponse | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // PostgreSQL Connector state
  const [pgName, setPgName] = useState('');
  const [pgHost, setPgHost] = useState('localhost');
  const [pgPort, setPgPort] = useState('5432');
  const [pgDatabase, setPgDatabase] = useState('');
  const [pgSchema, setPgSchema] = useState('public');
  const [pgUsername, setPgUsername] = useState('');
  const [pgPassword, setPgPassword] = useState('');
  const [pgTesting, setPgTesting] = useState(false);
  const [pgSaving, setPgSaving] = useState(false);
  const [pgTestResult, setPgTestResult] = useState<PostgresTestResponse | null>(null);
  const [pgError, setPgError] = useState<string | null>(null);

  // Semantic Studio state
  const [models, setModels] = useState<SemanticModelSummary[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>(activeModelName);
  const [yamlContent, setYamlContent] = useState('');
  const [studioLoading, setStudioLoading] = useState(false);
  const [validationResult, setValidationResult] = useState<ValidateYamlResponse | null>(null);
  const [studioMessage, setStudioMessage] = useState<string | null>(null);
  const [studioError, setStudioError] = useState<string | null>(null);
  const [savingModel, setSavingModel] = useState(false);

  const loadSources = useCallback(async () => {
    setSourcesLoading(true);
    setSourcesError(null);
    try {
      const data = await fetchSources();
      setSources(data.sources);
    } catch (err) {
      setSourcesError(err instanceof Error ? err.message : 'Failed to load sources.');
    } finally {
      setSourcesLoading(false);
    }
  }, []);

  const loadModels = useCallback(async () => {
    try {
      const data = await fetchModels();
      setModels(data.models);
    } catch {
      // handled gracefully
    }
  }, []);

  const loadModelYaml = useCallback(async (modelName: string) => {
    setStudioLoading(true);
    setStudioError(null);
    setValidationResult(null);
    setStudioMessage(null);
    try {
      const detail = await fetchModelDetail(modelName);
      setSelectedModel(detail.summary.model_name);
      setYamlContent(detail.yaml_content);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to load model YAML.');
    } finally {
      setStudioLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSources();
    void loadModels();
    void loadModelYaml(activeModelName);
  }, [loadSources, loadModels, loadModelYaml, activeModelName]);

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setUploading(true);
    setUploadError(null);
    setUploadResult(null);
    try {
      const res = await uploadDataSource(selectedFile, {
        sourceName: uploadSourceName.trim() || undefined,
        tableName: uploadTableName.trim() || undefined,
        autoGenerateModel,
      });
      setUploadResult(res);
      setSelectedFile(null);
      setUploadSourceName('');
      setUploadTableName('');
      await loadSources();
      await loadModels();
      onModelsChanged();
      if (res.generated_model_name) {
        await loadModelYaml(res.generated_model_name);
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleTestPostgres = async () => {
    setPgTesting(true);
    setPgTestResult(null);
    setPgError(null);
    try {
      const res = await testPostgresSource({
        host: pgHost.trim(),
        port: Number(pgPort) || 5432,
        database: pgDatabase.trim(),
        username: pgUsername.trim(),
        password: pgPassword,
        schema_name: pgSchema.trim() || 'public',
      });
      setPgTestResult(res);
    } catch (err) {
      setPgError(err instanceof Error ? err.message : 'Connection test failed.');
    } finally {
      setPgTesting(false);
    }
  };

  const handleSavePostgres = async (e: React.FormEvent) => {
    e.preventDefault();
    setPgSaving(true);
    setPgError(null);
    try {
      await createPostgresSource({
        name: pgName.trim() || `${pgDatabase.trim()} (PostgreSQL)`,
        host: pgHost.trim(),
        port: Number(pgPort) || 5432,
        database: pgDatabase.trim(),
        username: pgUsername.trim(),
        password: pgPassword,
        schema_name: pgSchema.trim() || 'public',
      });
      setPgName('');
      setPgPassword('');
      setPgTestResult(null);
      await loadSources();
    } catch (err) {
      setPgError(err instanceof Error ? err.message : 'Failed to save PostgreSQL source.');
    } finally {
      setPgSaving(false);
    }
  };

  const handleDeleteSource = async (sourceId: string) => {
    try {
      await deleteDataSource(sourceId);
      await loadSources();
    } catch (err) {
      setSourcesError(err instanceof Error ? err.message : 'Failed to delete source.');
    }
  };

  const handleValidateYaml = async () => {
    setValidationResult(null);
    setStudioMessage(null);
    setStudioError(null);
    try {
      const res = await validateModelYaml(yamlContent);
      setValidationResult(res);
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Validation failed.');
    }
  };

  const handleSaveModel = async () => {
    setSavingModel(true);
    setStudioMessage(null);
    setStudioError(null);
    try {
      const summary = await saveModelYaml(yamlContent, true);
      setStudioMessage(
        `Saved "${summary.display_name}" (${summary.metrics_count} metrics, ${summary.dimensions_count} dimensions).`
      );
      setSelectedModel(summary.model_name);
      await loadModels();
      onModelsChanged();
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to save YAML.');
    } finally {
      setSavingModel(false);
    }
  };

  const handleDeleteModel = async (modelName: string) => {
    setStudioError(null);
    try {
      await deleteSemanticModel(modelName);
      await loadModels();
      onModelsChanged();
      await loadModelYaml('nusantara_commerce');
    } catch (err) {
      setStudioError(err instanceof Error ? err.message : 'Failed to delete model.');
    }
  };

  return (
    <div className="flex-1 min-w-0 min-h-screen bg-[#FFFFFF] flex flex-col">
      {/* Header */}
      <header className="sticky top-[62px] lg:top-0 z-10 bg-[#FFFFFF] border-b-[1.5px] border-[#09090B] px-5 sm:px-8 h-[70px] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <h1 className="font-display text-[21px] font-bold text-[#09090B] leading-tight shrink-0">
            Data & Semantic Studio
          </h1>
          <span className="hidden sm:inline px-2.5 py-0.5 bg-[#F7F8FA] border border-[#09090B] text-[12px] font-bold text-[#09090B]">
            {sources.length} Sources · {models.length} Models
          </span>
        </div>

        {/* Segmented Tab Switcher */}
        <div className="inline-flex border-[1.5px] border-[#09090B] bg-[#FFFFFF]">
          <button
            type="button"
            onClick={() => setTab('sources')}
            className={`px-3.5 py-1.5 text-[13px] font-bold transition-colors ${
              tab === 'sources'
                ? 'bg-[#09090B] text-[#FFFFFF]'
                : 'bg-[#FFFFFF] text-[#09090B] hover:bg-[#F7F8FA]'
            }`}
          >
            Data Sources (BYO)
          </button>
          <button
            type="button"
            onClick={() => setTab('studio')}
            className={`px-3.5 py-1.5 text-[13px] font-bold border-l-[1.5px] border-[#09090B] transition-colors ${
              tab === 'studio'
                ? 'bg-[#09090B] text-[#FFFFFF]'
                : 'bg-[#FFFFFF] text-[#09090B] hover:bg-[#F7F8FA]'
            }`}
          >
            Semantic Studio (YAML)
          </button>
        </div>
      </header>

      <div className="flex-1 px-5 sm:px-8 py-6 max-w-[1400px] w-full mx-auto space-y-8">
        {tab === 'sources' ? (
          <>
            {/* Two-column ingestion cards: CSV/Parquet Upload + PostgreSQL */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Upload CSV / Parquet */}
              <form
                onSubmit={handleUploadSubmit}
                className="border-2 border-[#09090B] bg-[#FFFFFF] p-5 space-y-4 shadow-[4px_4px_0px_#09090B]"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div className="flex items-center gap-2">
                    <Upload className="w-4 h-4 text-[#FF0F5B]" />
                    <h2 className="font-display text-[16px] font-bold text-[#09090B]">
                      Upload CSV or Parquet
                    </h2>
                  </div>
                  <span className="px-2 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[11px] font-bold text-[#09090B]">
                    DuckDB Gold
                  </span>
                </div>

                <p className="text-[13px] text-[#4B5563]">
                  Ingests any `.csv` or `.parquet` file into an isolated DuckDB `gold.*` schema and optionally generates a ready-to-query Semantic Model YAML.
                </p>

                <div>
                  <label className="block text-[12px] font-bold text-[#09090B] mb-1.5">
                    Dataset File (.csv, .parquet)
                  </label>
                  <input
                    type="file"
                    accept=".csv,.parquet"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
                    className="block w-full text-[13px] text-[#09090B] border-[1.5px] border-[#09090B] bg-[#F7F8FA] p-2 cursor-pointer"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Display Name (optional)
                    </label>
                    <input
                      type="text"
                      value={uploadSourceName}
                      onChange={(e) => setUploadSourceName(e.target.value)}
                      placeholder="e.g. Q4 SaaS Revenue"
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Gold Table Name (optional)
                    </label>
                    <input
                      type="text"
                      value={uploadTableName}
                      onChange={(e) => setUploadTableName(e.target.value)}
                      placeholder="e.g. saas_revenue"
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2 text-[13px] font-medium text-[#09090B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoGenerateModel}
                    onChange={(e) => setAutoGenerateModel(e.target.checked)}
                    className="w-4 h-4 accent-[#FF0F5B]"
                  />
                  Auto-generate governed Semantic Model YAML from schema
                </label>

                {uploadError && (
                  <div className="p-3 bg-[#09090B] text-[#FFFFFF] text-[13px] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#FF0F5B] shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {uploadResult && (
                  <div className="p-3.5 bg-[#F7F8FA] border-[1.5px] border-[#09090B] space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[13px] font-bold text-[#09090B]">
                        <CheckCircle2 className="w-4 h-4 text-[#5BC2F4]" />
                        Ingested {uploadResult.source.tables[0]?.row_count.toLocaleString()} rows into{' '}
                        {uploadResult.source.tables[0]?.schema_name}.{uploadResult.source.tables[0]?.name}
                      </span>
                    </div>
                    {uploadResult.generated_model_name && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectModelAndQuery(
                              uploadResult.generated_model_name!,
                              'Total Records'
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FF0F5B] hover:bg-[#DC0A4D] text-[#FFFFFF] text-[12px] font-bold border border-[#09090B]"
                        >
                          Query This Dataset
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab('studio')}
                          className="px-3 py-1.5 bg-[#FFFFFF] border border-[#09090B] text-[12px] font-bold text-[#09090B] hover:bg-[#F7F8FA]"
                        >
                          Edit Generated YAML
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={!selectedFile || uploading}
                  className="w-full py-2.5 px-4 bg-[#FF0F5B] hover:bg-[#DC0A4D] disabled:opacity-50 text-[#FFFFFF] text-[13.5px] font-bold border-[1.5px] border-[#09090B] inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Ingesting Dataset...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>Upload & Ingest to DuckDB</span>
                    </>
                  )}
                </button>
              </form>

              {/* Connect Live PostgreSQL */}
              <form
                onSubmit={handleSavePostgres}
                className="border-2 border-[#09090B] bg-[#FFFFFF] p-5 space-y-4 shadow-[4px_4px_0px_#09090B]"
              >
                <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-3">
                  <div className="flex items-center gap-2">
                    <Server className="w-4 h-4 text-[#67689E]" />
                    <h2 className="font-display text-[16px] font-bold text-[#09090B]">
                      Connect PostgreSQL (Read-Only)
                    </h2>
                  </div>
                  <span className="px-2 py-0.5 bg-[#F7F8FA] border border-[#09090B] text-[11px] font-bold text-[#09090B]">
                    sqlglot Transpile
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Connection Name
                    </label>
                    <input
                      type="text"
                      value={pgName}
                      onChange={(e) => setPgName(e.target.value)}
                      placeholder="Production Analytics PG"
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Schema
                    </label>
                    <input
                      type="text"
                      value={pgSchema}
                      onChange={(e) => setPgSchema(e.target.value)}
                      placeholder="public"
                      required
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="col-span-2">
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Host
                    </label>
                    <input
                      type="text"
                      value={pgHost}
                      onChange={(e) => setPgHost(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Port
                    </label>
                    <input
                      type="text"
                      value={pgPort}
                      onChange={(e) => setPgPort(e.target.value)}
                      required
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Database
                    </label>
                    <input
                      type="text"
                      value={pgDatabase}
                      onChange={(e) => setPgDatabase(e.target.value)}
                      placeholder="analytics"
                      required
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Username
                    </label>
                    <input
                      type="text"
                      value={pgUsername}
                      onChange={(e) => setPgUsername(e.target.value)}
                      placeholder="readonly_bi"
                      required
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[12px] font-bold text-[#09090B] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      value={pgPassword}
                      onChange={(e) => setPgPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full px-3 py-2 text-[13px] border-[1.5px] border-[#09090B] bg-[#FFFFFF] focus:outline-none"
                    />
                  </div>
                </div>

                {pgTestResult && (
                  <div
                    className={`p-3 text-[13px] border-[1.5px] border-[#09090B] ${
                      pgTestResult.ok ? 'bg-[#F7F8FA] text-[#09090B]' : 'bg-[#09090B] text-[#FFFFFF]'
                    }`}
                  >
                    <p className="font-bold">{pgTestResult.message}</p>
                    {pgTestResult.ok && pgTestResult.tables.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {pgTestResult.tables.slice(0, 8).map((t) => (
                          <span
                            key={t.name}
                            className="px-2 py-0.5 bg-[#FFFFFF] border border-[#BDC4D0] text-[11px] font-semibold text-[#09090B]"
                          >
                            {t.schema_name}.{t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {pgError && (
                  <div className="p-3 bg-[#09090B] text-[#FFFFFF] text-[13px]">
                    {pgError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleTestPostgres()}
                    disabled={pgTesting || !pgDatabase || !pgUsername}
                    className="py-2.5 px-4 bg-[#FFFFFF] hover:bg-[#F7F8FA] disabled:opacity-50 text-[#09090B] text-[13px] font-bold border-[1.5px] border-[#09090B]"
                  >
                    {pgTesting ? 'Testing...' : 'Test Connection'}
                  </button>
                  <button
                    type="submit"
                    disabled={pgSaving || !pgDatabase || !pgUsername}
                    className="py-2.5 px-4 bg-[#09090B] hover:bg-[#18181B] disabled:opacity-50 text-[#FFFFFF] text-[13px] font-bold border-[1.5px] border-[#09090B]"
                  >
                    {pgSaving ? 'Saving...' : 'Save Connector'}
                  </button>
                </div>
              </form>
            </div>

            {/* Registered Data Sources List */}
            <section className="space-y-3">
              <h2 className="font-display text-[17px] font-bold text-[#09090B]">
                Registered Data Sources
              </h2>
              {sourcesError && (
                <div className="p-3 bg-[#09090B] text-[#FFFFFF] text-[13px]">
                  {sourcesError}
                </div>
              )}
              {sourcesLoading ? (
                <div className="py-8 text-[13px] text-[#4B5563]">Loading data sources...</div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {sources.map((src) => (
                    <div
                      key={src.id}
                      className="border-[1.5px] border-[#09090B] bg-[#FFFFFF] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Database className="w-4 h-4 text-[#5BC2F4] shrink-0" />
                            <h3 className="font-display text-[15px] font-bold text-[#09090B] truncate">
                              {src.name}
                            </h3>
                          </div>
                          <p className="text-[12.5px] text-[#4B5563] mt-1">
                            {src.description}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="px-2 py-0.5 bg-[#F7F8FA] border border-[#09090B] text-[11px] font-bold text-[#09090B]">
                            {src.source_type === 'postgres'
                              ? 'PostgreSQL'
                              : src.source_type === 'duckdb_upload'
                                ? 'Uploaded DuckDB'
                                : 'Built-in DWH'}
                          </span>
                          {!src.is_default && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteSource(src.id)}
                              title="Remove data source"
                              className="p-1.5 border border-[#BDC4D0] hover:border-[#FF0F5B] text-[#4B5563] hover:text-[#FF0F5B]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#E5E7EB]">
                        {src.tables.map((t) => (
                          <span
                            key={`${t.schema_name}.${t.name}`}
                            className="px-2 py-0.5 bg-[#F7F8FA] border border-[#BDC4D0] text-[11.5px] font-semibold text-[#09090B] tabular-nums"
                          >
                            {t.schema_name}.{t.name} ({t.row_count.toLocaleString()} rows)
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        ) : (
          /* Semantic Studio (Multi-Model YAML Editor & Validator) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Model List */}
            <div className="lg:col-span-4 space-y-3">
              <h2 className="font-display text-[16px] font-bold text-[#09090B]">
                Governed Semantic Models
              </h2>
              <div className="space-y-2.5">
                {models.map((m) => {
                  const isSelected = m.model_name === selectedModel;
                  return (
                    <div
                      key={m.model_name}
                      onClick={() => void loadModelYaml(m.model_name)}
                      className={`p-3.5 border-[1.5px] cursor-pointer transition-all ${
                        isSelected
                          ? 'border-[#09090B] bg-[#F7F8FA] shadow-[3px_3px_0px_#FF0F5B]'
                          : 'border-[#BDC4D0] bg-[#FFFFFF] hover:border-[#09090B]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-display text-[14px] font-bold text-[#09090B] truncate">
                          {m.display_name}
                        </span>
                        {m.is_builtin && (
                          <span className="px-1.5 py-0.5 bg-[#5BC2F4] border border-[#09090B] text-[10.5px] font-bold text-[#09090B]">
                            Default
                          </span>
                        )}
                      </div>
                      <p className="text-[12px] text-[#4B5563] mt-1 line-clamp-2">
                        {m.description}
                      </p>
                      <div className="mt-2.5 flex items-center justify-between text-[11.5px] font-semibold text-[#09090B] tabular-nums">
                        <span>
                          {m.metrics_count} metrics · {m.dimensions_count} dims
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectModelAndQuery(m.model_name);
                          }}
                          className="text-[#FF0F5B] hover:underline font-bold inline-flex items-center gap-1"
                        >
                          Query
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right YAML Editor & Validator */}
            <div className="lg:col-span-8 border-2 border-[#09090B] bg-[#FFFFFF] p-5 space-y-4 shadow-[4px_4px_0px_#09090B]">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-3">
                <div className="flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-[#FF0F5B]" />
                  <h2 className="font-display text-[16px] font-bold text-[#09090B]">
                    {selectedModel}.yaml
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleValidateYaml()}
                    className="px-3 py-1.5 bg-[#FFFFFF] hover:bg-[#F7F8FA] border-[1.5px] border-[#09090B] text-[12.5px] font-bold text-[#09090B]"
                  >
                    Validate YAML
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleSaveModel()}
                    disabled={savingModel || studioLoading}
                    className="px-3.5 py-1.5 bg-[#FF0F5B] hover:bg-[#DC0A4D] text-[#FFFFFF] border-[1.5px] border-[#09090B] text-[12.5px] font-bold"
                  >
                    {savingModel ? 'Saving...' : 'Save Model'}
                  </button>
                  {selectedModel !== 'nusantara_commerce' && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteModel(selectedModel)}
                      className="p-1.5 border-[1.5px] border-[#09090B] hover:border-[#FF0F5B] text-[#09090B] hover:text-[#FF0F5B]"
                      title="Delete custom model"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {validationResult && (
                <div
                  className={`p-3 text-[13px] border-[1.5px] border-[#09090B] ${
                    validationResult.valid
                      ? 'bg-[#F7F8FA] text-[#09090B]'
                      : 'bg-[#09090B] text-[#FFFFFF]'
                  }`}
                >
                  {validationResult.valid ? (
                    <span className="font-bold">
                      Valid Semantic Model: {validationResult.display_name} (
                      {validationResult.metrics_count} metrics,{' '}
                      {validationResult.dimensions_count} dimensions)
                    </span>
                  ) : (
                    <span>Invalid YAML: {validationResult.error}</span>
                  )}
                </div>
              )}

              {studioMessage && (
                <div className="p-3 bg-[#F7F8FA] border-[1.5px] border-[#09090B] text-[13px] font-bold text-[#09090B] flex items-center justify-between gap-3">
                  <span>{studioMessage}</span>
                  <button
                    type="button"
                    onClick={() => onSelectModelAndQuery(selectedModel)}
                    className="px-3 py-1 bg-[#FF0F5B] text-[#FFFFFF] text-[12px] font-bold border border-[#09090B]"
                  >
                    Query Now →
                  </button>
                </div>
              )}

              {studioError && (
                <div className="p-3 bg-[#09090B] text-[#FFFFFF] text-[13px]">
                  {studioError}
                </div>
              )}

              <textarea
                value={yamlContent}
                onChange={(e) => setYamlContent(e.target.value)}
                spellCheck={false}
                rows={22}
                className="w-full p-4 bg-[#F7F8FA] border-[1.5px] border-[#BDC4D0] focus:border-[#09090B] font-mono text-[12.5px] leading-relaxed text-[#09090B] focus:outline-none"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
