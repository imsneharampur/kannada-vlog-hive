import fs from 'fs';
import path from 'path';
import type {
  AppDatabase,
  AuditLogEntry,
  CostLogEntry,
  NotificationItem,
  UserRole,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const MEDIA_DIR = path.resolve(DATA_DIR, 'media');
const DB_FILE = path.resolve(DATA_DIR, 'studio-db.json');

export const STUDIO_VISUAL_ASSETS = [
  {
    id: 'sunrise',
    label: 'Western Ghats Sunrise (16:9)',
    format: 'Long-Form (16:9)' as const,
    category: 'Motivational Quotes & Life Lessons' as const,
    url: '/src/assets/images/kannada_motivational_sunrise_1797242312096.jpg',
  },
  {
    id: 'temple-lamp',
    label: 'Temple Brass Deepam (16:9)',
    format: 'Long-Form (16:9)' as const,
    category: 'Devotional & Spiritual' as const,
    url: '/src/assets/images/kannada_devotional_lamp_1797242310269.jpg',
  },
  {
    id: 'village-dusk',
    label: 'Karnataka Village Evening (16:9)',
    format: 'Long-Form (16:9)' as const,
    category: 'Emotional & Inspirational Storytelling' as const,
    url: '/src/assets/images/kannada_storytelling_village_1797242312550.jpg',
  },
  {
    id: 'study-desk',
    label: 'Mindful Study Desk (16:9)',
    format: 'Long-Form (16:9)' as const,
    category: 'Personal Development & Positive Thinking' as const,
    url: '/src/assets/images/kannada_growth_study_1797242311688.jpg',
  },
  {
    id: 'shorts-temple',
    label: 'Sacred Temple Steps (9:16)',
    format: 'Short (9:16)' as const,
    category: 'Devotional & Spiritual' as const,
    url: '/src/assets/images/kannada_shorts_temple_dawn_1797242312689.jpg',
  },
  {
    id: 'shorts-mountain',
    label: 'Mountain Trail Dawn (9:16)',
    format: 'Short (9:16)' as const,
    category: 'Motivational Quotes & Life Lessons' as const,
    url: '/src/assets/images/kannada_shorts_mountain_path_1797242312792.jpg',
  },
];

function createInitialDatabase(): AppDatabase {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const dayAfter = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  return {
    settings: {
      channelName: 'The Kannada Vlog Hive',
      channelHandle: '@thekannadavloghive',
      primaryLanguage: 'kn',
      secondaryLanguage: 'en',
      activeRole: 'Owner',
      providerTier: 'free',
      llmProvider: 'gemini-4-hydrogen',
      ttsProvider: 'free-neural-tts',
      elevenLabsVoiceId: process.env.ELEVENLABS_VOICE_ID || '',
      scheduler24x7Enabled: false,
      imageProvider: 'local-studio-assets',
      autoPublishEnabled: false,
      requireHumanApproval: true,
      monthlyBudgetUsd: Number(process.env.COST_MONTHLY_BUDGET_USD || 15),
      defaultVoiceGender: 'male',
      defaultVoiceStyle: 'motivational',
      defaultVoiceSpeed: 1.0,
      emailNotificationAddress: 'imsneha0307@gmail.com',
      emailDigestEnabled: true,
      calendarConfig: {
        shortsPerDay: 2,
        longFormPerWeek: 2,
        dailyResearchTime: '06:30 IST',
        weeklyReviewDay: 'Sunday',
      },
    },
    monetization: {
      avgLongFormRpmUsd: 1.45,
      avgShortsRpmUsd: 0.04,
      monthlyLongFormViews: 45000,
      monthlyShortsViews: 320000,
      monthlyAffiliateRevenueUsd: 35,
      monthlySponsorshipsUsd: 0,
      youtubeShoppingEnabled: false,
      currentSubscribers: 420,
      currentPublicWatchHours: 1180,
      currentShortsViews90d: 185000,
    },
    researchIdeas: [
      {
        id: 'idea-seed-1',
        titleKannada: 'ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು',
        titleEnglish: '3 Life Lessons to Keep Your Mind Calm During Hard Times',
        category: 'Motivational Quotes & Life Lessons',
        format: 'Short (9:16)',
        rationale: 'Strong morning search intent among Kannada working professionals and students seeking grounded, relatable encouragement.',
        targetKeywords: ['kannada motivation', 'life lessons kannada', 'mind peace kannada', 'kannada quotes'],
        competitionLevel: 'Medium',
        relevanceScore: 94,
        audienceInterestScore: 91,
        opportunityScore: 92,
        gapAnalysis: 'Most Shorts rely on loud background music; calm, resonant Kannada storytelling with crisp subtitles stands out.',
        suggestedHookKannada: 'ಬದುಕಿನಲ್ಲಿ ಎಲ್ಲವೂ ಕೈತಪ್ಪಿ ಹೋಗುತ್ತಿದೆ ಅನಿಸಿದಾಗ, ಈ ಒಂದು ಸತ್ಯವನ್ನು ಮರೆಯಬೇಡಿ...',
        groundingSources: [],
        dateAdded: today,
        calendarAssignedDate: today,
        promotedProjectId: 'proj-seed-1',
      },
      {
        id: 'idea-seed-2',
        titleKannada: 'ದೇವರ ನಂಬಿಕೆ ಮತ್ತು ನಮ್ಮ ಪ್ರಯತ್ನ: ಒಂದು ಹಳ್ಳಿಯ ಕಥೆ',
        titleEnglish: 'Faith in God and Human Effort: An Emotional Village Story',
        category: 'Devotional & Spiritual',
        format: 'Long-Form (16:9)',
        rationale: 'Family-friendly devotional storytelling drives high watch-time retention across middle-class Kannada households.',
        targetKeywords: ['kannada devotional story', 'spiritual story kannada', 'bhakti kathegalu', 'kannada moral story'],
        competitionLevel: 'Low',
        relevanceScore: 95,
        audienceInterestScore: 89,
        opportunityScore: 93,
        gapAnalysis: 'Original narrated stories without copyrighted bhajan clips remain under-served and safe for long-term monetization.',
        suggestedHookKannada: 'ಒಂದು ಸಣ್ಣ ಹಳ್ಳಿಯಲ್ಲಿ, ಪ್ರತಿದಿನ ಬೆಳಿಗ್ಗೆ ದೇವಸ್ಥಾನದ ಮೆಟ್ಟಿಲು ಗುಡಿಸುತ್ತಿದ್ದ ರಾಮಣ್ಣನಿಗೆ ಎದುರಾದ ಆ ಪರೀಕ್ಷೆ...',
        groundingSources: [],
        dateAdded: today,
        calendarAssignedDate: tomorrow,
        promotedProjectId: 'proj-seed-2',
      },
    ],
    projects: [
      {
        id: 'proj-seed-1',
        titleKannada: 'ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು',
        titleEnglish: '3 Life Lessons to Keep Your Mind Calm During Hard Times',
        category: 'Motivational Quotes & Life Lessons',
        format: 'Short (9:16)',
        status: 'Review',
        researchIdeaId: 'idea-seed-1',
        activeScriptVersion: 1,
        scriptVersions: [
          {
            version: 1,
            createdAt: now,
            mode: 'shorts-30-60s',
            hookKannada: 'ಬದುಕಿನಲ್ಲಿ ಎಲ್ಲವೂ ಕೈತಪ್ಪಿ ಹೋಗುತ್ತಿದೆ ಅನಿಸಿದಾಗ, ಈ ಮೂರು ಮಾತುಗಳನ್ನು ನೆನಪಿಸಿಕೊಳ್ಳಿ.',
            bodyKannada:
              'ಮೊದಲನೆಯದು: ಇಂದಿನ ಕಷ್ಟ ಶಾಶ್ವತವಲ್ಲ. ಮಳೆ ಎಷ್ಟೇ ಜೋರಾಗಿ ಬಂದರೂ, ಆಕಾಶ ಮತ್ತೆ ತಿಳಿಯಾಗಲೇಬೇಕು.\n' +
              'ಎರಡನೆಯದು: ಇತರರ ವೇಗವನ್ನು ನೋಡಿ ನಿಮ್ಮ ದಾರಿಯನ್ನು ಅಳೆಯಬೇಡಿ. ಪ್ರತಿ ಹೂವು ತನ್ನ ಸಮಯಕ್ಕೆ ಅರಳುತ್ತದೆ.\n' +
              'ಮೂರನೆಯದು: ನಿಮ್ಮ ಕೈಯಲ್ಲಿರುವ ಇಂದಿನ ಒಂದು ಚಿಕ್ಕ ಪ್ರಯತ್ನವೇ ನಾಳೆಯ ದೊಡ್ಡ ಬದಲಾವಣೆಗೆ ಅಡಿಪಾಯ.',
            moralKannada: 'ಶಾಂತ ಮನಸ್ಸು ಯಾವತ್ತೂ ಸೋಲುವುದಿಲ್ಲ; ತಾಳ್ಮೆ ಇದ್ದರೆ ದಾರಿ ತಾನಾಗಿಯೇ ತೆರೆಯುತ್ತದೆ.',
            ctaKannada: 'ಈ ಮಾತು ನಿಮಗೆ ಹತ್ತಿರ ಎನಿಸಿದರೆ, ಪ್ರತಿದಿನದ ಸ್ಫೂರ್ತಿಗಾಗಿ The Kannada Vlog Hive ಚಾನೆಲ್ ಸಬ್‌ಸ್ಕ್ರೈಬ್ ಮಾಡಿ.',
            pronunciationNotes: [
              'ಶಾಶ್ವತವಲ್ಲ (shaash-va-ta-val-la) — clear emphasis on ಶಾ',
              'ಅಡಿಪಾಯ (a-di-paa-ya) — steady pause before this concluding phrase',
            ],
            englishSummary: 'A 45-second motivational Short sharing three grounded reminders on impermanence, self-pacing, and daily effort.',
            durationTargetSec: 45,
            wordCount: 74,
            modelUsed: 'Starter Studio Template',
          },
        ],
        production: {
          format: 'Short (9:16)',
          resolution: '1080x1920',
          bgMusicMood: 'calm-ambient',
          bgMusicVolume: 0.18,
          voiceVolume: 1.0,
          subtitleFont: 'Noto Sans Kannada',
          subtitleColor: '#FDE68A',
          scenes: [
            {
              id: 'sc-1',
              order: 1,
              durationSec: 5,
              captionKannada: 'ಬದುಕಿನಲ್ಲಿ ಕಷ್ಟ ಎದುರಾದಾಗ ಈ 3 ಮಾತುಗಳನ್ನು ನೆನಪಿಡಿ',
              captionEnglish: 'Remember these 3 truths when life feels overwhelming',
              visualAssetUrl: '/src/assets/images/kannada_shorts_mountain_path_1797242312792.jpg',
              transition: 'fade',
            },
            {
              id: 'sc-2',
              order: 2,
              durationSec: 6,
              captionKannada: 'ಮಳೆ ಎಷ್ಟೇ ಜೋರಾಗಿ ಬಂದರೂ, ಆಕಾಶ ಮತ್ತೆ ತಿಳಿಯಾಗುತ್ತದೆ',
              captionEnglish: 'No storm lasts forever; the sky always clears',
              visualAssetUrl: '/src/assets/images/kannada_shorts_temple_dawn_1797242312689.jpg',
              transition: 'zoom',
            },
            {
              id: 'sc-3',
              order: 3,
              durationSec: 5,
              captionKannada: 'ಶಾಂತ ಮನಸ್ಸು ಯಾವತ್ತೂ ಸೋಲುವುದಿಲ್ಲ',
              captionEnglish: 'A calm mind never loses — subscribe for daily lessons',
              visualAssetUrl: '/src/assets/images/kannada_shorts_mountain_path_1797242312792.jpg',
              transition: 'fade',
            },
          ],
        },
        thumbnails: [
          {
            id: 'thumb-1a',
            variantName: 'Saffron Contrast',
            template: 'saffron-bold',
            kannadaHeadline: 'ಮನಸ್ಸು ಶಾಂತವಾಗಿರಲಿ',
            englishSubhead: '3 Life Lessons in Kannada',
            backgroundUrl: '/src/assets/images/kannada_motivational_sunrise_1797242312096.jpg',
            accentColor: '#F59E0B',
            textPosition: 'center',
          },
          {
            id: 'thumb-1b',
            variantName: 'Sacred Dawn Serif',
            template: 'temple-serif',
            kannadaHeadline: 'ಕಷ್ಟದ ದಿನಗಳಲ್ಲಿ ಧೈರ್ಯ',
            englishSubhead: 'The Kannada Vlog Hive',
            backgroundUrl: '/src/assets/images/kannada_devotional_lamp_1797242310269.jpg',
            accentColor: '#FBBF24',
            textPosition: 'left',
          },
          {
            id: 'thumb-1c',
            variantName: 'Minimal Night Slate',
            template: 'night-cinematic',
            kannadaHeadline: 'ತಾಳ್ಮೆಯೇ ನಿಜವಾದ ಶಕ್ತಿ',
            englishSubhead: 'Daily Kannada Wisdom',
            backgroundUrl: '/src/assets/images/kannada_growth_study_1797242311688.jpg',
            accentColor: '#EA580C',
            textPosition: 'bottom',
          },
        ],
        selectedThumbnailId: 'thumb-1a',
        seo: {
          kannadaTitle: 'ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು | Kannada Motivation',
          englishTitle: '3 Life Lessons to Stay Calm in Difficult Times | Kannada Motivational Short',
          description:
            'ಬದುಕಿನ ಕಷ್ಟದ ಕ್ಷಣಗಳಲ್ಲಿ ಮನಸ್ಸನ್ನು ಶಾಂತವಾಗಿ ಇರಿಸಿಕೊಳ್ಳಲು ಸಹಾಯ ಮಾಡುವ 3 ಸರಳ ಆದರೆ ಆಳವಾದ ಪಾಠಗಳು.\n\n' +
            'Three practical Kannada life lessons for staying calm, patient, and focused during challenging phases of life.\n\n' +
            'Subscribe to The Kannada Vlog Hive for daily Kannada motivation, devotional wisdom, and meaningful storytelling.',
          hashtags: ['#KannadaMotivation', '#KannadaQuotes', '#LifeLessonsKannada', '#TheKannadaVlogHive', '#Shorts'],
          tags: [
            'kannada motivational video',
            'kannada life lessons',
            'kannada shorts motivation',
            'positive thinking kannada',
            'the kannada vlog hive',
          ],
          playlistSuggestion: 'Kannada Daily Motivation & Life Lessons',
          pinnedComment: 'ಈ ಮೂರು ಪಾಠಗಳಲ್ಲಿ ನಿಮಗೆ ಯಾವುದು ಇಂದು ಅತಿ ಹೆಚ್ಚು ಅಗತ್ಯ ಅನಿಸಿತು? ಕಾಮೆಂಟ್‌ನಲ್ಲಿ ತಿಳಿಸಿ.',
          thumbnailText: 'ಮನಸ್ಸು ಶಾಂತವಾಗಿರಲಿ',
          suggestedPublishTime: '07:00 IST (Morning Commute Window)',
          rationale: 'Morning motivational Shorts perform well between 6:45 AM and 8:30 AM IST for Kannada commuters and students.',
        },
        privacyStatus: 'public',
        youtubeCategoryId: '22',
        playlistName: 'Kannada Daily Motivation & Life Lessons',
        publishMode: 'demo',
        publishStatus: 'awaiting_approval',
        retryCount: 0,
        estimatedCostUsd: 0.0,
        history: [
          {
            id: 'hist-1',
            timestamp: now,
            actorRole: 'Owner',
            action: 'Project Created',
            details: 'Initialized starter Short in Review queue for studio testing.',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'proj-seed-2',
        titleKannada: 'ದೇವರ ನಂಬಿಕೆ ಮತ್ತು ನಮ್ಮ ಪ್ರಯತ್ನ: ಒಂದು ಹಳ್ಳಿಯ ಕಥೆ',
        titleEnglish: 'Faith in God and Human Effort: An Emotional Village Story',
        category: 'Devotional & Spiritual',
        format: 'Long-Form (16:9)',
        status: 'Script',
        researchIdeaId: 'idea-seed-2',
        activeScriptVersion: 1,
        scriptVersions: [
          {
            version: 1,
            createdAt: now,
            mode: 'storytelling-3-5m',
            hookKannada: 'ಒಂದು ಪುಟ್ಟ ಹಳ್ಳಿಯ ದೇವಸ್ಥಾನದ ಅಂಗಳದಲ್ಲಿ, ಪ್ರತಿದಿನ ಮುಂಜಾನೆ ದೀಪ ಹಚ್ಚುತ್ತಿದ್ದ ರಾಮಣ್ಣನ ಬದುಕಿನಲ್ಲಿ ನಡೆದ ಆ ಘಟನೆ ಎಲ್ಲರ ಕಣ್ಣು ತೇವಗೊಳಿಸಿತು...',
            bodyKannada:
              'ಮಲೆನಾಡಿನ ತಪ್ಪಲಿನ ಸಣ್ಣ ಊರಿನಲ್ಲಿ ರಾಮಣ್ಣ ಎಂಬ ಸರಳ ಜೀವಿ ವಾಸಿಸುತ್ತಿದ್ದರು. ಚಿಕ್ಕ ಜಮೀನು, ಹಿರಿಯರ ಆಶೀರ್ವಾದ ಮತ್ತು ದೇವರಲ್ಲಿ ಅಪಾರ ನಂಬಿಕೆ — ಇದೇ ಅವರ ಆಸ್ತಿ.\n\n' +
              'ಒಂದು ವರ್ಷ ಮಳೆ ಕೈಕೊಟ್ಟಿತು. ಊರಿನ ಅನೇಕರು ನಿರಾಸೆಯಿಂದ ಕೈಚೆಲ್ಲಿ ಕುಳಿತರು. ಆದರೆ ರಾಮಣ್ಣ ಮಾತ್ರ ಪ್ರತಿದಿನ ದೇವಸ್ಥಾನದಲ್ಲಿ ದೀಪ ಹಚ್ಚಿ, ನಂತರ ತಮ್ಮ ಹೊಲದಲ್ಲಿ ಕಲ್ಲು ಮುಳ್ಳು ತೆಗೆದು ಮಣ್ಣನ್ನು ಹದಗೊಳಿಸುತ್ತಿದ್ದರು.\n\n' +
              'ಜನರು ಕೇಳಿದರು: "ರಾಮಣ್ಣ, ಮಳೆಯೇ ಇಲ್ಲ, ಇಷ್ಟೊಂದು ಶ್ರಮ ಯಾಕೆ?" ರಾಮಣ್ಣ ನಸುನಕ್ಕು ಹೇಳಿದರು: "ನಮ್ಮ ಕೆಲಸ ಭೂಮಿಯನ್ನು ಸಿದ್ಧಪಡಿಸುವುದು; ಸಮಯಕ್ಕೆ ಸರಿಯಾಗಿ ಕರುಣೆ ತೋರುವುದು ಆ ಭಗವಂತನ ಕೆಲಸ."\n\n' +
              'ಮುಂದೆ ಸುರಿದ ಆ ಮೊದಲ ಮಳೆಗೆ ರಾಮಣ್ಣನ ಹೊಲ ಮಾತ್ರ ಹಸಿರಾಗಿ ನಳನಳಿಸಿತು. ನಂಬಿಕೆ ಎಂದರೆ ಕೈಕಟ್ಟಿ ಕೂರುವುದಲ್ಲ, ಪ್ರಾಮಾಣಿಕ ಪ್ರಯತ್ನದ ಜೊತೆ ನಡೆಯುವುದು ಎಂಬುದನ್ನು ಇಡೀ ಊರು ಕಲಿಯಿತು.',
            moralKannada: 'ದೇವರ ಮೇಲಿನ ನಂಬಿಕೆ ಮತ್ತು ನಮ್ಮ ಪ್ರಾಮಾಣಿಕ ಶ್ರಮ ಒಂದಾದಾಗ ಮಾತ್ರ ಬದುಕು ಅರ್ಥಪೂರ್ಣವಾಗುತ್ತದೆ.',
            ctaKannada: 'ಈ ಕಥೆ ನಿಮ್ಮ ಮನಸ್ಸಿಗೆ ಹತ್ತಿರವಾಗಿದ್ದರೆ, ನಿಮ್ಮ ಕುಟುಂಬದವರೊಂದಿಗೆ ಹಂಚಿಕೊಳ್ಳಿ ಮತ್ತು ನಮ್ಮ ಚಾನೆಲ್‌ಗೆ ಸೇರಿಕೊಳ್ಳಿ.',
            pronunciationNotes: [
              'ಮಲೆನಾಡಿನ (ma-le-naa-di-na) — gentle, nostalgic tone',
              'ನಳನಳಿಸಿತು (na-la-na-li-si-tu) — joyful upward inflection',
            ],
            englishSummary: 'An original Kannada village story illustrating how genuine spiritual faith complements daily honest effort.',
            durationTargetSec: 210,
            wordCount: 158,
            modelUsed: 'Starter Studio Template',
          },
        ],
        production: {
          format: 'Long-Form (16:9)',
          resolution: '1920x1080',
          bgMusicMood: 'devotional-tanpura',
          bgMusicVolume: 0.16,
          voiceVolume: 1.0,
          subtitleFont: 'Noto Serif Kannada',
          subtitleColor: '#FEF3C7',
          scenes: [
            {
              id: 'sc-21',
              order: 1,
              durationSec: 6,
              captionKannada: 'ಮಲೆನಾಡಿನ ಪುಟ್ಟ ಹಳ್ಳಿಯಲ್ಲಿ ರಾಮಣ್ಣನ ಕಥೆ',
              captionEnglish: 'The story of Ramanna in a quiet Malnad village',
              visualAssetUrl: '/src/assets/images/kannada_storytelling_village_1797242312550.jpg',
              transition: 'fade',
            },
            {
              id: 'sc-22',
              order: 2,
              durationSec: 6,
              captionKannada: 'ಪ್ರತಿದಿನ ಮುಂಜಾನೆ ಭಕ್ತಿಯಿಂದ ಹಚ್ಚುತ್ತಿದ್ದ ದೀಪ',
              captionEnglish: 'Every dawn began with a quiet prayer and a brass lamp',
              visualAssetUrl: '/src/assets/images/kannada_devotional_lamp_1797242310269.jpg',
              transition: 'zoom',
            },
            {
              id: 'sc-23',
              order: 3,
              durationSec: 6,
              captionKannada: 'ನಂಬಿಕೆ ಮತ್ತು ಪ್ರಾಮಾಣಿಕ ಶ್ರಮ ಒಂದಾದಾಗ ಗೆಲುವು ಖಚಿತ',
              captionEnglish: 'When faith and sincere effort walk together, grace follows',
              visualAssetUrl: '/src/assets/images/kannada_motivational_sunrise_1797242312096.jpg',
              transition: 'fade',
            },
          ],
        },
        thumbnails: [
          {
            id: 'thumb-2a',
            variantName: 'Devotional Gold',
            template: 'temple-serif',
            kannadaHeadline: 'ನಂಬಿಕೆ ಮತ್ತು ಪ್ರಯತ್ನ',
            englishSubhead: 'Heartfelt Kannada Story',
            backgroundUrl: '/src/assets/images/kannada_devotional_lamp_1797242310269.jpg',
            accentColor: '#F59E0B',
            textPosition: 'left',
          },
        ],
        selectedThumbnailId: 'thumb-2a',
        privacyStatus: 'public',
        youtubeCategoryId: '22',
        playlistName: 'Kannada Devotional & Spiritual Stories',
        publishMode: 'demo',
        publishStatus: 'draft',
        retryCount: 0,
        estimatedCostUsd: 0.0,
        history: [
          {
            id: 'hist-2',
            timestamp: now,
            actorRole: 'Owner',
            action: 'Script Drafted',
            details: 'Original Kannada devotional story prepared for voiceover generation.',
          },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    calendarSlots: [
      {
        id: 'cal-1',
        date: today,
        format: 'Short (9:16)',
        category: 'Motivational Quotes & Life Lessons',
        title: 'ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು',
        projectId: 'proj-seed-1',
        ideaId: 'idea-seed-1',
        status: 'in_production',
      },
      {
        id: 'cal-2',
        date: tomorrow,
        format: 'Long-Form (16:9)',
        category: 'Devotional & Spiritual',
        title: 'ದೇವರ ನಂಬಿಕೆ ಮತ್ತು ನಮ್ಮ ಪ್ರಯತ್ನ: ಒಂದು ಹಳ್ಳಿಯ ಕಥೆ',
        projectId: 'proj-seed-2',
        ideaId: 'idea-seed-2',
        status: 'planned',
      },
      {
        id: 'cal-3',
        date: dayAfter,
        format: 'Short (9:16)',
        category: 'Personal Development & Positive Thinking',
        title: 'ಬೆಳಗಿನ 10 ನಿಮಿಷದ ಮೌನ ಜೀವನವನ್ನು ಹೇಗೆ ಬದಲಾಯಿಸುತ್ತದೆ?',
        status: 'planned',
      },
    ],
    workflowRuns: [
      {
        id: 'wf-seed-1',
        projectId: 'proj-seed-1',
        projectTitle: 'ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು',
        status: 'paused_for_approval',
        currentStepIndex: 8,
        steps: [
          { id: 's1', name: 'Topic Research', status: 'completed', completedAt: now, retries: 0 },
          { id: 's2', name: 'Topic Selection', status: 'completed', completedAt: now, retries: 0 },
          { id: 's3', name: 'Script Generation', status: 'completed', completedAt: now, retries: 0 },
          { id: 's4', name: 'Script Approval', status: 'completed', completedAt: now, retries: 0 },
          { id: 's5', name: 'Voiceover Synthesis', status: 'completed', completedAt: now, retries: 0 },
          { id: 's6', name: 'Video Production', status: 'completed', completedAt: now, retries: 0 },
          { id: 's7', name: 'Thumbnail Generation', status: 'completed', completedAt: now, retries: 0 },
          { id: 's8', name: 'SEO Optimization', status: 'completed', completedAt: now, retries: 0 },
          { id: 's9', name: 'Human Final Review', status: 'awaiting_approval', startedAt: now, retries: 0 },
          { id: 's10', name: 'Scheduled Upload', status: 'pending', retries: 0 },
          { id: 's11', name: 'Analytics Collection', status: 'pending', retries: 0 },
        ],
        createdAt: now,
        updatedAt: now,
      },
    ],
    notifications: [
      {
        id: 'notif-1',
        type: 'info',
        title: 'Human Approval Required',
        message: 'Short "ಕಷ್ಟದ ಸಮಯದಲ್ಲಿ ಮನಸ್ಸು ಶಾಂತವಾಗಿರಿಸುವ 3 ಬದುಕಿನ ಪಾಠಗಳು" is ready in the Publishing Review Queue.',
        read: false,
        emailDigestIncluded: true,
        createdAt: now,
      },
      {
        id: 'notif-2',
        type: 'warning',
        title: 'YouTube OAuth Not Connected (Demo Mode)',
        message: 'Connect a YouTube OAuth token in Settings or Publishing Manager to enable live uploads and live channel analytics.',
        read: false,
        emailDigestIncluded: false,
        createdAt: now,
      },
    ],
    auditLogs: [
      {
        id: 'audit-1',
        timestamp: now,
        role: 'Owner',
        action: 'STUDIO_INIT',
        resource: 'studio-db.json',
        outcome: 'success',
        details: 'Initialized The Kannada Vlog Hive AI Creator Studio local database.',
      },
    ],
    voiceSamples: [],
    costLogs: [],
  };
}

let dbCache: AppDatabase | null = null;
let writeQueue: Promise<void> = Promise.resolve();

function ensureDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true });
  }
}

export function loadDb(): AppDatabase {
  if (dbCache) return dbCache;
  ensureDirs();
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as AppDatabase;
      if (!Array.isArray(parsed.voiceSamples)) parsed.voiceSamples = [];
      if (parsed.settings.elevenLabsVoiceId === undefined) {
        parsed.settings.elevenLabsVoiceId = process.env.ELEVENLABS_VOICE_ID || '';
      }
      if (parsed.settings.scheduler24x7Enabled === undefined) {
        parsed.settings.scheduler24x7Enabled = false;
      }
      dbCache = parsed;
      return dbCache;
    } catch (err) {
      console.error('Failed to read studio-db.json, recreating initial DB:', err);
    }
  }
  dbCache = createInitialDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(dbCache, null, 2), 'utf-8');
  return dbCache;
}

export async function saveDb(nextDb: AppDatabase): Promise<AppDatabase> {
  ensureDirs();
  dbCache = nextDb;
  writeQueue = writeQueue.then(async () => {
    const tmpFile = `${DB_FILE}.tmp`;
    await fs.promises.writeFile(tmpFile, JSON.stringify(nextDb, null, 2), 'utf-8');
    await fs.promises.rename(tmpFile, DB_FILE);
  });
  await writeQueue;
  return dbCache;
}

export function addAuditLog(
  db: AppDatabase,
  role: UserRole,
  action: string,
  resource: string,
  outcome: 'success' | 'blocked' | 'error',
  details: string,
) {
  const entry: AuditLogEntry = {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    role,
    action,
    resource,
    outcome,
    details,
  };
  db.auditLogs.unshift(entry);
  if (db.auditLogs.length > 200) {
    db.auditLogs = db.auditLogs.slice(0, 200);
  }
}

export function addNotification(
  db: AppDatabase,
  type: NotificationItem['type'],
  title: string,
  message: string,
) {
  const item: NotificationItem = {
    id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    type,
    title,
    message,
    read: false,
    emailDigestIncluded: true,
    createdAt: new Date().toISOString(),
  };
  db.notifications.unshift(item);
  if (db.notifications.length > 100) {
    db.notifications = db.notifications.slice(0, 100);
  }
}

export function addCostLog(db: AppDatabase, entry: Omit<CostLogEntry, 'id' | 'timestamp'>) {
  db.costLogs.unshift({
    ...entry,
    id: `cost-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
  });
  if (db.costLogs.length > 500) {
    db.costLogs = db.costLogs.slice(0, 500);
  }
}

export function getCurrentMonthSpendUsd(db: AppDatabase): number {
  const prefix = new Date().toISOString().slice(0, 7);
  return db.costLogs
    .filter((c) => c.timestamp.startsWith(prefix))
    .reduce((acc, c) => acc + c.estimatedUsd, 0);
}
