/**
 * Workspace page categories supported by Herbarium.
 */
export enum EPageType {
  Project = "project",
  Technology = "technology",
  Concept = "concept",
  Usage = "usage",
  RequestedNote = "requested_note",
  Note = "note",
}

/**
 * Authorship origin of a Herbarium page.
 */
export enum EAuthor {
  Agent = "agent",
  User = "user",
}

/**
 * Verification state of a Herbarium page.
 */
export enum EReviewStatus {
  Unreviewed = "unreviewed",
  Reviewed = "reviewed",
}

/**
 * Derived trust label displayed in the specimen catalog.
 */
export enum ETrustLabel {
  AgentSourced = "Agent, sourced",
  AgentNoSource = "Agent, no source",
  ReviewedByUser = "Reviewed by you",
  ReviewedByAgent = "Reviewed by agent",
}

/**
 * Classification of an evidence source.
 */
export enum ESourceKind {
  Repo = "repo",
  Docs = "docs",
  Web = "web",
  AgentKnowledge = "agent_knowledge",
  User = "user",
}

/**
 * Personal understanding level tracked in SQLite (state.db).
 */
export enum EUnderstandingLevel {
  New = "new",
  Seen = "seen",
  Understood = "understood",
  Mastered = "mastered",
}

/**
 * Lifecycle status of an agent-proposed relation type.
 */
export enum EProposalStatus {
  Pending = "pending",
  Approved = "approved",
  Rejected = "rejected",
}

/**
 * Supported interface display languages.
 */
export enum EUILanguage {
  English = "en",
  Spanish = "es",
}

/**
 * Supported interface color schemes.
 */
export enum EUITheme {
  System = "system",
  Light = "light",
  Dark = "dark",
}

/**
 * Verification workflow mode.
 */
export enum EVerificationMode {
  Manual = "manual",
  Agent = "agent",
}

/**
 * Canonical identifier for a directed relation type.
 */
export type TRelationType = string;

/**
 * Active navigation route within the desktop workspace.
 */
export type TWorkspaceRoute =
  | "onboarding"
  | "projects"
  | "technologies"
  | "concepts"
  | "requested-notes"
  | "notes"
  | "review-queue"
  | "graph"
  | "plugins"
  | "search"
  | "proposals"
  | "settings";

/**
 * Structured error returned by the Herbarium HTTP JSON API.
 */
export type TApiError = {
  code: string;
  message: string;
};

/**
 * Provenance reference attached to a page or decision.
 */
export interface ISource {
  kind: ESourceKind;
  ref?: string;
}

/**
 * Directed typed relation between two pages with an explicit rationale.
 */
export interface IRelation {
  type: TRelationType;
  target: string;
  reason: string;
}

/**
 * Incoming directed relation displayed automatically on the target page.
 */
export interface IInverseRelation {
  type: TRelationType;
  inverse_label: string;
  source_slug: string;
  source_title: string;
  reason: string;
}

/**
 * Git repository identity attached to a project page.
 */
export interface IRepositoryRef {
  remote?: string;
  subpath?: string;
  local_id?: string;
  local_path?: string;
}

/**
 * Important Git commit reference nested under a technical decision.
 */
export interface ICommitRef {
  sha: string;
  summary: string;
  date?: string;
}

/**
 * Technical decision stored on a project usage page.
 */
export interface IDecision {
  chosen: string;
  why: string;
  alternatives?: string[];
  ticket?: string;
  date: string;
  sources: ISource[];
  commits?: ICommitRef[];
}

/**
 * Single diagnostic issue reported by Garden Health.
 */
export interface IGardenHealthIssue {
  slug: string;
  title: string;
  type: EPageType;
  detail?: string;
}

/**
 * Summary report returned by GET /api/v1/health/garden.
 */
export interface IGardenHealthReport {
  total_pages: number;
  orphan_pages: IGardenHealthIssue[];
  broken_links: IGardenHealthIssue[];
  unsourced_pages: IGardenHealthIssue[];
}

/**
 * Full Herbarium Markdown page with YAML frontmatter fields.
 */
export interface IPage {
  type: EPageType;
  slug: string;
  title: string;
  category?: string;
  tags?: string[];
  aliases?: string[];
  author: EAuthor;
  review: EReviewStatus;
  reviewed_by?: string;
  sources: ISource[];
  relations?: IRelation[];
  created: string;
  updated: string;
  repository?: IRepositoryRef;
  project?: string;
  target?: string;
  decisions?: IDecision[];
  linked_projects?: string[];
  linked_technologies?: string[];
  linked_concepts?: string[];
  body: string;
}

/**
 * Lightweight indexed page listing item enriched with understanding level.
 */
export interface IPageSummary {
  slug: string;
  type: EPageType;
  title: string;
  category?: string;
  tags?: string[];
  aliases?: string[];
  author: EAuthor;
  review: EReviewStatus;
  reviewed_by?: string;
  trust_label: ETrustLabel;
  project?: string;
  target?: string;
  updated: string;
  understanding_level?: EUnderstandingLevel;
}

/**
 * Complete detail response for one page including usages and inverse relations.
 */
export interface IPageDetail {
  page: IPage;
  trust_label: ETrustLabel;
  understanding_level?: EUnderstandingLevel;
  usages?: IPage[];
  inverse_relations?: IInverseRelation[];
  linked_notes?: IPageSummary[];
}

/**
 * Full-text search hit returned by /api/v1/search.
 */
export interface ISearchResult {
  slug: string;
  type: EPageType;
  title: string;
  aliases?: string[];
  trust_label: ETrustLabel;
  project?: string;
  snippet?: string;
  precedent?: boolean;
  precedent_note?: string;
}

/**
 * Approved relation type entry from vocabulary/relations.yaml.
 */
export interface IRelationTypeDef {
  name: TRelationType;
  meaning: string;
  inverse_label: string;
}

/**
 * Agent-proposed relation type awaiting user approval or rejection.
 */
export interface IRelationProposal {
  id: string;
  name: TRelationType;
  meaning: string;
  inverse_label: string;
  example: string;
  source_slug?: string;
  target_slug?: string;
  reason?: string;
  status: EProposalStatus;
  created_at: string;
  resolved_at?: string;
}

/**
 * Configured agent profile.
 */
export interface IAgentProfile {
  name: string;
  provider?: string;
}

/**
 * Fine-grained MCP agent mutation toggles.
 */
export interface IMCPToolsPolicy {
  create_page: boolean;
  update_page: boolean;
  link_pages: boolean;
  record_decision: boolean;
}

/**
 * Native desktop window and tray settings.
 */
export interface IDesktopConfig {
  minimize_to_tray: boolean;
  start_on_login: boolean;
  update_channel?: "stable" | "prerelease";
}

/**
 * Optional outbound HTTP webhook configuration (e.g. self-hosted n8n).
 */
export interface IWebhookConfig {
  url: string;
  events?: string[];
  enabled: boolean;
}

/**
 * Optional local diagram rendering configuration.
 */
export interface IDiagramsConfig {
  mermaid_enabled: boolean;
  plantuml_renderer_url?: string;
}

/**
 * Persistent user settings stored in .herbarium/config.yaml.
 */
export interface IUserSettings {
  vault_title: string;
  ui_language: EUILanguage;
  theme: EUITheme;
  verification_mode: EVerificationMode;
  verifier_agent?: string;
  project_levels_enabled: boolean;
  default_search_limit: number;
  agents: IAgentProfile[];
  tools_policy: IMCPToolsPolicy;
  desktop: IDesktopConfig;
  diagrams: IDiagramsConfig;
  webhooks?: IWebhookConfig[];
}

/**
 * Payload returned by GET /api/v1/health.
 */
export interface IHealthResponse {
  status: string;
  version: string;
  garden_dir: string;
  listen_addr: string;
  vault_title: string;
  ui_language: EUILanguage;
  theme: EUITheme;
  verification_mode: EVerificationMode;
  project_levels_enabled: boolean;
}

/**
 * Input payload for POST /api/v1/projects/register.
 */
export interface IRegisterProjectInput {
  slug: string;
  title: string;
  remote?: string;
  subpath?: string;
  summary?: string;
}

/**
 * Input payload for POST /api/v1/pages when creating a free user note.
 */
export interface ICreateUserNoteInput {
  title: string;
  body: string;
  tags?: string[];
  linked_projects?: string[];
  linked_technologies?: string[];
  linked_concepts?: string[];
}

/**
 * Input payload for PATCH /api/v1/pages/{slug} inline editing.
 */
export interface IUpdatePageInput {
  title?: string;
  category?: string;
  tags?: string[];
  aliases?: string[];
  body?: string;
}

/**
 * Input payload for POST /api/v1/requested-notes.
 */
export interface ICreateRequestedNoteInput {
  title: string;
  slug?: string;
  body: string;
  linked_projects?: string[];
  linked_technologies?: string[];
  linked_concepts?: string[];
}

/**
 * Supported coding agent target for one-click Herbarium skill installation.
 */
export interface ISkillTarget {
  id: string;
  label: string;
  path: string;
}

/**
 * Node in the interactive mycelium Relationship Map returned by GET /api/v1/graph.
 */
export interface IGraphNode {
  slug: string;
  title: string;
  type: EPageType;
  category?: string;
  trust_label: ETrustLabel;
  understanding_level?: EUnderstandingLevel;
  needs_study: boolean;
}

/**
 * Directed edge in the interactive Relationship Map.
 */
export interface IGraphEdge {
  id: string;
  source: string;
  target: string;
  kind: "relation" | "usage" | "note_link";
  label: string;
  reason: string;
  decision_count?: number;
}

/**
 * Complete graph response from GET /api/v1/graph.
 */
export interface IGraphPayload {
  nodes: IGraphNode[];
  edges: IGraphEdge[];
}

/**
 * Local external CLI plugin manifest record returned by GET /api/v1/plugins.
 */
export interface IPluginRecord {
  id: string;
  name: string;
  description?: string;
  enabled: boolean;
  scope: "project" | "garden";
  command: string;
  args?: string[];
  timeout_seconds?: number;
  output?: "markdown" | "text" | "clipboard" | "note";
  raw_yaml: string;
  hash: string;
}

/**
 * Execution output returned by POST /api/v1/plugins/{id}/run.
 */
export interface IPluginRunResult {
  plugin_id: string;
  command: string;
  args: string[];
  stdout: string;
  stderr: string;
  exit_code: number;
  duration_ms: number;
  output_mode: "markdown" | "text" | "clipboard" | "note";
}

/**
 * Live status returned by the Wails desktop shell when running natively.
 */
export interface IDesktopStatus {
  has_garden: boolean;
  ready: boolean;
  garden_dir: string;
  api_base_url: string;
  api_token?: string;
  mcp_endpoint: string;
  minimize_to_tray: boolean;
  start_on_login: boolean;
}
