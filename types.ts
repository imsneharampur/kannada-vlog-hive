export type VideoStatus =
  | 'Idea'
  | 'Research'
  | 'Script'
  | 'Voiceover'
  | 'Production'
  | 'Review'
  | 'Approved'
  | 'Scheduled'
  | 'Published';

export const VIDEO_STATUS_ORDER: VideoStatus[] = [
  'Idea',
  'Research',
  'Script',
  'Voiceover',
  'Production',
  'Review',
  'Approved',
  'Scheduled',
  'Published',
];

export type ContentCategory =
  | 'Motivational Quotes & Life Lessons'
  | 'Devotional & Spiritual'
  | 'Emotional & Inspirational Storytelling'
  | 'Original Kannada Stories'
  | 'Personal Development & Positive Thinking';

export const CONTENT_CATEGORIES: ContentCategory[] = [
  'Motivational Quotes & Life Lessons',
  'Devotional & Spiritual',
  'Emotional & Inspirational Storytelling',
  'Original Kannada Stories',
  'Personal Development & Positive Thinking',
];

export type VideoFormat = 'Short (9:16)' | 'Long-Form (16:9)';

export type ScriptMode =
  | 'motivational-quote'
  | 'shorts-30-60s'
  | 'storytelling-3-5m'
  | 'longform-8-15m'
  | 'devotional-narrative'
  | 'emotional-inspirational';

export type ProviderTier = 'free' | 'low-cost' | 'premium';
export type UserRole = 'Owner' | 'Editor' | 'Reviewer';

export interface VisualAssetOption {
  id: string;
  label: string;
  format: VideoFormat;
  category: ContentCategory;
  url: string;
}

export interface ResearchIdea {
  id: string;
  titleKannada: string;
  titleEnglish: string;
  category: ContentCategory;
  format: VideoFormat;
  rationale: string;
  targetKeywords: string[];
  competitionLevel: 'Low' | 'Medium' | 'High';
  relevanceScore: number;
  audienceInterestScore: number;
  opportunityScore: number;
  gapAnalysis: string;
  suggestedHookKannada: string;
  groundingSources: { title: string; uri: string }[];
  dateAdded: string;
  calendarAssignedDate?: string;
  promotedProjectId?: string;
}

export interface ScriptVersion {
  version: number;
  createdAt: string;
  mode: ScriptMode;
  hookKannada: string;
  bodyKannada: string;
  moralKannada: string;
  ctaKannada: string;
  pronunciationNotes: string[];
  englishSummary: string;
  durationTargetSec: number;
  wordCount: number;
  modelUsed: string;
}

export interface VoiceSampleProfile {
  id: string;
  name: string;
  language: 'kn-IN' | 'en-IN';
  sampleAudioUrl: string;
  durationSec: number;
  notes: string;
  elevenLabsVoiceId?: string;
  createdAt: string;
}

export interface VoiceoverAsset {
  id: string;
  language: 'kn-IN' | 'en-IN';
  gender: 'female' | 'male';
  style: 'motivational' | 'devotional' | 'emotional' | 'calm';
  voiceName: string;
  speed: number;
  pitch: number;
  pauseMs: number;
  provider:
    | 'free-neural-tts'
    | 'gemini-tts'
    | 'elevenlabs-clone'
    | 'custom-tts'
    | 'recorded-voice'
    | 'browser-speech';
  audioUrl: string;
  durationSec: number;
  createdAt: string;
}

export interface VideoScene {
  id: string;
  order: number;
  durationSec: number;
  captionKannada: string;
  captionEnglish: string;
  visualAssetUrl: string;
  transition: 'fade' | 'slide' | 'zoom';
}

export interface ProductionAsset {
  format: VideoFormat;
  resolution: '1080x1920' | '1920x1080';
  bgMusicMood: 'none' | 'devotional-tanpura' | 'calm-ambient' | 'inspiring-pulse';
  bgMusicVolume: number;
  voiceVolume: number;
  subtitleFont: 'Noto Sans Kannada' | 'Noto Serif Kannada';
  subtitleColor: string;
  scenes: VideoScene[];
  renderedVideoUrl?: string;
  srtContent?: string;
  renderedAt?: string;
  renderDurationMs?: number;
}

export interface ThumbnailVariant {
  id: string;
  variantName: string;
  template: 'saffron-bold' | 'temple-serif' | 'night-cinematic';
  kannadaHeadline: string;
  englishSubhead: string;
  backgroundUrl: string;
  accentColor: string;
  textPosition: 'left' | 'center' | 'bottom';
  dataUrl?: string;
}

export interface SeoPackage {
  kannadaTitle: string;
  englishTitle: string;
  description: string;
  hashtags: string[];
  tags: string[];
  playlistSuggestion: string;
  pinnedComment: string;
  thumbnailText: string;
  suggestedPublishTime: string;
  rationale: string;
}

export interface ProjectVersionEntry {
  id: string;
  timestamp: string;
  actorRole: UserRole;
  action: string;
  details: string;
}

export interface VideoProject {
  id: string;
  titleKannada: string;
  titleEnglish: string;
  category: ContentCategory;
  format: VideoFormat;
  status: VideoStatus;
  researchIdeaId?: string;
  scriptVersions: ScriptVersion[];
  activeScriptVersion: number;
  voiceover?: VoiceoverAsset;
  production: ProductionAsset;
  thumbnails: ThumbnailVariant[];
  selectedThumbnailId?: string;
  seo?: SeoPackage;
  privacyStatus: 'private' | 'unlisted' | 'public';
  youtubeCategoryId: string;
  playlistName: string;
  scheduledFor?: string;
  youtubeVideoId?: string;
  youtubeUrl?: string;
  publishMode: 'demo' | 'youtube-api';
  publishStatus: 'draft' | 'awaiting_approval' | 'approved' | 'scheduled' | 'uploading' | 'published' | 'failed';
  retryCount: number;
  lastError?: string;
  estimatedCostUsd: number;
  history: ProjectVersionEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface CalendarSlot {
  id: string;
  date: string;
  format: VideoFormat;
  category: ContentCategory;
  title: string;
  projectId?: string;
  ideaId?: string;
  status: 'planned' | 'in_production' | 'scheduled' | 'published';
}

export interface WorkflowStep {
  id: string;
  name: string;
  status: 'pending' | 'running' | 'completed' | 'failed' | 'awaiting_approval';
  startedAt?: string;
  completedAt?: string;
  error?: string;
  retries: number;
}

export interface WorkflowRun {
  id: string;
  projectId: string;
  projectTitle: string;
  status: 'running' | 'paused_for_approval' | 'completed' | 'failed';
  currentStepIndex: number;
  steps: WorkflowStep[];
  createdAt: string;
  updatedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  read: boolean;
  emailDigestIncluded: boolean;
  createdAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  role: UserRole;
  action: string;
  resource: string;
  outcome: 'success' | 'blocked' | 'error';
  details: string;
}

export interface CostLogEntry {
  id: string;
  timestamp: string;
  provider: string;
  operation: string;
  tier: ProviderTier;
  estimatedUsd: number;
  tokensUsed?: number;
  projectId?: string;
}

export interface StudioSettings {
  channelName: string;
  channelHandle: string;
  primaryLanguage: 'kn';
  secondaryLanguage: 'en';
  activeRole: UserRole;
  providerTier: ProviderTier;
  llmProvider: 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';
  ttsProvider:
    | 'free-neural-tts'
    | 'gemini-3.8-flash-lite-tts'
    | 'elevenlabs-clone'
    | 'custom-tts'
    | 'browser-speech';
  elevenLabsVoiceId: string;
  activeVoiceSampleId?: string;
  scheduler24x7Enabled: boolean;
  lastDailyResearchDate?: string;
  imageProvider: 'local-studio-assets' | 'canvas-composer';
  autoPublishEnabled: boolean;
  requireHumanApproval: boolean;
  monthlyBudgetUsd: number;
  defaultVoiceGender: 'female' | 'male';
  defaultVoiceStyle: 'motivational' | 'devotional' | 'emotional' | 'calm';
  defaultVoiceSpeed: number;
  emailNotificationAddress: string;
  emailDigestEnabled: boolean;
  calendarConfig: {
    shortsPerDay: number;
    longFormPerWeek: number;
    dailyResearchTime: string;
    weeklyReviewDay: string;
  };
}

export interface MonetizationAssumptions {
  avgLongFormRpmUsd: number;
  avgShortsRpmUsd: number;
  monthlyLongFormViews: number;
  monthlyShortsViews: number;
  monthlyAffiliateRevenueUsd: number;
  monthlySponsorshipsUsd: number;
  youtubeShoppingEnabled: boolean;
  currentSubscribers: number;
  currentPublicWatchHours: number;
  currentShortsViews90d: number;
}

export interface StudioState {
  projects: VideoProject[];
  researchIdeas: ResearchIdea[];
  voiceSamples: VoiceSampleProfile[];
  calendarSlots: CalendarSlot[];
  workflowRuns: WorkflowRun[];
  notifications: NotificationItem[];
  auditLogs: AuditLogEntry[];
  costLogs: CostLogEntry[];
  settings: StudioSettings;
  monetization: MonetizationAssumptions;
  visualAssets: VisualAssetOption[];
  currentMonthSpendUsd: number;
  geminiConfigured: boolean;
  elevenLabsConfigured?: boolean;
  customTtsConfigured?: boolean;
  youtubeRefreshConfigured?: boolean;
}

export type SectionId =
  | 'overview'
  | 'research'
  | 'scripts'
  | 'voiceover'
  | 'video'
  | 'thumbnails'
  | 'seo'
  | 'calendar'
  | 'publishing'
  | 'analytics'
  | 'monetization'
  | 'workflows'
  | 'settings';
