import { EPageType, ETrustLabel, EUILanguage, EUnderstandingLevel } from "../models";

/**
 * Dictionary of localized UI strings for English and Spanish.
 */
export interface ITranslations {
  workspaceAreas: string;
  curationSection: string;
  communitySection: string;
  feedbackIdeas: string;
  githubRepo: string;
  projects: string;
  technologies: string;
  concepts: string;
  requestedNotes: string;
  notes: string;
  relationProposals: string;
  reviewQueue: string;
  reviewQueueSubtitle: string;
  reviewFilterUnreviewed: string;
  reviewFilterNew: string;
  reviewFilterStale: string;
  staleBadge: (days: number) => string;
  reviewQueueEmpty: string;
  copyMarkdownLabel: string;
  downloadSvgLabel: string;
  checkUpdatesLabel: string;
  checkingUpdatesLabel: string;
  updateChannelLabel: string;
  channelStable: string;
  channelPrerelease: string;
  upToDateLabel: (v: string) => string;
  updateAvailableLabel: (v: string) => string;
  openReleaseLabel: string;
  updatesOfflineLabel: string;
  webhooksTitle: string;
  webhooksDesc: string;
  webhookUrlPlaceholder: string;
  addWebhookLabel: string;
  testWebhookLabel: string;
  webhookAllEvents: string;
  removeLabel: string;
  deletePageLabel: string;
  confirmDeleteLabel: string;
  editPageLabel: string;
  writeTabLabel: string;
  previewTabLabel: string;
  exportDossierLabel: string;
  associatedNotesTitle: string;
  addNoteHereLabel: string;
  newNoteLabel: string;
  noteTitlePlaceholder: string;
  noteTagsPlaceholder: string;
  tagsFilterLabel: string;
  templateMeetingLabel: string;
  templateDebugLabel: string;
  templateRunbookLabel: string;
  copyAiContextLabel: string;
  addCommitLabel: string;
  commitShaPlaceholder: string;
  commitSummaryPlaceholder: string;
  keyCommitsLabel: string;
  timelineFilterAllTech: string;
  timelineSearchPlaceholder: string;
  projectMasteryLabel: (understood: number, total: number) => string;
  addRelationLabel: string;
  relationTargetLabel: string;
  relationTypeLabel: string;
  relationReasonPlaceholder: string;
  gardenHealthTitle: string;
  gardenHealthDesc: string;
  scanGardenHealthLabel: string;
  healthAllCleanLabel: string;
  healthOrphansLabel: string;
  healthBrokenLinksLabel: string;
  healthUnsourcedLabel: string;
  pluginsSection: string;
  pluginsTitle: string;
  pluginsSubtitle: string;
  newPluginLabel: string;
  pluginEnabledLabel: string;
  pluginDisabledLabel: string;
  pluginSaveYamlLabel: string;
  pluginRunNowLabel: string;
  pluginConfirmRunTitle: string;
  pluginConfirmRunBody: string;
  pluginConfirmRunAction: string;
  pluginEmptyLabel: string;
  pluginNeedsLocalPath: string;
  setLocalPathLabel: string;
  pluginSaveAsNoteLabel: string;
  pluginCopiedClipboardLabel: string;
  exportBackupZipLabel: string;
  comingSoonBadge: string;
  agentVerifComingSoonNote: string;
  compareLabel: string;
  comparatorTitle: string;
  comparatorDecisionsTitle: string;
  comparatorNoDecisions: string;
  graphSubtitle: string;
  graphProjectSelectorLabel: string;
  graphNoProjects: string;
  graphNodesEdgesCount: (nodes: number, edges: number) => string;
  graphShowNotes: string;
  graphShowUsageEdges: string;
  graphExportSvgLabel: string;
  viewInMapLabel: string;
  backToLabel: (target: string) => string;
  graphHighlightStudy: string;
  graphSearchNode: string;
  graphFitView: string;
  graphRelayoutLabel: string;
  graphSelectHint: string;
  graphOverviewTitle: string;
  graphRelationLabel: (raw: string) => string;
  graphOpenPage: string;
  graphNeedsStudyBadge: string;
  graphConnectionsTitle: string;
  graphDecisionCount: (n: number) => string;
  graphEmpty: string;
  prereleaseConfirmTitle: string;
  prereleaseConfirmBody: string;
  prereleaseConfirmAction: string;
  viewByTechLabel: string;
  viewTimelineLabel: string;
  relationshipMap: string;
  searchPlaceholder: string;
  settings: string;
  mcpActive: string;
  lightMode: string;
  darkMode: string;
  systemMode: string;
  registerProject: string;
  backToCatalog: string;
  trustAxisTitle: string;
  understandingAxisTitle: string;
  understandingDisclaimer: string;
  markReviewed: string;
  trustReviewedHint: string;
  trustUnreviewedHint: string;
  sourcesTitle: string;
  relationsTitle: string;
  usagesTitle: string;
  usedInProjectsTitle: string;
  precedentBadge: string;
  precedentInfo: string;
  pendingProposals: string;
  approvedVocabulary: string;
  approve: string;
  reject: string;
  exportJson: string;
  rebuildIndex: string;
  saveChanges: string;
  saved: string;
  copyMcpUrl: string;
  copyMcpConfig: string;
  copyAgentPrompt: string;
  copied: string;
  refreshLabel: string;
  liveSyncNotice: string;
  editAgentPrompt: string;
  hideAgentPrompt: string;
  saveAgentPrompt: string;
  resetAgentPrompt: string;
  customAgentBadge: string;
  defaultAgentBadge: string;
  copySourcePath: string;
  onboardingWelcome: string;
  onboardingSubtitle: string;
  createNewGarden: string;
  openExistingGarden: string;
  selectFolder: string;
  initializeGarden: string;
  allFilter: string;
  filterBySlug: string;
  noSpecimens: string;
  emptyProposals: string;
  updatedLabel: string;
  authorLabel: string;
  aliasesLabel: string;
  sourcesCount: (n: number) => string;
  noRelations: string;
  outgoingLabel: string;
  inverseLabel: string;
  whyLabel: string;
  alternativesLabel: string;
  noExternalRef: string;
  openRepository: string;
  taxonomicFolio: string;
  trustFilterLabel: string;
  levelFilterLabel: string;
  categoryFilterLabel: string;
  categoryName: (cat?: string) => string;
  cognitiveDistribution: string;
  contextProjectLabel: string;
  noneOption: string;
  noSearchResults: (q: string) => string;
  pendingCount: (n: number) => string;
  canonicalTypesCount: (n: number) => string;
  inverseFieldLabel: string;
  exampleLabel: string;
  waitingEdgeLabel: string;
  cancelLabel: string;
  settingsSecAppearance: string;
  settingsLanguageLabel: string;
  settingsThemeLabel: string;
  settingsVaultTitleLabel: string;
  settingsSecDesktopMcp: string;
  settingsMcpEndpointLabel: string;
  settingsMinimizeTrayTitle: string;
  settingsMinimizeTrayDesc: string;
  settingsSecGardenData: string;
  settingsOpenFolder: string;
  settingsChangeGarden: string;
  startingMessage: string;
  settingsIndexedPages: (n: number) => string;
  settingsSecAgentsVerif: string;
  settingsManualTitle: string;
  settingsManualDesc: string;
  settingsAgentVerifTitle: string;
  settingsAgentVerifDesc: string;
  settingsVerifierAgentLabel: string;
  settingsAllowMcpTool: (tool: string) => string;
  settingsSecLearning: string;
  settingsProjectLevelsTitle: string;
  settingsProjectLevelsDesc: string;
  settingsSecDiagrams: string;
  settingsSecWebhooks: string;
  settingsSecUpdates: string;
  settingsMermaidLabel: string;
  settingsPlantUmlLabel: string;
  settingsPlantUmlHint: string;
  requestAgentSupportLabel: string;
  newRequestedNote: string;
  requestedNoteTitlePlaceholder: string;
  requestedNoteBodyPlaceholder: string;
  insertMermaidTemplate: string;
  insertPlantUmlTemplate: string;
  linkedEntitiesTitle: string;
  createNoteLabel: string;
  installSkillTitle: string;
  installSkillDesc: string;
  installLabel: string;
  installedAtLabel: (path: string) => string;
  copySkillLabel: string;
  retryLabel: string;
  loadingSettingsLabel: string;
  projectTitlePlaceholder: string;
  projectSlugPlaceholder: string;
  projectRemotePlaceholder: string;
  projectSubpathPlaceholder: string;
  projectSummaryPlaceholder: string;
  pageTypeName: (t: EPageType) => string;
  trustLabelText: (l: ETrustLabel) => string;
  levelText: (l: EUnderstandingLevel) => string;
}

const EN: ITranslations = {
  workspaceAreas: "Workspace",
  curationSection: "Curation",
  communitySection: "Community",
  feedbackIdeas: "Feedback & Ideas",
  githubRepo: "GitHub & Releases",
  projects: "Projects",
  technologies: "Technologies",
  concepts: "Concepts",
  requestedNotes: "Requested notes",
  notes: "Notes",
  relationProposals: "Vocabulary",
  reviewQueue: "Review Queue",
  reviewQueueSubtitle: "Agent-written pages waiting for source verification or your first read.",
  reviewFilterUnreviewed: "Unreviewed",
  reviewFilterNew: "New (unread)",
  reviewFilterStale: "Stale (>90d)",
  staleBadge: (days) => `Stale · ${days}d`,
  reviewQueueEmpty: "Your herbarium is freshly cured — no pages waiting for review.",
  copyMarkdownLabel: "Copy Markdown",
  downloadSvgLabel: "Download SVG",
  checkUpdatesLabel: "Check for updates",
  checkingUpdatesLabel: "Checking...",
  updateChannelLabel: "Channel",
  channelStable: "Stable",
  channelPrerelease: "Pre-release",
  upToDateLabel: (v) => `Up to date (v${v})`,
  updateAvailableLabel: (v) => `New release available: ${v}`,
  openReleaseLabel: "Open Release",
  updatesOfflineLabel: "Offline — unable to reach GitHub",
  webhooksTitle: "Optional Outbound Webhooks (n8n / Automation)",
  webhooksDesc: "Send live garden events (POST JSON) to a self-hosted n8n workflow or local script. Disabled by default.",
  webhookUrlPlaceholder: "http://127.0.0.1:5678/webhook/herbarium",
  addWebhookLabel: "Add Webhook",
  testWebhookLabel: "Test",
  webhookAllEvents: "All events",
  removeLabel: "Remove",
  deletePageLabel: "Delete",
  confirmDeleteLabel: "Confirm delete?",
  editPageLabel: "Edit",
  writeTabLabel: "Write",
  previewTabLabel: "Preview",
  exportDossierLabel: "Export Dossier",
  associatedNotesTitle: "Associated Notes",
  addNoteHereLabel: "New note here",
  newNoteLabel: "New Note",
  noteTitlePlaceholder: "Note title (e.g. Q3 Migration Requirements)",
  noteTagsPlaceholder: "Tags separated by commas (e.g. meeting, architecture, prod)",
  tagsFilterLabel: "Tags",
  templateMeetingLabel: "Meeting / Context",
  templateDebugLabel: "Debug / Finding",
  templateRunbookLabel: "Runbook / Commands",
  copyAiContextLabel: "Copy AI Context",
  addCommitLabel: "Commit",
  commitShaPlaceholder: "Commit SHA (e.g. 45783a1)",
  commitSummaryPlaceholder: "One-line summary of what changed",
  keyCommitsLabel: "Key commits",
  timelineFilterAllTech: "All technologies",
  timelineSearchPlaceholder: "Filter by text, ticket, or SHA...",
  projectMasteryLabel: (u, total) => `${u} / ${total} understood`,
  addRelationLabel: "Relation",
  relationTargetLabel: "Target page",
  relationTypeLabel: "Relation type",
  relationReasonPlaceholder: "Why are these two connected?",
  gardenHealthTitle: "Garden Health Diagnostics",
  gardenHealthDesc: "Scan for orphan technologies/concepts, broken note links, and unsourced agent entries.",
  scanGardenHealthLabel: "Scan Garden",
  healthAllCleanLabel: "Garden looks healthy — no orphans, broken links, or unsourced entries.",
  healthOrphansLabel: "Orphan pages",
  healthBrokenLinksLabel: "Broken links",
  healthUnsourcedLabel: "Unsourced agent pages",
  pluginsSection: "Plugins",
  pluginsTitle: "Local Plugins",
  pluginsSubtitle: "Run your own local CLI tools via declarative plugin.yaml manifests. Never exposed to MCP.",
  newPluginLabel: "New Plugin",
  pluginEnabledLabel: "Enabled",
  pluginDisabledLabel: "Disabled",
  pluginSaveYamlLabel: "Save plugin.yaml",
  pluginRunNowLabel: "Run Plugin",
  pluginConfirmRunTitle: "Confirm local command execution",
  pluginConfirmRunBody: "Review the exact command and arguments below before running this plugin on your machine.",
  pluginConfirmRunAction: "Run command",
  pluginEmptyLabel: "No local plugins installed yet. Create a plugin.yaml manifest to connect any local CLI tool.",
  pluginNeedsLocalPath: "Select this project's local folder first so {{project_path}} can be resolved.",
  setLocalPathLabel: "Set local folder",
  pluginSaveAsNoteLabel: "Save as Note",
  pluginCopiedClipboardLabel: "Output copied to clipboard",
  exportBackupZipLabel: "Export Backup (.zip)",
  comingSoonBadge: "Coming soon",
  agentVerifComingSoonNote: "Preference only for now — automatic agent verification is not active yet; manual review remains in effect.",
  compareLabel: "Compare",
  comparatorTitle: "Side-by-Side Comparison",
  comparatorDecisionsTitle: "Recorded Project Decisions",
  comparatorNoDecisions: "No project decisions recorded for this option yet.",
  graphSubtitle: "Inspect the technologies, concepts, and reasoned dependencies of a specific project.",
  graphProjectSelectorLabel: "Project",
  graphNoProjects: "Register a project first to explore its dependency and relationship map.",
  graphNodesEdgesCount: (n, e) => `${n} ${n === 1 ? "node" : "nodes"} · ${e} ${e === 1 ? "edge" : "edges"}`,
  graphShowNotes: "Notes",
  graphShowUsageEdges: "Usage",
  graphExportSvgLabel: "Export map as SVG",
  viewInMapLabel: "Map",
  backToLabel: (target) => `Back to ${target}`,
  graphHighlightStudy: "Needs study",
  graphSearchNode: "Focus node...",
  graphFitView: "Fit",
  graphRelayoutLabel: "Re-layout",
  graphSelectHint: "Click any node or edge to inspect its reason. Drag nodes to arrange, double-click to open.",
  graphOverviewTitle: "Project Map Overview",
  graphRelationLabel: (raw) => {
    const map: Record<string, string> = {
      uses: "uses",
      depends_on: "depends on",
      implements: "implements",
      part_of: "part of",
      alternative_to: "alternative to",
      complements: "complements",
      requires: "requires",
      note: "note",
    };
    return map[raw] ?? raw.replace(/_/g, " ");
  },
  graphOpenPage: "Open page",
  graphNeedsStudyBadge: "Needs study",
  graphConnectionsTitle: "Connections",
  graphDecisionCount: (n) => (n === 1 ? "1 decision" : `${n} decisions`),
  graphEmpty: "No connections recorded for this project yet.",
  prereleaseConfirmTitle: "Switch to Pre-release channel?",
  prereleaseConfirmBody:
    "Pre-release builds include experimental features that are still being tested and may contain bugs or breaking UI changes. You can switch back to Stable at any time.",
  prereleaseConfirmAction: "Yes, enable Pre-release",
  viewByTechLabel: "By Technology",
  viewTimelineLabel: "Timeline",
  relationshipMap: "Relationship Map",
  searchPlaceholder: "Search",
  settings: "Settings",
  mcpActive: "MCP active",
  lightMode: "Light",
  darkMode: "Dark",
  systemMode: "System",
  registerProject: "Register Project",
  backToCatalog: "Back to catalog",
  trustAxisTitle: "Epistemic Axis · Source Trust",
  understandingAxisTitle: "Cognitive Axis · Understanding",
  understandingDisclaimer: "Personal understanding never overrides the empirical validity of sources.",
  markReviewed: "Mark reviewed",
  trustReviewedHint: "Sources manually verified; trust is stored separately from understanding.",
  trustUnreviewedHint: "Written by agent; inspect the sources below to mark as verified.",
  sourcesTitle: "Sources",
  relationsTitle: "Relations",
  usagesTitle: "Usage Links & Decisions",
  usedInProjectsTitle: "Used in Projects",
  precedentBadge: "PRECEDENT · Other project",
  precedentInfo: "Archival note: this specimen belongs to another project and is shown as architectural precedent only, never as fact about the active project.",
  pendingProposals: "Pending Agent Proposals",
  approvedVocabulary: "Approved Vocabulary · Canonical Types",
  approve: "Approve & Add",
  reject: "Reject",
  exportJson: "Export JSON",
  rebuildIndex: "Rebuild FTS5 Index",
  saveChanges: "Save Changes",
  saved: "Saved",
  copyMcpUrl: "Copy MCP URL",
  copyMcpConfig: "Copy MCP JSON",
  copyAgentPrompt: "Copy AGENTS.md",
  copied: "Copied",
  refreshLabel: "Refresh",
  liveSyncNotice: "Synced live",
  editAgentPrompt: "Edit AGENTS.md",
  hideAgentPrompt: "Hide editor",
  saveAgentPrompt: "Save AGENTS.md",
  resetAgentPrompt: "Reset to default",
  customAgentBadge: "Customized",
  defaultAgentBadge: "Built-in default",
  copySourcePath: "Copy path",
  onboardingWelcome: "Welcome to Herbarium",
  onboardingSubtitle: "Your local-first botanical field notebook for technical knowledge written alongside your coding agents.",
  createNewGarden: "Create new garden",
  openExistingGarden: "Open existing garden",
  selectFolder: "Select garden folder",
  initializeGarden: "Initialize garden",
  allFilter: "All",
  filterBySlug: "Filter by name or alias...",
  noSpecimens: "No entries recorded in this section yet. Connect your agent to /mcp or register a project.",
  emptyProposals: "No pending relation type proposals.",
  updatedLabel: "updated",
  authorLabel: "author",
  aliasesLabel: "Aliases",
  sourcesCount: (n) => (n === 1 ? "1 source" : `${n} sources`),
  noRelations: "No directed relations recorded.",
  outgoingLabel: "outgoing",
  inverseLabel: "inverse",
  whyLabel: "Why",
  alternativesLabel: "Alternatives",
  noExternalRef: "no external reference",
  openRepository: "Open repository",
  taxonomicFolio: "Catalog",
  trustFilterLabel: "Trust",
  levelFilterLabel: "Level",
  categoryFilterLabel: "Category",
  categoryName: (cat) => {
    const map: Record<string, string> = {
      language: "Languages",
      framework: "Frameworks",
      database: "Databases",
      devops: "DevOps & Infra",
      library: "Libraries & SDKs",
      tool: "Tools & CLI",
      protocol: "Protocols & APIs",
      cloud: "Cloud & Services",
      other: "Uncategorized",
    };
    const key = (cat || "other").toLowerCase();
    return map[key] ?? key;
  },
  cognitiveDistribution: "Understanding Distribution",
  contextProjectLabel: "Context project",
  noneOption: "None",
  noSearchResults: (q) => `No matching entries found for "${q}".`,
  pendingCount: (n) => `${n} pending`,
  canonicalTypesCount: (n) => `${n} canonical types`,
  inverseFieldLabel: "inverse",
  exampleLabel: "Example",
  waitingEdgeLabel: "Waiting link",
  cancelLabel: "Cancel",
  settingsSecAppearance: "1. Appearance & Language",
  settingsLanguageLabel: "Language",
  settingsThemeLabel: "Theme",
  settingsVaultTitleLabel: "Cured Herbarium Title",
  settingsSecDesktopMcp: "2. Desktop App & MCP Server",
  settingsMcpEndpointLabel: "MCP Endpoint",
  settingsMinimizeTrayTitle: "Minimize to System Tray on close",
  settingsMinimizeTrayDesc: "Keep the local MCP server alive when closing the window.",
  settingsSecGardenData: "3. Garden & Data",
  settingsOpenFolder: "Open Folder",
  settingsChangeGarden: "Switch Garden",
  startingMessage: "Starting local garden & MCP server...",
  settingsIndexedPages: (n) => `Indexed ${n} pages.`,
  settingsSecAgentsVerif: "4. Agents & Verification",
  settingsManualTitle: "Manual (by you)",
  settingsManualDesc: "You verify sources and mark entries as reviewed manually.",
  settingsAgentVerifTitle: "Assisted by Verifier Agent",
  settingsAgentVerifDesc: "Cross-checks sources and stores reviewed_by: agent:<name>.",
  settingsVerifierAgentLabel: "Verifier Agent Name",
  settingsAllowMcpTool: (tool) => `Allow MCP ${tool}`,
  settingsSecLearning: "5. Learning & Understanding",
  settingsProjectLevelsTitle: "Enable understanding levels on Projects",
  settingsProjectLevelsDesc: "Tracks new / seen / understood / mastered on project pages too.",
  settingsSecDiagrams: "6. Diagrams",
  settingsSecWebhooks: "7. Webhooks & Automation",
  settingsSecUpdates: "8. Updates & About",
  settingsMermaidLabel: "Enable local offline Mermaid rendering",
  settingsPlantUmlLabel: "Optional Local PlantUML Renderer URL",
  settingsPlantUmlHint: "PlantUML requires a JVM/Graphviz runtime, so Herbarium renders ```plantuml blocks via any local PlantUML server (e.g. docker run -p 8080:8080 plantuml/plantuml-server:jetty) without bloating the desktop binary.",
  requestAgentSupportLabel: "Want support for another coding agent? Send us feedback",
  newRequestedNote: "New Requested Note",
  requestedNoteTitlePlaceholder: "Note title (e.g. Auth Flow Architecture)",
  requestedNoteBodyPlaceholder: "Write Markdown or paste a ```mermaid / ```plantuml diagram block...",
  insertMermaidTemplate: "Insert Mermaid",
  insertPlantUmlTemplate: "Insert PlantUML",
  linkedEntitiesTitle: "Linked Pages",
  createNoteLabel: "Create Note",
  installSkillTitle: "Automatic Agent Skill (SKILL.md)",
  installSkillDesc: "Install a lightweight global skill so your coding agent detects and uses Herbarium automatically.",
  installLabel: "Install",
  installedAtLabel: (path) => `Installed at ${path}`,
  copySkillLabel: "Copy SKILL.md",
  retryLabel: "Retry",
  loadingSettingsLabel: "Loading garden settings...",
  projectTitlePlaceholder: "Project title (e.g. Genesis)",
  projectSlugPlaceholder: "Canonical slug (optional)",
  projectRemotePlaceholder: "Git remote URL (optional for local repo)",
  projectSubpathPlaceholder: "Monorepo subpath (optional)",
  projectSummaryPlaceholder: "Short summary",
  pageTypeName: (pt) => {
    const map: Record<EPageType, string> = {
      [EPageType.Project]: "Project",
      [EPageType.Technology]: "Technology",
      [EPageType.Concept]: "Concept",
      [EPageType.Usage]: "Usage",
      [EPageType.RequestedNote]: "Requested Note",
      [EPageType.Note]: "Note",
    };
    return map[pt] ?? pt;
  },
  trustLabelText: (l) => l,
  levelText: (l) => l,
};

const ES: ITranslations = {
  workspaceAreas: "Espacios",
  curationSection: "Curación",
  communitySection: "Comunidad",
  feedbackIdeas: "Feedback e Ideas",
  githubRepo: "GitHub y Releases",
  projects: "Proyectos",
  technologies: "Tecnologías",
  concepts: "Conceptos",
  requestedNotes: "Notas solicitadas",
  notes: "Notas",
  relationProposals: "Vocabulario",
  reviewQueue: "Por revisar",
  reviewQueueSubtitle: "Entradas escritas por agentes pendientes de confirmar fuentes o de tu primera lectura.",
  reviewFilterUnreviewed: "Sin revisar",
  reviewFilterNew: "Nuevas (sin leer)",
  reviewFilterStale: "Envejecidas (>90d)",
  staleBadge: (days) => `Envejecida · ${days}d`,
  reviewQueueEmpty: "Tu herbario está completamente curado — no hay páginas pendientes.",
  copyMarkdownLabel: "Copiar Markdown",
  downloadSvgLabel: "Descargar SVG",
  checkUpdatesLabel: "Buscar actualizaciones",
  checkingUpdatesLabel: "Comprobando...",
  updateChannelLabel: "Canal",
  channelStable: "Estable",
  channelPrerelease: "Pre-release",
  upToDateLabel: (v) => `Al día (v${v})`,
  updateAvailableLabel: (v) => `Nueva versión disponible: ${v}`,
  openReleaseLabel: "Ver release",
  updatesOfflineLabel: "Sin conexión — no se pudo consultar GitHub",
  webhooksTitle: "Webhooks salientes opcionales (n8n / Automatización)",
  webhooksDesc: "Envía eventos en vivo del jardín (POST JSON) a tu instancia local de n8n o script propio. Desactivado por defecto.",
  webhookUrlPlaceholder: "http://127.0.0.1:5678/webhook/herbarium",
  addWebhookLabel: "Añadir webhook",
  testWebhookLabel: "Probar",
  webhookAllEvents: "Todos los eventos",
  removeLabel: "Quitar",
  deletePageLabel: "Eliminar",
  confirmDeleteLabel: "¿Confirmar?",
  editPageLabel: "Editar",
  writeTabLabel: "Escribir",
  previewTabLabel: "Vista previa",
  exportDossierLabel: "Exportar Pliego",
  associatedNotesTitle: "Notas asociadas",
  addNoteHereLabel: "Nueva nota aquí",
  newNoteLabel: "Nueva nota",
  noteTitlePlaceholder: "Título de la nota (ej. Requisitos migración Q3)",
  noteTagsPlaceholder: "Etiquetas separadas por comas (ej. reunion, arquitectura, prod)",
  tagsFilterLabel: "Etiquetas",
  templateMeetingLabel: "Reunión / Contexto",
  templateDebugLabel: "Hallazgo / Debug",
  templateRunbookLabel: "Runbook / Comandos",
  copyAiContextLabel: "Copiar contexto IA",
  addCommitLabel: "Commit",
  commitShaPlaceholder: "SHA del commit (ej. 45783a1)",
  commitSummaryPlaceholder: "Resumen breve en 1 línea",
  keyCommitsLabel: "Commits clave",
  timelineFilterAllTech: "Todas las tecnologías",
  timelineSearchPlaceholder: "Filtrar por texto, ticket o SHA...",
  projectMasteryLabel: (u, total) => `${u} / ${total} entendidos`,
  addRelationLabel: "Relación",
  relationTargetLabel: "Página destino",
  relationTypeLabel: "Tipo de relación",
  relationReasonPlaceholder: "¿Por qué se conectan estas dos fichas?",
  gardenHealthTitle: "Salud del Jardín",
  gardenHealthDesc: "Detecta tecnologías/conceptos huérfanos, enlaces rotos en notas y entradas de agente sin fuentes.",
  scanGardenHealthLabel: "Analizar jardín",
  healthAllCleanLabel: "Jardín sano — sin huérfanos, enlaces rotos ni entradas sin fuentes.",
  healthOrphansLabel: "Páginas huérfanas",
  healthBrokenLinksLabel: "Enlaces rotos",
  healthUnsourcedLabel: "Agente sin fuentes",
  pluginsSection: "Plugins",
  pluginsTitle: "Plugins Locales",
  pluginsSubtitle: "Ejecuta tus propias herramientas CLI locales mediante manifiestos plugin.yaml. Nunca expuesto a MCP.",
  newPluginLabel: "Nuevo plugin",
  pluginEnabledLabel: "Activo",
  pluginDisabledLabel: "Desactivado",
  pluginSaveYamlLabel: "Guardar plugin.yaml",
  pluginRunNowLabel: "Ejecutar plugin",
  pluginConfirmRunTitle: "Confirmar ejecución de comando local",
  pluginConfirmRunBody: "Revisa el comando exacto y sus argumentos antes de ejecutar este plugin en tu equipo.",
  pluginConfirmRunAction: "Ejecutar comando",
  pluginEmptyLabel: "Aún no tienes plugins locales. Crea un manifiesto plugin.yaml para conectar cualquier herramienta CLI local.",
  pluginNeedsLocalPath: "Selecciona primero la carpeta local de este proyecto para resolver {{project_path}}.",
  setLocalPathLabel: "Asignar carpeta local",
  pluginSaveAsNoteLabel: "Guardar como Nota",
  pluginCopiedClipboardLabel: "Salida copiada al portapapeles",
  exportBackupZipLabel: "Exportar Backup (.zip)",
  comingSoonBadge: "Próximamente",
  agentVerifComingSoonNote: "Solo guarda la preferencia por ahora — la verificación automática por agente aún no está activa; sigue rigiendo la revisión manual.",
  compareLabel: "Comparar",
  comparatorTitle: "Comparación lado a lado",
  comparatorDecisionsTitle: "Decisiones registradas en proyectos",
  comparatorNoDecisions: "Aún no hay decisiones de proyecto registradas para esta opción.",
  graphSubtitle: "Explora las tecnologías, conceptos y dependencias razonadas de cada proyecto.",
  graphProjectSelectorLabel: "Proyecto",
  graphNoProjects: "Registra un proyecto primero para explorar su mapa de dependencias y relaciones.",
  graphNodesEdgesCount: (n, e) => `${n} ${n === 1 ? "nodo" : "nodos"} · ${e} ${e === 1 ? "conexión" : "conexiones"}`,
  graphShowNotes: "Notas",
  graphShowUsageEdges: "Uso",
  graphExportSvgLabel: "Exportar mapa como SVG",
  viewInMapLabel: "Mapa",
  backToLabel: (target) => `Volver a ${target}`,
  graphHighlightStudy: "Por estudiar",
  graphSearchNode: "Enfocar nodo...",
  graphFitView: "Centrar",
  graphRelayoutLabel: "Reordenar",
  graphSelectHint: "Haz clic en un nodo o conexión para leer su razón. Arrastra nodos para organizar, doble clic para abrir.",
  graphOverviewTitle: "Resumen del mapa",
  graphRelationLabel: (raw) => {
    const map: Record<string, string> = {
      uses: "usa",
      depends_on: "depende de",
      implements: "implementa",
      part_of: "parte de",
      alternative_to: "alternativa a",
      complements: "complementa",
      requires: "requiere",
      note: "nota",
    };
    return map[raw] ?? raw.replace(/_/g, " ");
  },
  graphOpenPage: "Abrir ficha",
  graphNeedsStudyBadge: "Por estudiar",
  graphConnectionsTitle: "Conexiones",
  graphDecisionCount: (n) => (n === 1 ? "1 decisión" : `${n} decisiones`),
  graphEmpty: "Aún no hay conexiones registradas para este proyecto.",
  prereleaseConfirmTitle: "¿Cambiar al canal Pre-release?",
  prereleaseConfirmBody:
    "Las versiones pre-release incluyen funciones experimentales aún en pruebas y pueden presentar errores o cambios inesperados. Puedes volver a Estable cuando quieras.",
  prereleaseConfirmAction: "Sí, activar Pre-release",
  viewByTechLabel: "Por tecnología",
  viewTimelineLabel: "Línea de tiempo",
  relationshipMap: "Mapa de Relaciones",
  searchPlaceholder: "Buscar",
  settings: "Ajustes",
  mcpActive: "MCP activo",
  lightMode: "Claro",
  darkMode: "Oscuro",
  systemMode: "Sistema",
  registerProject: "Registrar Proyecto",
  backToCatalog: "Volver al catálogo",
  trustAxisTitle: "Eje Epistémico · Confianza en Fuentes",
  understandingAxisTitle: "Eje Cognitivo · Entendimiento",
  understandingDisclaimer: "El entendimiento personal no invalida ni sustituye la veracidad empírica de las fuentes.",
  markReviewed: "Marcar revisado",
  trustReviewedHint: "Fuentes confirmadas manualmente; la confianza es independiente del entendimiento.",
  trustUnreviewedHint: "Escrito por agente; revisa las fuentes abajo para confirmarlo.",
  sourcesTitle: "Fuentes",
  relationsTitle: "Relaciones",
  usagesTitle: "Enlaces de Uso y Decisiones",
  usedInProjectsTitle: "Usado en Proyectos",
  precedentBadge: "PRECEDENTE · Otro proyecto",
  precedentInfo: "Nota de archivo: esta entrada pertenece a otro proyecto y se muestra solo como precedente referencial, nunca como hecho del proyecto activo.",
  pendingProposals: "Propuestas Sugeridas por Agentes",
  approvedVocabulary: "Vocabulario Aprobado · Tipos Canónicos",
  approve: "Aprobar e incorporar",
  reject: "Rechazar",
  exportJson: "Exportar JSON",
  rebuildIndex: "Reindexar FTS5",
  saveChanges: "Guardar cambios",
  saved: "Guardado",
  copyMcpUrl: "Copiar URL MCP",
  copyMcpConfig: "Copiar JSON MCP",
  copyAgentPrompt: "Copiar AGENTS.md",
  copied: "Copiado",
  refreshLabel: "Recargar",
  liveSyncNotice: "Sincronizado en vivo",
  editAgentPrompt: "Editar AGENTS.md",
  hideAgentPrompt: "Ocultar editor",
  saveAgentPrompt: "Guardar AGENTS.md",
  resetAgentPrompt: "Restaurar por defecto",
  customAgentBadge: "Personalizado",
  defaultAgentBadge: "Por defecto",
  copySourcePath: "Copiar ruta",
  onboardingWelcome: "Bienvenido a Herbarium",
  onboardingSubtitle: "Tu cuaderno de campo botánico local-first para conocimiento técnico escrito junto a tus agentes de código.",
  createNewGarden: "Crear nuevo jardín",
  openExistingGarden: "Abrir jardín existente",
  selectFolder: "Seleccionar carpeta de jardín",
  initializeGarden: "Inicializar jardín",
  allFilter: "Todos",
  filterBySlug: "Filtrar por nombre o alias...",
  noSpecimens: "Aún no hay entradas en esta sección. Conecta tu agente a /mcp o registra un proyecto.",
  emptyProposals: "No hay propuestas de relación pendientes.",
  updatedLabel: "actualizado",
  authorLabel: "autor",
  aliasesLabel: "Alias",
  sourcesCount: (n) => (n === 1 ? "1 fuente" : `${n} fuentes`),
  noRelations: "Sin relaciones registradas.",
  outgoingLabel: "saliente",
  inverseLabel: "inversa",
  whyLabel: "Por qué",
  alternativesLabel: "Alternativas",
  noExternalRef: "sin referencia externa",
  openRepository: "Abrir repositorio",
  taxonomicFolio: "Catálogo",
  trustFilterLabel: "Confianza",
  levelFilterLabel: "Nivel",
  categoryFilterLabel: "Categoría",
  categoryName: (cat) => {
    const map: Record<string, string> = {
      language: "Lenguajes",
      framework: "Frameworks",
      database: "Bases de datos",
      devops: "DevOps e Infra",
      library: "Librerías y SDKs",
      tool: "Herramientas y CLI",
      protocol: "Protocolos y APIs",
      cloud: "Cloud y Servicios",
      other: "Sin categoría",
    };
    const key = (cat || "other").toLowerCase();
    return map[key] ?? key;
  },
  cognitiveDistribution: "Distribución de Entendimiento",
  contextProjectLabel: "Proyecto activo",
  noneOption: "Ninguno",
  noSearchResults: (q) => `No se encontraron resultados para "${q}".`,
  pendingCount: (n) => `${n} pendientes`,
  canonicalTypesCount: (n) => `${n} tipos canónicos`,
  inverseFieldLabel: "inversa",
  exampleLabel: "Ejemplo",
  waitingEdgeLabel: "Enlace en espera",
  cancelLabel: "Cancelar",
  settingsSecAppearance: "1. Apariencia e Idioma",
  settingsLanguageLabel: "Idioma",
  settingsThemeLabel: "Tema",
  settingsVaultTitleLabel: "Nombre del herbario curado",
  settingsSecDesktopMcp: "2. Aplicación de Escritorio y Servidor MCP",
  settingsMcpEndpointLabel: "Endpoint MCP",
  settingsMinimizeTrayTitle: "Minimizar a la bandeja del sistema al cerrar",
  settingsMinimizeTrayDesc: "Mantiene activo el servidor MCP local cuando cierras la ventana.",
  settingsSecGardenData: "3. Jardín y Datos",
  settingsOpenFolder: "Abrir carpeta",
  settingsChangeGarden: "Cambiar jardín",
  startingMessage: "Iniciando jardín local y servidor MCP...",
  settingsIndexedPages: (n) => `${n} páginas indexadas.`,
  settingsSecAgentsVerif: "4. Agentes y Verificación",
  settingsManualTitle: "Manual (por ti)",
  settingsManualDesc: "Revisas las fuentes y marcas las entradas como revisadas manualmente.",
  settingsAgentVerifTitle: "Asistido por agente verificador",
  settingsAgentVerifDesc: "Contrasta fuentes y guarda reviewed_by: agent:<nombre>.",
  settingsVerifierAgentLabel: "Nombre del agente verificador",
  settingsAllowMcpTool: (tool) => `Permitir MCP ${tool}`,
  settingsSecLearning: "5. Aprendizaje y Entendimiento",
  settingsProjectLevelsTitle: "Activar niveles de entendimiento en Proyectos",
  settingsProjectLevelsDesc: "Registra nuevo / visto / entendido / dominado también en páginas de proyectos.",
  settingsSecDiagrams: "6. Diagramas",
  settingsSecWebhooks: "7. Webhooks y Automatización",
  settingsSecUpdates: "8. Actualizaciones y Acerca de",
  settingsMermaidLabel: "Activar renderizado local offline de Mermaid",
  settingsPlantUmlLabel: "URL opcional de renderizador local de PlantUML",
  settingsPlantUmlHint: "PlantUML requiere JVM/Graphviz, por lo que Herbarium renderiza bloques ```plantuml contra tu servidor PlantUML local (ej. docker run -p 8080:8080 plantuml/plantuml-server:jetty) sin engordar el binario.",
  requestAgentSupportLabel: "¿Quieres soporte para otro agente? Mándanos tu feedback",
  newRequestedNote: "Nueva nota solicitada",
  requestedNoteTitlePlaceholder: "Título de la nota (ej. Flujo de autenticación)",
  requestedNoteBodyPlaceholder: "Escribe Markdown o pega un bloque ```mermaid / ```plantuml...",
  insertMermaidTemplate: "Insertar Mermaid",
  insertPlantUmlTemplate: "Insertar PlantUML",
  linkedEntitiesTitle: "Páginas enlazadas",
  createNoteLabel: "Crear nota",
  installSkillTitle: "Skill automática para agentes (SKILL.md)",
  installSkillDesc: "Instala una skill global ligera para que tu agente de código detecte y use Herbarium automáticamente.",
  installLabel: "Instalar",
  installedAtLabel: (path) => `Instalado en ${path}`,
  copySkillLabel: "Copiar SKILL.md",
  retryLabel: "Reintentar",
  loadingSettingsLabel: "Cargando ajustes del jardín...",
  projectTitlePlaceholder: "Título del proyecto (ej. Genesis)",
  projectSlugPlaceholder: "Slug canónico (opcional)",
  projectRemotePlaceholder: "URL remota de Git (opcional para repo local)",
  projectSubpathPlaceholder: "Subruta de monorepo (opcional)",
  projectSummaryPlaceholder: "Resumen breve",
  pageTypeName: (pt) => {
    const map: Record<EPageType, string> = {
      [EPageType.Project]: "Proyecto",
      [EPageType.Technology]: "Tecnología",
      [EPageType.Concept]: "Concepto",
      [EPageType.Usage]: "Uso",
      [EPageType.RequestedNote]: "Nota solicitada",
      [EPageType.Note]: "Nota",
    };
    return map[pt] ?? pt;
  },
  trustLabelText: (l) => {
    const map: Record<ETrustLabel, string> = {
      [ETrustLabel.AgentSourced]: "Agente, con fuente",
      [ETrustLabel.AgentNoSource]: "Agente, sin fuente",
      [ETrustLabel.ReviewedByUser]: "Revisado por ti",
      [ETrustLabel.ReviewedByAgent]: "Revisado por agente",
    };
    return map[l] ?? l;
  },
  levelText: (l) => {
    const map: Record<EUnderstandingLevel, string> = {
      [EUnderstandingLevel.New]: "nuevo",
      [EUnderstandingLevel.Seen]: "visto",
      [EUnderstandingLevel.Understood]: "entendido",
      [EUnderstandingLevel.Mastered]: "dominado",
    };
    return map[l] ?? l;
  },
};

/**
 * Returns the localized string dictionary for the selected {@link EUILanguage}.
 *
 * @param lang - Target UI language (`en` or `es`).
 * @returns Matching {@link ITranslations} table.
 */
export function getTranslations(lang: EUILanguage): ITranslations {
  return lang === EUILanguage.Spanish ? ES : EN;
}
