import { generateKannadaScript, generateSeoPackage, generateVoiceoverWav } from './gemini.ts';
import { addAuditLog, addNotification } from './store.ts';
import { renderProjectVideo } from './videoRenderer.ts';
import type { AppDatabase, ScriptMode, VideoProject, WorkflowRun, WorkflowStep } from './types.ts';

function buildInitialSteps(): WorkflowStep[] {
  return [
    { id: 's1', name: 'Topic Research', status: 'completed', completedAt: new Date().toISOString(), retries: 0 },
    { id: 's2', name: 'Topic Selection', status: 'completed', completedAt: new Date().toISOString(), retries: 0 },
    { id: 's3', name: 'Script Generation', status: 'pending', retries: 0 },
    { id: 's4', name: 'Script Approval', status: 'pending', retries: 0 },
    { id: 's5', name: 'Voiceover Synthesis', status: 'pending', retries: 0 },
    { id: 's6', name: 'Video Production', status: 'pending', retries: 0 },
    { id: 's7', name: 'Thumbnail Generation', status: 'pending', retries: 0 },
    { id: 's8', name: 'SEO Optimization', status: 'pending', retries: 0 },
    { id: 's9', name: 'Human Final Review', status: 'pending', retries: 0 },
    { id: 's10', name: 'Scheduled Upload', status: 'pending', retries: 0 },
    { id: 's11', name: 'Analytics Collection', status: 'pending', retries: 0 },
  ];
}

export async function runAutomatedPipelineForProject(
  db: AppDatabase,
  project: VideoProject,
  existingRun?: WorkflowRun,
): Promise<WorkflowRun> {
  const now = new Date().toISOString();
  const run: WorkflowRun = existingRun || {
    id: `wf-${Date.now()}`,
    projectId: project.id,
    projectTitle: project.titleKannada || project.titleEnglish,
    status: 'running',
    currentStepIndex: 2,
    steps: buildInitialSteps(),
    createdAt: now,
    updatedAt: now,
  };

  if (!existingRun) {
    db.workflowRuns.unshift(run);
  }

  const markStep = (
    idx: number,
    status: WorkflowStep['status'],
    error?: string,
  ) => {
    const step = run.steps[idx];
    if (!step) return;
    step.status = status;
    if (status === 'running') step.startedAt = new Date().toISOString();
    if (status === 'completed') step.completedAt = new Date().toISOString();
    if (error) step.error = error;
    run.currentStepIndex = idx;
    run.updatedAt = new Date().toISOString();
  };

  try {
    // Step 3: Script Generation (if no script yet)
    markStep(2, 'running');
    if (project.scriptVersions.length === 0) {
      const mode: ScriptMode =
        project.format === 'Short (9:16)' ? 'shorts-30-60s' : 'storytelling-3-5m';
      const generated = await generateKannadaScript(db, {
        topicKannada: project.titleKannada,
        topicEnglish: project.titleEnglish,
        category: project.category,
        mode,
        projectId: project.id,
      });
      project.scriptVersions.push({
        ...generated,
        version: 1,
        createdAt: new Date().toISOString(),
      });
      project.activeScriptVersion = 1;
      project.status = 'Script';
    }
    markStep(2, 'completed');

    // Step 4: Script Approval (auto-mark checked during pipeline or keep editable)
    markStep(3, 'completed');

    // Step 5: Voiceover Synthesis
    markStep(4, 'running');
    const activeScript =
      project.scriptVersions.find((s) => s.version === project.activeScriptVersion) ||
      project.scriptVersions[0];
    if (!project.voiceover && activeScript) {
      const fullText = `${activeScript.hookKannada}\n${activeScript.bodyKannada}\n${activeScript.moralKannada}`;
      const activeSample = db.voiceSamples.find((s) => s.id === db.settings.activeVoiceSampleId);
      project.voiceover = await generateVoiceoverWav(db, {
        text: fullText,
        language: 'kn-IN',
        gender: db.settings.defaultVoiceGender,
        style: db.settings.defaultVoiceStyle,
        speed: db.settings.defaultVoiceSpeed,
        pitch: 1.0,
        pauseMs: 350,
        elevenLabsVoiceId: activeSample?.elevenLabsVoiceId || db.settings.elevenLabsVoiceId,
        voiceSampleUrl: activeSample?.sampleAudioUrl,
        projectId: project.id,
      });
      project.status = 'Voiceover';
    }
    markStep(4, 'completed');

    // Step 6: Video Production (FFmpeg)
    markStep(5, 'running');
    if (!project.production.renderedVideoUrl) {
      // Populate captions from script if scenes are default
      if (activeScript && project.production.scenes.length > 0) {
        const lines = [
          activeScript.hookKannada,
          ...activeScript.bodyKannada.split('\n').filter(Boolean),
          activeScript.moralKannada,
        ].slice(0, project.production.scenes.length);
        lines.forEach((line, i) => {
          if (project.production.scenes[i]) {
            project.production.scenes[i].captionKannada = line.slice(0, 120);
          }
        });
      }
      const rendered = await renderProjectVideo({
        projectId: project.id,
        production: project.production,
        voiceoverUrl: project.voiceover?.audioUrl,
      });
      project.production.renderedVideoUrl = rendered.renderedVideoUrl;
      project.production.srtContent = rendered.srtContent;
      project.production.renderedAt = new Date().toISOString();
      project.production.renderDurationMs = rendered.renderDurationMs;
      project.status = 'Production';
    }
    markStep(5, 'completed');

    // Step 7: Thumbnail Generation (ensure at least 3 template variants exist)
    markStep(6, 'running');
    if (project.thumbnails.length < 3) {
      const headline = (project.seo?.thumbnailText || project.titleKannada).slice(0, 36);
      const templates: Array<{
        variantName: string;
        template: 'saffron-bold' | 'temple-serif' | 'night-cinematic';
        bg: string;
        accent: string;
        pos: 'center' | 'left' | 'bottom';
      }> = [
        {
          variantName: 'Saffron Contrast',
          template: 'saffron-bold',
          bg: '/src/assets/images/kannada_motivational_sunrise_1797242312096.jpg',
          accent: '#F59E0B',
          pos: 'center',
        },
        {
          variantName: 'Sacred Dawn Serif',
          template: 'temple-serif',
          bg: '/src/assets/images/kannada_devotional_lamp_1797242310269.jpg',
          accent: '#FBBF24',
          pos: 'left',
        },
        {
          variantName: 'Minimal Night Slate',
          template: 'night-cinematic',
          bg: '/src/assets/images/kannada_growth_study_1797242311688.jpg',
          accent: '#EA580C',
          pos: 'bottom',
        },
      ];
      project.thumbnails = templates.map((t, idx) => ({
        id: `thumb-${project.id}-${idx}`,
        variantName: t.variantName,
        template: t.template,
        kannadaHeadline: headline,
        englishSubhead: project.titleEnglish.slice(0, 42),
        backgroundUrl: t.bg,
        accentColor: t.accent,
        textPosition: t.pos,
      }));
      project.selectedThumbnailId = project.thumbnails[0].id;
    }
    markStep(6, 'completed');

    // Step 8: SEO Optimization
    markStep(7, 'running');
    if (!project.seo) {
      project.seo = await generateSeoPackage(db, {
        titleKannada: project.titleKannada,
        titleEnglish: project.titleEnglish,
        category: project.category,
        format: project.format,
        scriptSummary: activeScript?.englishSummary || project.titleEnglish,
        projectId: project.id,
      });
    }
    markStep(7, 'completed');

    // Step 9: Human Final Review Gate (Mandatory unless explicit autoPublishEnabled)
    project.status = 'Review';
    project.publishStatus = 'awaiting_approval';
    project.updatedAt = new Date().toISOString();
    markStep(8, 'awaiting_approval');
    run.status = 'paused_for_approval';

    addNotification(
      db,
      'info',
      'Pipeline Ready for Review',
      `Automated production finished for "${project.titleKannada}". Awaiting your approval before publishing.`,
    );
    addAuditLog(
      db,
      db.settings.activeRole,
      'WORKFLOW_PIPELINE_RUN',
      project.id,
      'success',
      'Automated script, voiceover, FFmpeg render, thumbnails, and SEO completed; paused at human review gate.',
    );

    return run;
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Pipeline execution error';
    const currentStep = run.steps[run.currentStepIndex];
    if (currentStep) {
      currentStep.status = 'failed';
      currentStep.error = message;
      currentStep.retries += 1;
    }
    run.status = 'failed';
    run.updatedAt = new Date().toISOString();
    project.lastError = message;
    project.retryCount += 1;
    addNotification(db, 'error', 'Workflow Step Failed', `${project.titleKannada}: ${message}`);
    addAuditLog(db, db.settings.activeRole, 'WORKFLOW_PIPELINE_RUN', project.id, 'error', message);
    return run;
  }
}
