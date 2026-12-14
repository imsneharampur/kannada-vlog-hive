import { researchDailyIdeas } from './gemini.ts';
import { addAuditLog, addNotification, loadDb, saveDb } from './store.ts';
import { resolveYouTubeToken, uploadProjectToYouTube } from './youtube.ts';

let schedulerStarted = false;
let isTickRunning = false;

export async function runSchedulerTick(forceRun = false): Promise<{
  ranResearch: boolean;
  uploadedCount: number;
}> {
  if (isTickRunning) return { ranResearch: false, uploadedCount: 0 };
  isTickRunning = true;
  let ranResearch = false;
  let uploadedCount = 0;
  try {
    const db = loadDb();
    if (!forceRun && !db.settings.scheduler24x7Enabled) {
      return { ranResearch: false, uploadedCount: 0 };
    }

    const today = new Date().toISOString().slice(0, 10);
    let dirty = false;

    // 1. Daily Automated Kannada Content Research (once per calendar day)
    if (
      db.settings.lastDailyResearchDate !== today &&
      process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    ) {
      try {
        const { ideas } = await researchDailyIdeas(db, 'All', 'Mixed');
        db.researchIdeas = [...ideas, ...db.researchIdeas].slice(0, 60);
        db.settings.lastDailyResearchDate = today;
        addNotification(
          db,
          'info',
          '24/7 Scheduler: Daily Research Complete',
          `Generated ${ideas.length} fresh Kannada content ideas for ${today}.`,
        );
        addAuditLog(
          db,
          'Owner',
          'SCHEDULER_DAILY_RESEARCH',
          'researchIdeas',
          'success',
          `Auto-researched ${ideas.length} topics for ${today}.`,
        );
        ranResearch = true;
        dirty = true;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Daily research scheduler error';
        db.settings.lastDailyResearchDate = today; // prevent tight error loop
        addNotification(db, 'error', '24/7 Scheduler Research Failed', msg);
        dirty = true;
      }
    }

    // 2. Check Scheduled Videos due for publishing
    const nowMs = Date.now();
    const dueProjects = db.projects.filter(
      (p) =>
        p.status === 'Scheduled' &&
        p.scheduledFor &&
        new Date(p.scheduledFor).getTime() <= nowMs &&
        p.publishStatus !== 'published',
    );

    if (dueProjects.length > 0) {
      const token = await resolveYouTubeToken();
      for (const project of dueProjects) {
        try {
          const result = await uploadProjectToYouTube({
            project,
            token,
            requireHumanApproval: db.settings.requireHumanApproval,
            autoPublishEnabled: db.settings.autoPublishEnabled,
          });
          project.publishMode = result.mode === 'live' ? 'youtube-api' : 'demo';
          project.youtubeVideoId = result.youtubeVideoId;
          project.youtubeUrl = result.youtubeUrl || undefined;
          project.publishStatus = 'published';
          project.status = 'Published';
          project.updatedAt = new Date().toISOString();
          uploadedCount += 1;
          addNotification(
            db,
            result.mode === 'live' ? 'success' : 'info',
            '24/7 Scheduler: Scheduled Release Complete',
            `${project.titleKannada}: ${result.message}`,
          );
          dirty = true;
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Scheduled upload failed';
          project.publishStatus = 'failed';
          project.retryCount += 1;
          project.lastError = msg;
          addNotification(db, 'error', 'Scheduled Upload Failed', `${project.titleKannada}: ${msg}`);
          dirty = true;
        }
      }
    }

    if (dirty) {
      await saveDb(db);
    }
    return { ranResearch, uploadedCount };
  } finally {
    isTickRunning = false;
  }
}

export function start24x7Scheduler() {
  if (schedulerStarted) return;
  schedulerStarted = true;
  // Poll every 60 seconds when server is running 24/7
  setInterval(() => {
    void runSchedulerTick();
  }, 60_000);
}
